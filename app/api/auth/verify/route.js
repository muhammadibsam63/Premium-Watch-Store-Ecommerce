import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
import { getSessionUser, createSession, publicUser, rateLimit, apiError } from '@/lib/auth';
import { verifyWithCode, verifyWithToken, cleanupExpiredPending, accountStatus, appUrlFrom } from '@/lib/verification';
import { mergeGuestCart } from '@/lib/commerce';
import { recordCustomerActivity } from '@/lib/customerActivity';

// Verify a pending registration (email + code, no session needed) or a legacy
// unverified account (session + code), or via the single-use email link
// ({ token }). A session is issued only on a fresh successful verification
// (activation) — never for an already-verified account named by email alone,
// and never over someone else's existing session.
//  200 { ok, alreadyVerified, sessionCreated, user }
//  4xx { error, code: INVALID_CODE|CODE_EXPIRED|CODE_LOCKED|NO_CODE|
//        INVALID_TOKEN|TOKEN_EXPIRED|PENDING_EXPIRED|EMAIL_REQUIRED, attemptsLeft? }
export async function POST(req) {
  try {
    const { code, token, email } = await req.json().catch(() => ({}));
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!rateLimit(`verify-ip:${ip}`, 30, 60000)) {
      return Response.json({ error: 'Too many attempts. Please wait a minute.', code: 'RATE_LIMITED' }, { status: 429 });
    }
    await connectDB();
    const appUrl = appUrlFrom(req);
    const me = await getSessionUser();

    async function finish(user, alreadyVerified) {
      if (!alreadyVerified) await recordCustomerActivity({ event: 'email_verified', user, req });
      let sessionCreated = false;
      const sameUser = me && String(me._id) === String(user._id);
      if (!alreadyVerified && accountStatus(user) === 'active' && (!me || sameUser)) {
        await createSession(user, true);
        sessionCreated = true;
        await mergeGuestCart(user, req.headers.get('x-guest-id')).catch(() => {});
      }
      return Response.json({ ok: true, alreadyVerified, sessionCreated, user: publicUser(user) });
    }

    if (token) {
      const { user, alreadyVerified } = await verifyWithToken(token, appUrl);
      return finish(user, alreadyVerified);
    }
    if (code) {
      let user = null;
      if (me) {
        if (!rateLimit(`verify:${me._id}`, 15, 60000)) {
          return Response.json({ error: 'Too many attempts. Please wait a minute.', code: 'RATE_LIMITED' }, { status: 429 });
        }
        user = await User.findById(me._id);
      } else {
        const normalized = String(email || '').trim().toLowerCase();
        if (!normalized) {
          return Response.json(
            { error: 'Enter the email you signed up with, then the 6-digit code from your inbox.', code: 'EMAIL_REQUIRED' },
            { status: 400 },
          );
        }
        if (!rateLimit(`verify-email:${normalized}`, 15, 60000)) {
          return Response.json({ error: 'Too many attempts. Please wait a minute.', code: 'RATE_LIMITED' }, { status: 429 });
        }
        user = await User.findOne({ email: normalized });
        if (user && await cleanupExpiredPending(user)) {
          return Response.json(
            { error: 'This registration has expired. Please sign up again to receive a new verification code.', code: 'PENDING_EXPIRED' },
            { status: 410 },
          );
        }
        if (!user) {
          // Generic: do not reveal whether this email has an account.
          return Response.json({ error: 'Incorrect code. Please check the code in your email and try again.', code: 'INVALID_CODE' }, { status: 400 });
        }
        if (user.emailVerified) {
          // No proof of mailbox ownership in this request — report state only,
          // issue no session. The user should simply sign in.
          return Response.json({ ok: true, alreadyVerified: true, sessionCreated: false, user: publicUser(user) });
        }
      }
      const { alreadyVerified } = await verifyWithCode(user, code, appUrl);
      return finish(user, alreadyVerified);
    }
    return Response.json({ error: 'Enter the 6-digit code from your email.', code: 'INVALID_CODE' }, { status: 400 });
  } catch (e) {
    if (e.code) return Response.json({ error: e.message, code: e.code, ...(e.attemptsLeft !== undefined ? { attemptsLeft: e.attemptsLeft } : {}) }, { status: e.status || 400 });
    return apiError(e);
  }
}
