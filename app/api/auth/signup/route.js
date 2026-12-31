import { connectDB } from '@/lib/db';
import { rateLimit, apiError } from '@/lib/auth';
import { signupAccount, appUrlFrom, PENDING_TTL_MS } from '@/lib/verification';
import { recordCustomerActivity } from '@/lib/customerActivity';

// Pending-registration signup (§10). Response contract:
//  200 { ok, pendingVerification:true, verificationRequired:true, email,
//        emailConfigured:true, codeExpiresInSeconds, cooldownSeconds,
//        pendingExpiresInSeconds, message }   — code emailed, NO session yet
//  400 { error, code: EMAIL_*, field:'email', suggestion? }  fake/disposable/
//        typo/format — no account or pending record created
//  409 { error, code:'ACCOUNT_EXISTS' }       active/suspended account exists
//  409 { error, code:'PENDING_VERIFICATION', pendingVerification:true,
//        verificationRequired:true, email, verifyUrl }
//  502/503 { error, code:'EMAIL_DELIVERY_FAILED'|'EMAIL_NOT_CONFIGURED',
//        retryable:true } — mail submission failed, pending record deleted,
//        NO verificationRequired/codeExpiresInSeconds, same email may retry
export async function POST(req) {
  try {
    const { name, email, phone, password, marketingConsent } = await req.json();
    if (!name?.trim() || !email || !password) return Response.json({ error: 'Name, email and password are required.' }, { status: 400 });
    if (String(password).length < 8) return Response.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!rateLimit(`signup:${String(email).trim().toLowerCase()}`, 5, 60000) || !rateLimit(`signup-ip:${ip}`, 20, 60000)) {
      return Response.json({ error: 'Too many attempts. Please wait a minute.', code: 'RATE_LIMITED' }, { status: 429 });
    }
    await connectDB();
    const result = await signupAccount({
      name, email, phone, password, marketingConsent, appUrl: appUrlFrom(req),
    });
    switch (result.outcome) {
      case 'invalid_email': {
        const { check } = result;
        return Response.json(
          { error: check.error, code: check.code, field: 'email', ...(check.suggestion ? { suggestion: check.suggestion } : {}) },
          { status: 400 },
        );
      }
      case 'duplicate_active':
        return Response.json(
          { error: 'An account with this email already exists. Please sign in.', code: 'ACCOUNT_EXISTS' },
          { status: 409 },
        );
      case 'duplicate_pending':
        return Response.json({
          error: 'You already started creating an account with this email. Enter the verification code we sent you, or request a new one.',
          code: 'PENDING_VERIFICATION', pendingVerification: true, verificationRequired: true,
          email: result.user.email,
          verifyUrl: `/verify-email?email=${encodeURIComponent(result.user.email)}`,
        }, { status: 409 });
      case 'mail_failed': {
        const notConfigured = result.reason === 'not_configured';
        return Response.json({
          error: notConfigured
            ? 'Email delivery is not configured on this store yet, so we could not send your verification code. Your account was not created — please try again later or contact us.'
            : 'We could not send your verification email right now, so your account was not created. Please check the email address and try again in a few minutes.',
          code: notConfigured ? 'EMAIL_NOT_CONFIGURED' : 'EMAIL_DELIVERY_FAILED',
          retryable: true,
        }, { status: notConfigured ? 503 : 502 });
      }
      default: // 'pending' — provider accepted the mail; only now show verify UI
        await recordCustomerActivity({ event: 'registration_pending', user: result.user, req });
        return Response.json({
          ok: true,
          pendingVerification: true,
          verificationRequired: true,
          email: result.user.email,
          emailConfigured: true,
          codeExpiresInSeconds: result.mail.expiresInSeconds || 600,
          cooldownSeconds: result.mail.cooldownSeconds || 60,
          pendingExpiresInSeconds: PENDING_TTL_MS / 1000,
          message: 'We sent a 6-digit verification code to your email. Enter it to activate your account.',
        });
    }
  } catch (e) { return apiError(e); }
}
