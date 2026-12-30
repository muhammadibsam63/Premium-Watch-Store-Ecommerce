import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
import { getSessionUser, rateLimit, apiError, mailerConfigured } from '@/lib/auth';
import { issueVerification, resendVerificationForEmail, appUrlFrom } from '@/lib/verification';

// Signed-in (legacy unverified): real status for your own account — cooldown
// 429, and an honest 502/503 when delivery fails (no fake "sent").
// Signed-out with {email} (pending registration): always the same generic
// 200 response whether or not an account exists / mail was sent, so this
// endpoint never enumerates accounts. Cooldown + rate limits still apply
// internally; a failed send restores the previous code (see verification.js).
export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    await connectDB();
    const me = await getSessionUser();
    if (me) {
      if (!rateLimit(`resend:${me._id}`, 5, 600000) || !rateLimit(`resend-ip:${ip}`, 10, 600000)) {
        return Response.json({ error: 'Too many resend requests. Please wait a few minutes.', code: 'RATE_LIMITED' }, { status: 429 });
      }
      const user = await User.findById(me._id);
      if (user.emailVerified) return Response.json({ ok: true, alreadyVerified: true, emailConfigured: mailerConfigured() });
      const mail = await issueVerification(user, appUrlFrom(req));
      if (mail.reason === 'cooldown') {
        return Response.json({ error: `Please wait ${mail.retryAfter} seconds before requesting another code.`, code: 'COOLDOWN', retryAfter: mail.retryAfter }, { status: 429 });
      }
      if (!mail.sent) {
        const notConfigured = mail.reason === 'not_configured';
        return Response.json({
          error: notConfigured
            ? 'Email delivery is not configured on this store yet, so the code could not be sent.'
            : 'We could not send a new verification code right now. Your previous code may still work — please try again in a few minutes.',
          code: notConfigured ? 'EMAIL_NOT_CONFIGURED' : 'EMAIL_DELIVERY_FAILED',
          retryable: true,
        }, { status: notConfigured ? 503 : 502 });
      }
      return Response.json({
        ok: true, emailConfigured: true,
        message: 'A new verification code has been sent to your email.',
        cooldownSeconds: mail.cooldownSeconds || 60,
        codeExpiresInSeconds: mail.expiresInSeconds || 600,
      });
    }
    const email = String(body.email || '').trim().toLowerCase();
    if (email && rateLimit(`resend-anon:${email}`, 3, 600000) && rateLimit(`resend-ip:${ip}`, 10, 600000)) {
      await resendVerificationForEmail(email, appUrlFrom(req)).catch(() => {});
    }
    return Response.json({ ok: true, message: 'If an unverified account exists for that email, a new verification code is on its way.' });
  } catch (e) { return apiError(e); }
}
