import { connectDB } from '@/lib/db';
import { rateLimit, apiError, mailerConfigured } from '@/lib/auth';
import { requestPasswordReset, appUrlFrom } from '@/lib/verification';
import { recordCustomerActivity } from '@/lib/customerActivity';

// Enumeration-safe (§11): identical generic response whether the account
// exists, is pending/suspended, or mail delivery failed. emailConfigured
// only reports whether this store can send mail at all.
export async function POST(req) {
  try {
    const { email } = await req.json();
    if (!email) return Response.json({ error: 'Email is required.' }, { status: 400 });
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!rateLimit(`forgot:${String(email).trim().toLowerCase()}`, 5, 60000) || !rateLimit(`forgot-ip:${ip}`, 10, 60000)) {
      return Response.json({ error: 'Too many attempts. Please wait a minute.', code: 'RATE_LIMITED' }, { status: 429 });
    }
    await connectDB();
    const reset = await requestPasswordReset(email, appUrlFrom(req)).catch(() => null);
    // Recorded only when the account exists; response stays generic.
    if (reset?.user) await recordCustomerActivity({ event: 'password_reset_requested', user: reset.user, req });
    return Response.json({ ok: true, emailConfigured: mailerConfigured() });
  } catch (e) { return apiError(e); }
}
