// Auth endpoints — same contracts as the Next.js storefront API:
// pending-registration signup (verify UI only after Brevo accepts the mail),
// login gates (pending/suspended/locked revealed only after correct
// password), 6-digit code + single-use link verification, enumeration-safe
// forgot/resend, reset invalidates all sessions via tokenVersion.
import { z } from 'zod';
import { connectDB } from '../config/db.js';
import { User } from '../models/index.js';
import {
  issueSession, clearSession, publicUser, hashPassword,
} from '../middleware/auth.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import {
  signupAccount, attemptLogin, verifyWithCode, verifyWithToken,
  resendVerificationForEmail, requestPasswordReset, resetPasswordWithToken,
  cleanupExpiredPending, accountStatus, appUrlFrom, PENDING_TTL_MS,
} from '../services/verification.js';
import { mergeGuestCart } from '../services/commerce.js';
import { recordCustomerActivity } from '../services/customerActivity.js';

export const signupSchema = z.object({
  name: z.string().trim().min(1, 'Name, email and password are required.'),
  email: z.string().trim().min(1, 'Name, email and password are required.'),
  phone: z.string().trim().optional().default(''),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  marketingConsent: z.boolean().optional().default(false),
});

export const signup = asyncHandler(async (req, res) => {
  await connectDB();
  const result = await signupAccount({ ...req.body, appUrl: appUrlFrom(req) });
  switch (result.outcome) {
    case 'invalid_email': {
      const { check } = result;
      return res.status(400).json({
        error: check.error, code: check.code, field: 'email',
        ...(check.suggestion ? { suggestion: check.suggestion } : {}),
      });
    }
    case 'duplicate_active':
      return res.status(409).json({
        error: 'An account with this email already exists. Please sign in.', code: 'ACCOUNT_EXISTS',
      });
    case 'duplicate_pending':
      return res.status(409).json({
        error: 'You already started creating an account with this email. Enter the verification code we sent you, or request a new one.',
        code: 'PENDING_VERIFICATION', pendingVerification: true, verificationRequired: true,
        email: result.user.email,
        verifyUrl: `/verify-email?email=${encodeURIComponent(result.user.email)}`,
      });
    case 'mail_failed': {
      const notConfigured = result.reason === 'not_configured';
      return res.status(notConfigured ? 503 : 502).json({
        error: notConfigured
          ? 'Email delivery is not configured on this store yet, so we could not send your verification code. Your account was not created — please try again later or contact us.'
          : 'We could not send your verification email right now, so your account was not created. Please check the email address and try again in a few minutes.',
        code: notConfigured ? 'EMAIL_NOT_CONFIGURED' : 'EMAIL_DELIVERY_FAILED',
        retryable: true,
      });
    }
    default:
      await recordCustomerActivity({ event: 'registration_pending', user: result.user, req });
      return res.json({
        ok: true, pendingVerification: true, verificationRequired: true,
        email: result.user.email, emailConfigured: true,
        codeExpiresInSeconds: result.mail.expiresInSeconds || 600,
        cooldownSeconds: result.mail.cooldownSeconds || 60,
        pendingExpiresInSeconds: PENDING_TTL_MS / 1000,
        message: 'We sent a 6-digit verification code to your email. Enter it to activate your account.',
      });
  }
});

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email and password are required.'),
  password: z.string().min(1, 'Email and password are required.'),
  remember: z.boolean().optional().default(true),
});

export const login = asyncHandler(async (req, res) => {
  const { email, password, remember } = req.body;
  await connectDB();
  const { outcome, user } = await attemptLogin(email, password);
  if (outcome === 'invalid' || outcome === 'deleted') {
    await recordCustomerActivity({
      event: outcome === 'deleted' ? 'login_blocked_deleted' : 'login_failure', user, email, req,
    });
    return res.status(401).json({ error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' });
  }
  if (outcome === 'locked') {
    await recordCustomerActivity({ event: 'login_failure', user, email, details: 'account temporarily locked', req });
    return res.status(423).json({ error: 'Account temporarily locked after repeated attempts. Try again in 15 minutes.', code: 'ACCOUNT_LOCKED' });
  }
  if (outcome === 'pending') {
    await recordCustomerActivity({ event: 'login_blocked_pending', user, req });
    return res.status(403).json({
      error: 'Please verify your email to activate your account. Enter the 6-digit code we sent you, or request a new one.',
      code: 'EMAIL_NOT_VERIFIED', pendingVerification: true, verificationRequired: true,
      email: user.email,
      verifyUrl: `/verify-email?email=${encodeURIComponent(user.email)}`,
    });
  }
  if (outcome === 'suspended') {
    await recordCustomerActivity({ event: 'login_blocked_suspended', user, req });
    return res.status(403).json({ error: 'This account has been suspended. Please contact us.', code: 'ACCOUNT_SUSPENDED' });
  }
  await issueSession(req, res, user, remember);
  await recordCustomerActivity({ event: 'login_success', user, req });
  await mergeGuestCart(user, req.headers['x-guest-id']).catch(() => {});
  return res.json({ user: publicUser(user) });
});

export const logout = asyncHandler(async (_req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ user: publicUser(req.user) });
});

