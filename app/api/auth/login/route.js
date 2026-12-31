import { connectDB } from '@/lib/db';
import { createSession, publicUser, rateLimit, apiError } from '@/lib/auth';
import { attemptLogin } from '@/lib/verification';
import { mergeGuestCart } from '@/lib/commerce';
import { recordCustomerActivity } from '@/lib/customerActivity';

// Response contract:
//  200 { user } — session cookie set (legacy unverified included, banner state)
//  401 { error, code:'INVALID_CREDENTIALS' } — generic, no enumeration
//  403 { error, code:'EMAIL_NOT_VERIFIED', pendingVerification:true,
//        verificationRequired:true, email, verifyUrl } — pending registration,
//        correct password but NO session; verify/resend is the way forward
//  403 { error, code:'ACCOUNT_SUSPENDED' } / 423 { error, code:'ACCOUNT_LOCKED' }
export async function POST(req) {
  try {
    const { email, password, remember = true } = await req.json();
    if (!email || !password) return Response.json({ error: 'Email and password are required.' }, { status: 400 });
    if (!rateLimit(`login:${String(email).trim().toLowerCase()}`, 10, 60000)) {
      return Response.json({ error: 'Too many attempts. Please wait a minute.', code: 'RATE_LIMITED' }, { status: 429 });
    }
    await connectDB();
    const { outcome, user } = await attemptLogin(email, password);
    // Activity logging is fire-and-forget safe (never throws, never
    // changes the response contract / enumeration behaviour).
    if (outcome === 'invalid') {
      await recordCustomerActivity({ event: 'login_failure', user, email, req });
      return Response.json({ error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' }, { status: 401 });
    }
    if (outcome === 'locked') {
      await recordCustomerActivity({ event: 'login_failure', user, email, details: 'account temporarily locked', req });
      return Response.json({ error: 'Account temporarily locked after repeated attempts. Try again in 15 minutes.', code: 'ACCOUNT_LOCKED' }, { status: 423 });
    }
    if (outcome === 'pending') {
      await recordCustomerActivity({ event: 'login_blocked_pending', user, req });
      return Response.json({
        error: 'Please verify your email to activate your account. Enter the 6-digit code we sent you, or request a new one.',
        code: 'EMAIL_NOT_VERIFIED', pendingVerification: true, verificationRequired: true,
        email: user.email,
        verifyUrl: `/verify-email?email=${encodeURIComponent(user.email)}`,
      }, { status: 403 });
    }
    if (outcome === 'suspended') {
      await recordCustomerActivity({ event: 'login_blocked_suspended', user, req });
      return Response.json({ error: 'This account has been suspended. Please contact us.', code: 'ACCOUNT_SUSPENDED' }, { status: 403 });
    }
    if (outcome === 'deleted') {
      await recordCustomerActivity({ event: 'login_blocked_deleted', user, req });
      return Response.json({ error: 'Invalid email or password.', code: 'INVALID_CREDENTIALS' }, { status: 401 });
    }
    await createSession(user, remember);
    await recordCustomerActivity({ event: 'login_success', user, req });
    await mergeGuestCart(user, req.headers.get('x-guest-id')).catch(() => {});
    return Response.json({ user: publicUser(user) });
  } catch (e) { return apiError(e); }
}
