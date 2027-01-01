// Pending-registration + email-verification workflow (§10) and password
// reset (§11) for AUREVÉ.
//
// Lifecycle: signup validates the email, creates a PENDING registration
// (status:'pending', 24h expiry), then attempts real mail delivery. The
// verification UI is only shown after the provider accepted the message:
// if delivery fails (provider error / not configured) the pending record is
// deleted and signup returns an honest error, so the same email can retry
// immediately. A pending account has NO session and cannot log in or check
// out; entering the 6-digit code (email + code) or the single-use link
// activates it (status:'active', emailVerified:true) and only then is a
// session issued by the route.
//
// Legacy accounts: customers created before this workflow are
// status:'active' with emailVerified:false. They are NOT locked out — they
// keep login + verify banner + resend, with checkout blocked until verified
// (the pre-existing gate). Only new signups go through 'pending'.
//
// Codes: 6 digits, stored only as a per-user salted SHA-256 hash, 10-minute
// expiry, max 5 attempts, 60-second resend cooldown. Link token: 60 minutes,
// single-use, stored hashed. Codes/tokens never appear in API responses,
// subjects or logs (EmailLog subjects are redacted in lib/mailer.js).
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { sendEmail, verificationEmail, welcomeEmail, resetEmail } from './mailer.js';
import { validateEmailAddress } from '../utils/emailValidation.js';

const randomToken = () => crypto.randomBytes(32).toString('hex');
const tokenHash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

export const CODE_TTL_MS = 10 * 60000;
export const LINK_TTL_MS = 60 * 60000;
export const RESEND_COOLDOWN_MS = 60000;
export const MAX_CODE_ATTEMPTS = 5;
export const PENDING_TTL_MS = 24 * 3600000;
export const RESET_TTL_MS = 3600000;

const codeHash = (userId, code) =>
  crypto.createHash('sha256').update(`${String(userId)}:${String(code).trim()}`).digest('hex');

function timingSafeEqualHex(a, b) {
  const ba = Buffer.from(String(a || ''), 'hex');
  const bb = Buffer.from(String(b || ''), 'hex');
  if (ba.length !== bb.length || ba.length === 0) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function appUrlFrom(req) {
  // Express edition: verification/reset links must land on the storefront,
  // so prefer the configured frontend URL over this API's own origin.
  const configured = process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/$/, '');
  const proto = req?.protocol || req?.headers?.['x-forwarded-proto'] || 'http';
  const host = req?.get?.('host') || req?.headers?.host || 'localhost:4000';
  return `${proto}://${host}`;
}

// ---- Account status helpers ----
// Documents created before `status` existed have no value; treat as active.
export const accountStatus = (u) => u?.status || 'active';
export const isPendingRegistration = (u) => accountStatus(u) === 'pending';
export const isLegacyUnverified = (u) =>
  !!u && accountStatus(u) === 'active' && !u.emailVerified && u.role === 'customer';

export function pendingExpiryOf(user) {
  if (user?.pendingExpiresAt) return new Date(user.pendingExpiresAt).getTime();
  if (user?.createdAt) return new Date(user.createdAt).getTime() + PENDING_TTL_MS;
  return 0;
}
export const isPendingExpired = (user, now = Date.now()) =>
  isPendingRegistration(user) && pendingExpiryOf(user) <= now;

// Cleanup-on-access: delete an expired pending registration so the email can
// register fresh. Returns true when a record was removed. (A partial TTL
// index in lib/models.js is the backstop; this makes expiry immediate.)
export async function cleanupExpiredPending(user) {
  if (!user || !isPendingExpired(user)) return false;
  const { User } = await import('../models/index.js');
  await User.deleteOne({ _id: user._id, status: 'pending' });
  return true;
}

// Checkout gate predicate (mirrors app/api/checkout): a signed-in customer
// whose email is unverified — pending or legacy — cannot place an order.
// Pending users normally never reach it (no session is issued to them).
export function checkoutVerificationBlock(user) {
  if (user && user.role === 'customer' && !user.emailVerified) {
    return {
      code: 'EMAIL_NOT_VERIFIED',
      error: 'Please verify your email before placing an order. We sent a 6-digit code to your inbox — enter it to unlock checkout.',
      verifyUrl: '/verify-email?next=/checkout',
    };
  }
  return null;
}

// A session JWT is current only if it was issued at the user's present
// tokenVersion. Password reset/change bumps tokenVersion, invalidating
// every previously issued session. Pre-tokenVersion JWTs count as version 0,
// so existing sessions survive until the first reset/change.
export const sessionTokenCurrent = (payload, user) =>
  !!payload && !!user && (payload.tv ?? 0) === (user.tokenVersion || 0);

