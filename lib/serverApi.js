/* Server-side Express API client for SSR / server components.
 *
 * Replaces the old direct-DB session lookup (lib/auth getSessionUser):
 * the session cookie is forwarded to GET {API}/api/auth/me and the API
 * remains the single authority on who is signed in.
 *
 * NOTE (integrator): cookie forwarding only sees the cookie when the
 * browser actually sends it to the frontend origin — true on localhost
 * (cookies ignore port: frontend :3000, API :4000) and on a shared parent
 * domain, but NOT across separate *.vercel.app subdomains, where the
 * API-issued cookie is never sent to the storefront domain. Production
 * SSR auth therefore needs a shared custom domain (or client-side auth
 * gating) — client fetches are unaffected (credentials: 'include').
 */
import { cache } from 'react';
import { cookies } from 'next/headers';
import { apiUrl, serverApiBase } from './api.js';

const SESSION_COOKIE = 'aureve_session';

/** Raw server-side API fetch with the session cookie forwarded. */
export async function serverApiFetch(path, opts = {}) {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const headers = { Accept: 'application/json', ...(opts.headers || {}) };
  if (token) headers.Cookie = `${SESSION_COOKIE}=${token}`;
  return fetch(apiUrl(path, serverApiBase()), {
    ...opts,
    headers,
    cache: 'no-store',
    signal: opts.signal || AbortSignal.timeout(8000),
  });
}

/** Parsed JSON, or null on any failure (API down, non-2xx, bad JSON). */
export async function serverApiJson(path, opts = {}) {
  try {
    const res = await serverApiFetch(path, opts);
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch { return null; }
}

/** Current signed-in user via /api/auth/me, or null.
 *  Shape-compatible with the old DB user for page code: `_id` is
 *  normalised from the API's `id`. Fields the API does not return yet
 *  (avatarUrl, firstName, preferences, lastLoginAt, …) stay undefined —
 *  pages already guard them with `user?.x || ''` defaults. */
export const getSessionUser = cache(async () => {
  const jar = await cookies();
  if (!jar.get(SESSION_COOKIE)?.value) return null; // guest: no API round-trip
  const data = await serverApiJson('/api/auth/me');
  const u = data?.user || null;
  if (!u) return null;
  return { ...u, _id: u._id || u.id, id: u.id || u._id, status: u.status || u.accountStatus || 'active' };
});
export const getCurrentUser = getSessionUser;

/** Same public shape lib/auth publicUser() produced. */
export function publicUser(u) {
  if (!u) return null;
  const status = u.status || u.accountStatus || 'active';
  return {
    id: String(u.id || u._id), name: u.name, email: u.email, phone: u.phone || '',
    role: u.role, status, accountStatus: status, pendingVerification: status === 'pending',
    emailVerified: !!u.emailVerified, emailVerifiedAt: u.emailVerifiedAt || null,
    marketingConsent: !!u.marketingConsent, createdAt: u.createdAt,
  };
}
