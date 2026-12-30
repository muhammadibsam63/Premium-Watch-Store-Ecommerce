import { cookies, headers } from 'next/headers';
import { getSessionUser, publicUser } from '@/lib/auth.js';
import SecurityPanel from '@/components/account/SecurityPanel.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Security Settings — AUREVÉ' };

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

export default async function SecurityPage() {
  const user = await getSessionUser();
  if (!user) return null;
  const jar = await cookies();
  const payload = jwtPayload(jar.get('aureve_session')?.value);
  const h = await headers();
  const session = {
    device: deviceLabel(h.get('user-agent')),
    issuedAt: payload?.iat ? new Date(payload.iat * 1000).toISOString() : null,
    expiresAt: payload?.exp ? new Date(payload.exp * 1000).toISOString() : null,
    lastLoginAt: user.lastLoginAt ? new Date(user.lastLoginAt).toISOString() : null,
  };
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>Security <em>Settings</em></h1>
        <p>Email verification, your password and your signed-in sessions.</p>
      </div>
      <SecurityPanel user={publicUser(user)} session={session} />
    </div>
  );
}