export const verifySchema = z.object({
  code: z.string().optional(),
  token: z.string().optional(),
  email: z.string().optional(),
});

export const verify = asyncHandler(async (req, res) => {
  const { code, token, email } = req.body;
  await connectDB();
  const appUrl = appUrlFrom(req);
  const meUser = req.user;

  async function finish(user, alreadyVerified) {
    if (!alreadyVerified) await recordCustomerActivity({ event: 'email_verified', user, req });
    let sessionCreated = false;
    const sameUser = meUser && String(meUser._id) === String(user._id);
    if (!alreadyVerified && accountStatus(user) === 'active' && (!meUser || sameUser)) {
      await issueSession(req, res, user, true);
      sessionCreated = true;
      await mergeGuestCart(user, req.headers['x-guest-id']).catch(() => {});
    }
    return res.json({ ok: true, alreadyVerified, sessionCreated, user: publicUser(user) });
  }

  if (token) {
    const { user, alreadyVerified } = await verifyWithToken(token, appUrl);
    return finish(user, alreadyVerified);
  }
  if (code) {
    let user = null;
    if (meUser) {
      user = await User.findById(meUser._id);
    } else {
      const normalized = String(email || '').trim().toLowerCase();
      if (!normalized) {
        throw httpError('Enter the email you signed up with, then the 6-digit code from your inbox.', 400, 'EMAIL_REQUIRED');
      }
      user = await User.findOne({ email: normalized });
      if (user && await cleanupExpiredPending(user)) {
        throw httpError('This registration has expired. Please sign up again to receive a new verification code.', 410, 'PENDING_EXPIRED');
      }
      if (!user) {
        throw httpError('Incorrect code. Please check the code in your email and try again.', 400, 'INVALID_CODE');
      }
      if (user.emailVerified) {
        return res.json({ ok: true, alreadyVerified: true, sessionCreated: false, user: publicUser(user) });
      }
    }
    const { alreadyVerified } = await verifyWithCode(user, code, appUrl);
    return finish(user, alreadyVerified);
  }
  throw httpError('Enter the 6-digit code from your email.', 400, 'INVALID_CODE');
});

// Enumeration-safe: always the same generic answer.
export const resendVerify = asyncHandler(async (req, res) => {
  await connectDB();
  await resendVerificationForEmail(req.body?.email, appUrlFrom(req)).catch(() => {});
  res.json({ ok: true, message: 'If an unverified account exists for this email, a new verification code has been sent.' });
});

export const forgot = asyncHandler(async (req, res) => {
  await connectDB();
  const result = await requestPasswordReset(req.body?.email, appUrlFrom(req)).catch(() => ({}));
  if (result.user) {
    await recordCustomerActivity({ event: 'password_reset_requested', user: result.user, req });
  }
  res.json({ ok: true, message: 'If an account exists for this email, a password reset link has been sent.' });
});

export const resetSchema = z.object({
  token: z.string().min(1, 'Reset link is missing its security token.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

export const reset = asyncHandler(async (req, res) => {
  await connectDB();
  const user = await resetPasswordWithToken(req.body.token, await hashPassword(req.body.password));
  if (!user) {
    throw httpError('This reset link is invalid or has expired. Please request a new one.', 400, 'INVALID_TOKEN');
  }
  await recordCustomerActivity({ event: 'password_reset_completed', user, req });
  res.json({ ok: true, message: 'Password updated. Please sign in with your new password.' });
});
