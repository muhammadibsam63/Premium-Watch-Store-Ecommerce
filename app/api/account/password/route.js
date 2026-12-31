import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
import { requireUser, verifyPassword, hashPassword, createSession, apiError } from '@/lib/auth';
import { recordCustomerActivity } from '@/lib/customerActivity';

// Changing the password invalidates every other session (tokenVersion bump)
// and any outstanding reset link; this browser is re-issued a fresh session
// so the user is not signed out mid-flow.
export async function POST(req) {
  try {
    const me = await requireUser();
    const { currentPassword, newPassword } = await req.json();
    if (!newPassword || String(newPassword).length < 8) {
      return Response.json({ error: 'New password must be at least 8 characters.' }, { status: 400 });
    }
    await connectDB();
    const u = await User.findById(me._id);
    if (!(await verifyPassword(currentPassword || '', u.passwordHash))) {
      return Response.json({ error: 'Current password is incorrect.' }, { status: 401 });
    }
    u.passwordHash = await hashPassword(newPassword);
    u.tokenVersion = (u.tokenVersion || 0) + 1;
    u.resetTokenHash = undefined;
    u.resetTokenExpires = undefined;
    await u.save();
    await recordCustomerActivity({ event: 'password_changed', user: u, req });
    await createSession(u, true);
    return Response.json({ ok: true });
  } catch (e) { return apiError(e); }
}
