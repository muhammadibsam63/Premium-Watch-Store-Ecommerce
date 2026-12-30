import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { cookies } from 'next/headers';
import { connectDB } from './db.js';
import { User } from './models.js';
import { hasPermission, isStaff } from './utils.js';
import { accountStatus, sessionTokenCurrent } from './verification.js';

const COOKIE = 'aureve_session';
function secret() {
  const s = process.env.SESSION_SECRET || process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === 'production' && process.env.VERCEL) throw new Error('SESSION_SECRET not configured');
  return new TextEncoder().encode(s || 'aureve-dev-secret-change-in-production-0123456789');
}
export const hashPassword = (pw) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw, hash) => bcrypt.compare(pw, hash);
export const tokenHash = (t) => crypto.createHash('sha256').update(t).digest('hex');
export const randomToken = () => crypto.randomBytes(32).toString('hex');

export async function createSession(user, remember = true) {
  const days = remember ? 30 : 1;
  // tv = tokenVersion at issue time; password reset/change bumps it and
  // thereby invalidates every previously issued session (see verification.js).
  const token = await new SignJWT({ sub: String(user._id), role: user.role, email: user.email, tv: user.tokenVersion || 0 })
    .setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime(`${days}d`).sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: days * 86400 });
  return token;
}
export async function destroySession() {
  const jar = await cookies();
  jar.set(COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
}
export async function getSessionUser() {
  try {
    const jar = await cookies();
    const token = jar.get(COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, secret());
    await connectDB();
    const user = await User.findById(payload.sub).lean();
    // Pending registrations have no session; suspended accounts lose theirs.
    // Legacy unverified accounts are 'active' and keep their session.
    if (!user || accountStatus(user) !== 'active') return null;
    if (!sessionTokenCurrent(payload, user)) return null;
    return user;
  } catch { return null; }
}
export async function requireUser() {
  const u = await getSessionUser();
  if (!u) throw Object.assign(new Error('Please sign in to continue'), { status: 401 });
  return u;
}
export async function requireAdmin(perm) {
  const u = await getSessionUser();
  if (!u) throw Object.assign(new Error('Please sign in'), { status: 401 });
  if (!isStaff(u.role)) throw Object.assign(new Error('Admin access required'), { status: 403 });
  if (perm && !hasPermission(u.role, perm)) throw Object.assign(new Error(`Your role (${u.role.replace('_',' ')}) cannot access ${perm}`), { status: 403 });
  return u;
}
export function publicUser(u) {
  if (!u) return null;
  const status = accountStatus(u);
  return { id: String(u._id), name: u.name, email: u.email, phone: u.phone || '', role: u.role, status, accountStatus: status, pendingVerification: status === 'pending', emailVerified: !!u.emailVerified, emailVerifiedAt: u.emailVerifiedAt || null, marketingConsent: !!u.marketingConsent, createdAt: u.createdAt };
}
// simple in-process rate limit (per instance; documented limitation)
const buckets = new Map();
export function rateLimit(key, limit = 10, windowMs = 60000) {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) return false;
  arr.push(now); buckets.set(key, arr);
  return true;
}
export function apiError(e) {
  const status = e.status || 500;
  if (status >= 500) console.error('[aureve api]', e);
  return Response.json({ error: status >= 500 ? 'Something went wrong. Please try again.' : e.message }, { status });
}
export async function logActivity(actor, action, entity, entityId, details) {
  try {
    const { ActivityLog } = await import('./models.js');
    await ActivityLog.create({ actor: actor?.email || 'system', actorRole: actor?.role || 'system', action, entity, entityId: String(entityId || ''), details });
  } catch {}
}
export { sendEmail, emailShell, mailerConfigured } from './mailer.js';
