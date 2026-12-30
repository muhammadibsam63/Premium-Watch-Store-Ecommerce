import crypto from 'crypto';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { User, Notification } from '@/lib/models';
import { requireUser, verifyPassword, createSession, rateLimit, apiError, logActivity } from '@/lib/auth';
import { validateEmailAddress } from '@/lib/emailValidation';
import { sendEmail, emailShell, esc } from '@/lib/mailer';
import { CODE_TTL_MS, RESEND_COOLDOWN_MS, MAX_CODE_ATTEMPTS } from '@/lib/verification';

/* Secure email change for the signed-in customer.
 *
 * Flow: POST { action:'request', email, currentPassword } validates the new
 * address with the same fake/disposable/typo/DNS rules as signup, checks it
 * is not taken (including by a pending registration), requires the current
 * password, then emails a 6-digit code TO THE NEW ADDRESS. The account email
 * only changes after POST { action:'verify', code } proves control of the
 * new mailbox. Codes are stored hashed (salted with user id + new email),
 * expire in 10 minutes, allow 5 attempts, 60s resend cooldown — the same
 * constants as lib/verification.js. If mail delivery fails, the pending
 * change is rolled back so no half-state remains (mirrors pending signup).
 * On success: emailVerified is set for the new address, tokenVersion is
 * bumped (every other session is revoked; this device gets a fresh session),
 * a notice is emailed to the OLD address, and an in-account notification is
 * created. POST { action:'resend' } re-issues; { action:'cancel' } clears.
 *
 * Storage note: lib/models.js (not owned by this workstream) has no
 * pendingEmail* fields yet, so the pending state is written as additive
 * fields via the raw collection and read back with lean(). The field names
 * below are exactly what should be added to userSchema; once they are, this
 * code keeps working unchanged. */

const FIELDS = ['pendingEmail', 'pendingEmailCodeHash', 'pendingEmailCodeExpires',
  'pendingEmailAttempts', 'pendingEmailSentAt'];

const codeHash = (userId, email, code) =>
  crypto.createHash('sha256').update(`${String(userId)}:${email}:${String(code).trim()}`).digest('hex');

function timingSafeEqualHex(a, b) {
  const ba = Buffer.from(String(a || ''), 'hex');
  const bb = Buffer.from(String(b || ''), 'hex');
  if (ba.length !== bb.length || ba.length === 0) return false;
  return crypto.timingSafeEqual(ba, bb);
}

async function freshUser(id) {
  return User.findById(id).lean();
}
async function setPending(id, values) {
  await User.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(String(id)) },
    { $set: { ...values, updatedAt: new Date() } },
  );
}
async function clearPending(id) {
  const unset = Object.fromEntries(FIELDS.map((f) => [f, '']));
  await User.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(String(id)) },
    { $unset: unset, $set: { updatedAt: new Date() } },
  );
}

function changeEmailMail({ name, code }) {
  const first = esc((name || '').split(' ')[0] || 'there');
  const spaced = esc(String(code).split('').join('  '));
  const html = emailShell('Confirm Your New Email', `
<p style="margin:0 0 14px;">Dear ${first},</p>
<p style="margin:0 0 6px;">You asked to move your AUREVÉ account to this email address. Enter this code in My Profile to confirm the change:</p>
<p style="text-align:center;margin:24px 0 8px;"><span style="display:inline-block;font-family:'Courier New',monospace;font-size:38px;font-weight:bold;letter-spacing:6px;color:#E8CC91;background:#031B15;border:1px solid rgba(214,179,106,.55);border-radius:14px;padding:16px 28px;">${spaced}</span></p>
<p style="text-align:center;margin:0 0 6px;color:#A9B1AA;font-size:13px;">This code expires in <strong style="color:#E9E2D0;">10 minutes</strong>. Never share it with anyone — AUREVÉ will never ask for it.</p>
<p style="margin:18px 0 0;color:#A9B1AA;font-size:13px;">If you did not request this change, ignore this email — your account stays on its current address.</p>`);
  const text = `Dear ${name || 'there'},\n\nYou asked to move your AUREVÉ account to this email address.\nYour confirmation code is: ${code}\nIt expires in 10 minutes. Never share it with anyone.\n\nIf you did not request this change, ignore this email.\n\nAUREVÉ WATCHES — TIMELESS BY DESIGN`;
  // Code in the body only — never the subject (subjects get logged).
  return { subject: 'Confirm your new AUREVÉ email address', html, text };
}