// Issue a fresh code + link for `user` (mongoose doc) and email them.
// Returns { sent, reason?, retryAfter?, expiresInSeconds?, cooldownSeconds }
// — never returns the code/token. On delivery failure the previous code/link
// state is restored, so a failed resend does not invalidate a code the user
// already holds and does not consume the cooldown.
export async function issueVerification(user, appUrl, { force = false } = {}) {
  const now = Date.now();
  if (!force && user.verifyCodeSentAt && now - new Date(user.verifyCodeSentAt).getTime() < RESEND_COOLDOWN_MS) {
    return { sent: false, reason: 'cooldown', retryAfter: Math.ceil((RESEND_COOLDOWN_MS - (now - new Date(user.verifyCodeSentAt).getTime())) / 1000) };
  }
  const prev = {
    verifyCodeHash: user.verifyCodeHash, verifyCodeExpires: user.verifyCodeExpires,
    verifyCodeAttempts: user.verifyCodeAttempts, verifyCodeSentAt: user.verifyCodeSentAt,
    verifyTokenHash: user.verifyTokenHash, verifyTokenExpires: user.verifyTokenExpires,
  };
  const code = String(crypto.randomInt(100000, 1000000));
  const token = randomToken();
  user.verifyCodeHash = codeHash(user._id, code);
  user.verifyCodeExpires = new Date(now + CODE_TTL_MS);
  user.verifyCodeAttempts = 0;
  user.verifyCodeSentAt = new Date(now);
  user.verifyTokenHash = tokenHash(token);
  user.verifyTokenExpires = new Date(now + LINK_TTL_MS);
  await user.save();
  const link = `${appUrl}/verify-email?token=${token}`;
  const mail = verificationEmail({ name: user.name, code, link });
  const result = await sendEmail({ to: user.email, template: 'verify', ...mail });
  if (!result.sent) {
    Object.assign(user, prev);
    await user.save().catch(() => {});
    return { sent: false, reason: result.reason || 'failed', cooldownSeconds: RESEND_COOLDOWN_MS / 1000 };
  }
  return { sent: true, provider: result.provider, expiresInSeconds: CODE_TTL_MS / 1000, cooldownSeconds: RESEND_COOLDOWN_MS / 1000 };
}

async function markVerified(user, appUrl) {
  user.emailVerified = true;
  user.emailVerifiedAt = new Date();
  // Activation: pending -> active. A suspended account stays suspended
  // (verifying an email must not undo an admin suspension).
  if (isPendingRegistration(user)) user.status = 'active';
  user.pendingExpiresAt = undefined;
  user.verifyCodeHash = undefined;
  user.verifyCodeExpires = undefined;
  user.verifyCodeAttempts = 0;
  user.verifyCodeSentAt = undefined;
  user.verifyTokenHash = undefined;
  user.verifyTokenExpires = undefined;
  await user.save();
  if (appUrl && accountStatus(user) === 'active') {
    const mail = welcomeEmail({ name: user.name, appUrl });
    await sendEmail({ to: user.email, template: 'welcome', ...mail }).catch(() => {});
  }
  return user;
}

const pendingExpiredError = () => Object.assign(
  new Error('This registration has expired. Please sign up again to receive a new verification code.'),
  { status: 410, code: 'PENDING_EXPIRED' });

