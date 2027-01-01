// Session auth — deliberately COMPATIBLE with the Next.js storefront:
// same cookie name (aureve_session), same HS256 JWT claims
// { sub, role, email, tv } signed with the same SESSION_SECRET, same
// bcrypt password hashes in the same users collection. A session issued by
// either backend is accepted by the other; password reset/change bumps
// tokenVersion and invalidates sessions on both.
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import { env, sessionSecretBytes } from '../config/env.js';
import { User, ActivityLog } from '../models/index.js';
import { hasPermission, isStaff } from '../utils/utils.js';
import { accountStatus, sessionTokenCurrent } from '../services/verification.js';

export const COOKIE = 'aureve_session';
export const hashPassword = (pw) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw, hash) => bcrypt.compare(pw, hash);

export async function issueSession(req, res, user, remember = true) {
  const days = remember ? 30 : 1;
  const token = await new SignJWT({
    sub: String(user._id), role: user.role, email: user.email, tv: user.tokenVersion || 0,
  }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt()
    .setExpirationTime(`${days}d`).sign(sessionSecretBytes());
  // Cross-site cookie (storefront origin != API origin) needs
  // SameSite=None + Secure; same-site/localhost keeps Lax.
  const origin = req.headers.origin || '';
  const crossSite = env.isProd && origin && !origin.includes(req.headers.host || '');
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: crossSite ? 'none' : 'lax',
    secure: env.isProd,
    path: '/',
    maxAge: days * 86400 * 1000,
  });
  return token;
}

export function clearSession(res) {
  res.cookie(COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: env.isProd, path: '/', maxAge: 0 });
}

function tokenFrom(req) {
  if (req.cookies?.[COOKIE]) return req.cookies[COOKIE];
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') ? auth.slice(7) : null;
}

export async function getSessionUser(req) {
  try {
    const token = tokenFrom(req);
    if (!token) return null;
    const { payload } = await jwtVerify(token, sessionSecretBytes());
    await connectDB();
    const user = await User.findById(payload.sub).lean();
    if (!user || accountStatus(user) !== 'active') return null;
    if (!sessionTokenCurrent(payload, user)) return null;
    return user;
  } catch { return null; }
}

// Attaches req.user when a valid session exists; never rejects.
export async function attachUser(req, _res, next) {
  req.user = await getSessionUser(req).catch(() => null);
  next();
}

export function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in to continue' });
  return next();
}

// RBAC: staff role + optional permission key (same matrix as the storefront,
// lib/utils ROLE_PERMISSIONS, mirrored in src/utils/utils.js).
export function requireAdmin(perm) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Please sign in' });
    if (!isStaff(req.user.role)) return res.status(403).json({ error: 'Admin access required' });
    if (perm && !hasPermission(req.user.role, perm)) {
      return res.status(403).json({ error: `Your role (${req.user.role.replace('_', ' ')}) cannot access ${perm}` });
    }
    return next();
  };
}

export function publicUser(u) {
  if (!u) return null;
  const status = accountStatus(u);
  return {
    id: String(u._id), name: u.name, email: u.email, phone: u.phone || '',
    role: u.role, status, accountStatus: status,
    pendingVerification: status === 'pending',
    emailVerified: !!u.emailVerified, emailVerifiedAt: u.emailVerifiedAt || null,
    marketingConsent: !!u.marketingConsent, createdAt: u.createdAt,
  };
}

export async function logActivity(actor, action, entity, entityId, details) {
  try {
    await ActivityLog.create({
      actor: actor?.email || 'system', actorRole: actor?.role || 'system',
      action, entity, entityId: String(entityId || ''), details,
    });
  } catch { /* audit logging must never break the request */ }
}