function oldAddressNotice({ name, newEmail }) {
  const first = esc((name || '').split(' ')[0] || 'there');
  const html = emailShell('Your Email Address Was Changed', `
<p style="margin:0 0 14px;">Dear ${first},</p>
<p style="margin:0;">The email address on your AUREVÉ account has been changed to <strong>${esc(newEmail)}</strong>, and all other signed-in devices have been signed out.</p>
<p style="margin:14px 0 0;color:#A9B1AA;font-size:13px;">If this was not you, contact AUREVÉ support immediately.</p>`);
  const text = `Dear ${name || 'there'},\n\nThe email address on your AUREVÉ account has been changed to ${newEmail}, and all other signed-in devices have been signed out.\nIf this was not you, contact AUREVÉ support immediately.\n\nAUREVÉ WATCHES — TIMELESS BY DESIGN`;
  return { subject: 'Your AUREVÉ email address was changed', html, text };
}

async function issueCode(user, newEmail) {
  const now = Date.now();
  const code = String(crypto.randomInt(100000, 1000000));
  const prev = Object.fromEntries(FIELDS.map((f) => [f, user[f]]));
  await setPending(user._id, {
    pendingEmail: newEmail,
    pendingEmailCodeHash: codeHash(user._id, newEmail, code),
    pendingEmailCodeExpires: new Date(now + CODE_TTL_MS),
    pendingEmailAttempts: 0,
    pendingEmailSentAt: new Date(now),
  });
  const mail = changeEmailMail({ name: user.name, code });
  const result = await sendEmail({ to: newEmail, template: 'email-change', ...mail });
  if (!result.sent) {
    // Roll back: a failed send must not strand a pending change (or kill a
    // code the customer already holds from an earlier request).
    if (prev.pendingEmail) await setPending(user._id, prev).catch(() => {});
    else await clearPending(user._id).catch(() => {});
    return { sent: false, reason: result.reason || 'failed' };
  }
  return { sent: true, expiresInSeconds: CODE_TTL_MS / 1000, cooldownSeconds: RESEND_COOLDOWN_MS / 1000 };
}

export async function GET() {
  try {
    const me = await requireUser();
    await connectDB();
    const user = await freshUser(me._id);
    const pending = user?.pendingEmail || null;
    const sentAt = user?.pendingEmailSentAt ? new Date(user.pendingEmailSentAt).getTime() : 0;
    return Response.json({
      email: user?.email || me.email,
      pendingEmail: pending,
      expiresAt: pending && user.pendingEmailCodeExpires ? user.pendingEmailCodeExpires : null,
      resendInSeconds: pending ? Math.max(0, Math.ceil((sentAt + RESEND_COOLDOWN_MS - Date.now()) / 1000)) : 0,
    });
  } catch (e) { return apiError(e); }
}

