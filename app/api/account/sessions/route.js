import { cookies, headers } from 'next/headers';
import { connectDB } from '@/lib/db';
import { User, Notification } from '@/lib/models';
import { requireUser, createSession, destroySession, apiError } from '@/lib/auth';

// Sessions are stateless JWTs (no per-device session table), so there is no
// honest device list to show. What is real:
//  - GET reports the current session (issued/expiry from the JWT itself,
//    device from this request's user-agent, last sign-in from the account).
//  - POST { action: 'revokeOthers' } bumps tokenVersion — every other
//    device's JWT stops matching and is signed out on its next request —
//    then re-issues this device's session.
//  - POST { action: 'revokeAll' } bumps tokenVersion and signs out here too.
function jwtPayload(token) {
  try {
    const part = String(token || '').split('.')[1];
    if (!part) return null;
    return JSON.parse(Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  } catch { return null; }
}
function deviceLabel(ua) {
  const s = String(ua || '');
  const browser = /Edg\//.test(s) ? 'Microsoft Edge'
    : /OPR\//.test(s) ? 'Opera'
    : /Chrome\//.test(s) ? 'Chrome'
    : /Firefox\//.test(s) ? 'Firefox'
    : /Safari\//.test(s) ? 'Safari' : 'Web browser';
  const os = /iPhone|iPad/.test(s) ? 'iOS'
    : /Android/.test(s) ? 'Android'
    : /Windows/.test(s) ? 'Windows'
    : /Mac OS X/.test(s) ? 'macOS'
    : /Linux/.test(s) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

export async function GET() {
  try {
    const user = await requireUser();
    const jar = await cookies();
    const payload = jwtPayload(jar.get('aureve_session')?.value);
    const h = await headers();
    return Response.json({
      current: {
        device: deviceLabel(h.get('user-agent')),
        issuedAt: payload?.iat ? new Date(payload.iat * 1000).toISOString() : null,
        expiresAt: payload?.exp ? new Date(payload.exp * 1000).toISOString() : null,
      },
      lastLoginAt: user.lastLoginAt || null,
      memberSince: user.createdAt || null,
    });
  } catch (e) { return apiError(e); }
}

export async function POST(req) {
  try {
    const user = await requireUser();
    const { action } = await req.json().catch(() => ({}));
    if (!['revokeOthers', 'revokeAll'].includes(action)) {
      return Response.json({ error: 'Unknown action.' }, { status: 400 });
    }
    await connectDB();
    const updated = await User.findByIdAndUpdate(
      user._id, { $inc: { tokenVersion: 1 } }, { new: true },
    ).lean();
    if (!updated) return Response.json({ error: 'Please sign in to continue.' }, { status: 401 });
    await Notification.create({
      userId: user._id, title: 'Sessions signed out',
      body: action === 'revokeAll'
        ? 'You signed out on all devices. Sign in again to continue.'
        : 'You signed out on all other devices. This device stays signed in.',
      href: '/account/security',
    }).catch(() => {});
    if (action === 'revokeOthers') {
      await createSession(updated, true);
      return Response.json({ ok: true, message: 'All other devices have been signed out. This device stays signed in.' });
    }
    await destroySession();
    return Response.json({ ok: true, signedOut: true, message: 'You have been signed out on all devices.' });
  } catch (e) { return apiError(e); }
}