// Verify by 6-digit code for a known user doc. Throws {status, code} errors.
export async function verifyWithCode(user, code, appUrl) {
  if (await cleanupExpiredPending(user)) throw pendingExpiredError();
  if (user.emailVerified && !isPendingRegistration(user)) return { user, alreadyVerified: true };
  const clean = String(code || '').replace(/\D/g, '');
  if (clean.length !== 6) throw Object.assign(new Error('Enter the 6-digit code from your email.'), { status: 400, code: 'INVALID_CODE' });
  if (!user.verifyCodeHash || !user.verifyCodeExpires) {
    throw Object.assign(new Error('No verification code is active. Please request a new code.'), { status: 400, code: 'NO_CODE' });
  }
  if (new Date(user.verifyCodeExpires).getTime() < Date.now()) {
    throw Object.assign(new Error('This code has expired. Please request a new code.'), { status: 400, code: 'CODE_EXPIRED' });
  }
  if ((user.verifyCodeAttempts || 0) >= MAX_CODE_ATTEMPTS) {
    throw Object.assign(new Error('Too many incorrect attempts. Please request a new code.'), { status: 429, code: 'CODE_LOCKED' });
  }
  if (!timingSafeEqualHex(codeHash(user._id, clean), user.verifyCodeHash)) {
    user.verifyCodeAttempts = (user.verifyCodeAttempts || 0) + 1;
    await user.save();
    const left = MAX_CODE_ATTEMPTS - user.verifyCodeAttempts;
    throw Object.assign(
      new Error(left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} remaining.` : 'Incorrect code. Too many attempts — please request a new code.'),
      { status: 400, code: 'INVALID_CODE', attemptsLeft: Math.max(0, left) });
  }
  await markVerified(user, appUrl);
  return { user, alreadyVerified: false };
}

// Verify by link token (no session required). Single-use: the token hash is
// cleared on success, so replaying the link is rejected.
export async function verifyWithToken(token, appUrl) {
  const { User } = await import('../models/index.js');
  if (!token) throw Object.assign(new Error('Verification link is missing its security token.'), { status: 400, code: 'NO_TOKEN' });
  const user = await User.findOne({ verifyTokenHash: tokenHash(String(token)) });
  if (!user) throw Object.assign(new Error('This verification link is invalid or has already been used.'), { status: 400, code: 'INVALID_TOKEN' });
  if (await cleanupExpiredPending(user)) throw pendingExpiredError();
  if (user.emailVerified && !isPendingRegistration(user)) return { user, alreadyVerified: true };
  if (!user.verifyTokenExpires || new Date(user.verifyTokenExpires).getTime() < Date.now()) {
    throw Object.assign(new Error('This verification link has expired. Please request a new code.'), { status: 400, code: 'TOKEN_EXPIRED' });
  }
  await markVerified(user, appUrl);
  return { user, alreadyVerified: false };
}

// ---- Signup: validate -> duplicate check -> pending -> mail -> outcome ----
// Assumes the DB is connected. Returns a discriminated outcome; the route
// maps it to HTTP. No session is created here or for a pending account.
//   { outcome: 'invalid_email', check }      fake/disposable/typo/format
//   { outcome: 'duplicate_active' }          active/suspended account exists
//   { outcome: 'duplicate_pending', user }   live pending registration exists
//   { outcome: 'mail_failed', reason }       pending record deleted; retry ok
//   { outcome: 'pending', user, mail }       code emailed; show verify UI
export async function signupAccount({ name, email, phone, password, marketingConsent, appUrl }) {
  const check = await validateEmailAddress(email);
  if (!check.ok) return { outcome: 'invalid_email', check };
  const normalized = check.email;
  const { User } = await import('../models/index.js');

  let existing = await User.findOne({ email: normalized });
  if (existing && await cleanupExpiredPending(existing)) existing = null;
  if (existing) {
    // Never overwrite a pending registration's credentials on re-signup:
    // whoever holds the emailed code would otherwise activate a password
    // chosen by someone else. Point them at verify/resend instead.
    return isPendingRegistration(existing)
      ? { outcome: 'duplicate_pending', user: existing }
      : { outcome: 'duplicate_active', user: existing };
  }

  let user;
  try {
    user = await User.create({
      name: String(name).trim(), email: normalized, phone: phone || '',
      passwordHash: await bcrypt.hash(password, 12), role: 'customer',
      status: 'pending', pendingExpiresAt: new Date(Date.now() + PENDING_TTL_MS),
      marketingConsent: !!marketingConsent, emailVerified: false,
    });
  } catch (e) {
    if (e?.code === 11000) { // concurrent signup won the unique-email race
      const raced = await User.findOne({ email: normalized });
      if (raced) return isPendingRegistration(raced)
        ? { outcome: 'duplicate_pending', user: raced }
        : { outcome: 'duplicate_active', user: raced };
    }
    throw e;
  }

  const mail = await issueVerification(user, appUrl, { force: true });
  if (!mail.sent) {
    // Honest failure: remove the pending record so the same email can retry
    // immediately and no half-created account is left behind. If the delete
    // itself fails, expire the record so cleanup/TTL removes it at once.
    try {
      const { deletedCount } = await User.deleteOne({ _id: user._id, status: 'pending' });
      if (!deletedCount) throw new Error('pending delete matched nothing');
    } catch {
      await User.updateOne({ _id: user._id, status: 'pending' },
        { $set: { pendingExpiresAt: new Date(0) } }).catch(() => {});
    }
    return { outcome: 'mail_failed', reason: mail.reason || 'failed' };
  }
  return { outcome: 'pending', user, mail };
}

// ---- Login gate ----
// Assumes the DB is connected. Outcomes: 'invalid' | 'locked' | 'pending' |
// 'suspended' | 'ok'. Only 'ok' may be issued a session by the route.
// Pending/suspended are revealed only after the correct password, so the
// response never enumerates account state to a password guesser.
let dummyHash = null;
export async function attemptLogin(email, password) {
  const { User } = await import('../models/index.js');
  const normalized = String(email || '').trim().toLowerCase();
  let user = await User.findOne({ email: normalized });
  if (user && await cleanupExpiredPending(user)) user = null;
  if (!user || !user.passwordHash) {
    // Spend comparable bcrypt time so "no such account" is not trivially
    // distinguishable from "wrong password" by timing.
    dummyHash = dummyHash || bcrypt.hashSync('aureve-timing-equalizer', 12);
    await bcrypt.compare(String(password || ''), dummyHash).catch(() => false);
    return { outcome: 'invalid' };
  }
  const passwordOk = await bcrypt.compare(String(password || ''), user.passwordHash).catch(() => false);
  if (!passwordOk) {
    user.loginAttempts = (user.loginAttempts || 0) + 1;
    if (user.loginAttempts >= 8) user.lockedUntil = new Date(Date.now() + 15 * 60000);
    await user.save();
    // `user` is for server-side activity logging only — the login route
    // must never expose it (generic INVALID_CREDENTIALS response).
    return { outcome: 'invalid', user };
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) return { outcome: 'locked', user };
  user.loginAttempts = 0;
  user.lockedUntil = undefined;
  if (isPendingRegistration(user)) { await user.save(); return { outcome: 'pending', user }; }
  if (accountStatus(user) === 'suspended') { await user.save(); return { outcome: 'suspended', user }; }
  if (accountStatus(user) === 'deleted') { await user.save(); return { outcome: 'deleted', user }; }
  user.lastLoginAt = new Date();
  await user.save();
  return { outcome: 'ok', user }; // includes legacy unverified (banner state)
}

// ---- Resend (anonymous, by email) ----
// Internal result only — the route always answers generically so this never
// enumerates accounts. Works for pending registrations and legacy unverified
// customers; cooldown/rate limits are enforced by issueVerification + route.
export async function resendVerificationForEmail(email, appUrl) {
  const { User } = await import('../models/index.js');
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return { outcome: 'none' };
  const user = await User.findOne({ email: normalized });
  if (!user || await cleanupExpiredPending(user)) return { outcome: 'none' };
  if (user.role !== 'customer' || user.emailVerified || ['suspended', 'deleted'].includes(accountStatus(user))) {
    return { outcome: 'none' };
  }
  const mail = await issueVerification(user, appUrl);
  if (mail.reason === 'cooldown') return { outcome: 'cooldown', mail };
  return { outcome: mail.sent ? 'sent' : 'mail_failed', mail };
}

// ---- Password reset (§11) ----
// Enumeration-safe: the route returns the same generic response whether or
// not mail was sent. Only active accounts (incl. legacy unverified) can
// reset; a pending registration must verify first (or expire and re-signup),
// so reset can never bypass email verification.
export async function requestPasswordReset(email, appUrl) {
  const { User } = await import('../models/index.js');
  const normalized = String(email || '').trim().toLowerCase();
  const user = normalized ? await User.findOne({ email: normalized }) : null;
  if (!user || await cleanupExpiredPending(user)) return { sent: false, reason: 'none' };
  if (accountStatus(user) !== 'active') return { sent: false, reason: 'none' };
  const token = randomToken();
  user.resetTokenHash = tokenHash(token); // overwrites any previous link
  user.resetTokenExpires = new Date(Date.now() + RESET_TTL_MS);
  await user.save();
  const mail = resetEmail({ name: user.name, link: `${appUrl}/reset-password?token=${token}` });
  const result = await sendEmail({ to: user.email, template: 'reset', ...mail }).catch(() => ({ sent: false }));
  // `user` lets the route record password_reset_requested activity;
  // it must never reach the (enumeration-safe) HTTP response.
  return { sent: !!result.sent, reason: result.reason, user };
}

// Single-use + expiry enforced by the hash lookup; on success every existing
// session is invalidated via tokenVersion. Returns the user or null.
export async function resetPasswordWithToken(token, passwordHash) {
  const { User } = await import('../models/index.js');
  if (!token) return null;
  const user = await User.findOne({
    resetTokenHash: tokenHash(String(token)),
    resetTokenExpires: { $gt: new Date() },
  });
  if (!user || isPendingRegistration(user)) return null;
  user.passwordHash = passwordHash;
  user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined;
  user.loginAttempts = 0;
  user.lockedUntil = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  return user;
}