export async function POST(req) {
  try {
    const me = await requireUser();
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'request';
    await connectDB();
    const user = await freshUser(me._id);
    if (!user) return Response.json({ error: 'Please sign in to continue.' }, { status: 401 });

    if (action === 'cancel') {
      await clearPending(user._id);
      return Response.json({ ok: true, message: 'Email change cancelled. Your address is unchanged.' });
    }

    if (action === 'request' || action === 'resend') {
      if (!rateLimit(`acct-email-change:${user._id}`, 5, 15 * 60000)) {
        return Response.json({ error: 'Too many attempts. Please wait a few minutes and try again.' }, { status: 429 });
      }
      let newEmail;
      if (action === 'resend') {
        if (!user.pendingEmail) {
          return Response.json({ error: 'There is no pending email change. Enter your new email address first.' }, { status: 400 });
        }
        newEmail = user.pendingEmail;
      } else {
        // Same real-email rules as signup: format, typo, disposable, DNS.
        const check = await validateEmailAddress(body.email);
        if (!check.ok) {
          return Response.json(
            { error: check.error, code: check.code, field: 'email', ...(check.suggestion ? { suggestion: check.suggestion } : {}) },
            { status: 400 },
          );
        }
        newEmail = check.email;
        if (newEmail === String(user.email).toLowerCase()) {
          return Response.json({ error: 'That is already your account email address.', field: 'email' }, { status: 400 });
        }
        // Changing the sign-in identity requires the current password.
        if (!(await verifyPassword(body.currentPassword || '', user.passwordHash))) {
          return Response.json({ error: 'Current password is incorrect.', field: 'currentPassword' }, { status: 401 });
        }
      }
      const sentAt = user.pendingEmailSentAt ? new Date(user.pendingEmailSentAt).getTime() : 0;
      if (user.pendingEmail === newEmail && sentAt && Date.now() - sentAt < RESEND_COOLDOWN_MS) {
        const retryAfter = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - sentAt)) / 1000);
        return Response.json(
          { error: `Please wait ${retryAfter} seconds before requesting another code.`, code: 'RESEND_COOLDOWN', retryAfter },
          { status: 429 },
        );
      }
      const taken = await User.findOne({ email: newEmail, _id: { $ne: user._id } }).select('_id').lean();
      if (taken) {
        return Response.json({ error: 'An account with this email address already exists.', field: 'email' }, { status: 409 });
      }
      const issued = await issueCode(user, newEmail);
      if (!issued.sent) {
        return Response.json({
          error: issued.reason === 'not_configured'
            ? 'Email delivery is not configured on this store yet, so we cannot send the confirmation code. Your address is unchanged — please contact support.'
            : 'We could not send the confirmation code to that address. Your email is unchanged — please check the address and try again.',
          code: issued.reason === 'not_configured' ? 'EMAIL_NOT_CONFIGURED' : 'EMAIL_DELIVERY_FAILED',
        }, { status: 502 });
      }
      return Response.json({
        ok: true, pendingEmail: newEmail,
        expiresInSeconds: issued.expiresInSeconds, cooldownSeconds: issued.cooldownSeconds,
        message: `Confirmation code sent to ${newEmail}. Enter it to finish the change.`,
      });
    }

    if (action === 'verify') {
      if (!rateLimit(`acct-email-verify:${user._id}`, 10, 15 * 60000)) {
        return Response.json({ error: 'Too many attempts. Please wait a few minutes and try again.' }, { status: 429 });
      }
      if (!user.pendingEmail || !user.pendingEmailCodeHash) {
        return Response.json({ error: 'There is no pending email change. Enter your new email address first.' }, { status: 400 });
      }
      if ((user.pendingEmailAttempts || 0) >= MAX_CODE_ATTEMPTS) {
        await clearPending(user._id);
        return Response.json({ error: 'Too many incorrect codes. Please request a new code to try again.', code: 'CODE_ATTEMPTS_EXCEEDED' }, { status: 429 });
      }
      if (!user.pendingEmailCodeExpires || new Date(user.pendingEmailCodeExpires).getTime() < Date.now()) {
        return Response.json({ error: 'This code has expired. Request a new code and try again.', code: 'CODE_EXPIRED' }, { status: 410 });
      }
      const code = String(body.code || '').replace(/\D/g, '');
      if (code.length !== 6 || !timingSafeEqualHex(codeHash(user._id, user.pendingEmail, code), user.pendingEmailCodeHash)) {
        await setPending(user._id, { pendingEmailAttempts: (user.pendingEmailAttempts || 0) + 1 });
        const left = MAX_CODE_ATTEMPTS - ((user.pendingEmailAttempts || 0) + 1);
        return Response.json({
          error: left > 0
            ? `That code is incorrect. ${left} attempt${left === 1 ? '' : 's'} remaining.`
            : 'That code is incorrect. Please request a new code to try again.',
          code: 'CODE_INVALID',
        }, { status: 400 });
      }
      const newEmail = user.pendingEmail;
      const oldEmail = user.email;
      // Re-check uniqueness at the moment of change (race-safe enough with
      // the unique index as backstop).
      const taken = await User.findOne({ email: newEmail, _id: { $ne: user._id } }).select('_id').lean();
      if (taken) {
        await clearPending(user._id);
        return Response.json({ error: 'An account with this email address already exists.', field: 'email' }, { status: 409 });
      }
      const unset = Object.fromEntries(FIELDS.map((f) => [f, '']));
      try {
        await User.collection.updateOne(
          { _id: new mongoose.Types.ObjectId(String(user._id)) },
          {
            $set: {
              email: newEmail, emailVerified: true, emailVerifiedAt: new Date(),
              tokenVersion: (user.tokenVersion || 0) + 1, updatedAt: new Date(),
            },
            $unset: unset,
          },
        );
      } catch (e) {
        if (e?.code === 11000) {
          await clearPending(user._id).catch(() => {});
          return Response.json({ error: 'An account with this email address already exists.', field: 'email' }, { status: 409 });
        }
        throw e;
      }
      const updated = await freshUser(user._id);
      // Revoke every other session; keep this device signed in.
      await createSession(updated, true);
      await Notification.create({
        userId: user._id, title: 'Email address changed',
        body: `Your account email is now ${newEmail}. All other devices have been signed out.`,
        href: '/account/security',
      }).catch(() => {});
      const notice = oldAddressNotice({ name: user.name, newEmail });
      await sendEmail({ to: oldEmail, template: 'email-changed-notice', ...notice }).catch(() => {});
      await logActivity(updated, 'email_changed', 'User', user._id, `${oldEmail} -> ${newEmail}`);
      return Response.json({ ok: true, email: newEmail, message: `Your email address is now ${newEmail}.` });
    }

    return Response.json({ error: 'Unknown action.' }, { status: 400 });
  } catch (e) { return apiError(e); }
}
