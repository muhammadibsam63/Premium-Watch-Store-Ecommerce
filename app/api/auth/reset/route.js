import { connectDB } from '@/lib/db';
import { hashPassword, destroySession, rateLimit, apiError } from '@/lib/auth';
import { resetPasswordWithToken } from '@/lib/verification';
import { recordCustomerActivity } from '@/lib/customerActivity';

// Single-use, 1-hour expiry. On success tokenVersion is bumped, invalidating
// every existing session for the account; this browser's cookie is cleared.
export async function POST(req) {
  try {
    const { token, password } = await req.json();
    if (!token || !password || String(password).length < 8) {
      return Response.json({ error: 'A valid token and a password of at least 8 characters are required.' }, { status: 400 });
    }
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!rateLimit(`reset-ip:${ip}`, 10, 60000)) {
      return Response.json({ error: 'Too many attempts. Please wait a minute.', code: 'RATE_LIMITED' }, { status: 429 });
    }
    await connectDB();
    const user = await resetPasswordWithToken(token, await hashPassword(password));
    if (!user) return Response.json({ error: 'This reset link is invalid or has expired.', code: 'RESET_INVALID' }, { status: 400 });
    await recordCustomerActivity({ event: 'password_reset_completed', user, req });
    await destroySession();
    return Response.json({ ok: true });
  } catch (e) { return apiError(e); }
}
