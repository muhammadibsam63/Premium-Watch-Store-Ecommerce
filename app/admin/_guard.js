'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiUrl, guestHeaders } from '@/lib/api.js';
import { hasPermission, isStaff } from '@/lib/utils';

/* Client-side admin guard + data helpers (Express API migration).
 *
 * The session cookie is issued by the API domain (aureve-api.vercel.app),
 * so the Next.js server can never read it — every admin page therefore
 * authenticates in the browser: GET /api/auth/me with credentials.
 * The layout (_layoutClient.js) performs that check once and shares the
 * user through AdminAuthContext; pages call useAdminPage(perm) exactly
 * where they used to `await adminPage(perm)` on the server. Non-staff /
 * 401 redirects to /admin/login; a staff role without the permission
 * gets { denied: true } so the page renders <DeniedPanel> as before. */

export const AdminAuthContext = createContext(null);
export const ser = (d) => JSON.parse(JSON.stringify(d));

/** API fetch with credentials; throws Error with .status on non-2xx.
 *  Unwraps the backend envelope ({ data }) like components/admin/ui api(). */
export async function adminApi(path, opts = {}) {
  const res = await fetch(apiUrl(path), {
    method: opts.method || 'GET',
    credentials: 'include',
    headers: {
      ...guestHeaders(),
      ...(opts.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(opts.headers || {}),
    },
    body: opts.body == null ? undefined
      : (opts.body instanceof FormData ? opts.body : JSON.stringify(opts.body)),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  if (!res.ok) {
    const err = new Error(json?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return json?.data ?? json;
}

/** Every row of a paged admin list endpoint (backend caps limit at 100).
 *  Used where the old server page aggregated the whole collection. */
export async function fetchAllRows(path, maxPages = 50) {
  const rows = [];
  for (let page = 1; page <= maxPages; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const data = await adminApi(`${path}${sep}limit=100&page=${page}`);
    const batch = data?.rows || data?.users || data?.orders || data?.products || [];
    rows.push(...batch);
    if (!batch.length || page >= (data?.pages || 1)) break;
  }
  return rows;
}

/** Current staff user via /api/auth/me, or null (401 / non-staff / down).
 *  `_id` is normalised from the API's `id` for page code that used it. */
export async function fetchAdminUser() {
  try {
    const data = await adminApi('/api/auth/me');
    const u = data?.user || null;
    if (!u || !isStaff(u.role)) return null;
    return { ...u, _id: u._id || u.id, id: u.id || u._id, status: u.status || u.accountStatus || 'active' };
  } catch { return null; }
}

/** Page guard hook: { user, denied, loading }.
 *  Reads the layout's context when available (no extra request);
 *  otherwise fetches /api/auth/me itself. Redirects to login on 401. */
export function useAdminPage(perm) {
  const ctx = useContext(AdminAuthContext);
  const router = useRouter();
  const [fetched, setFetched] = useState(undefined); // undefined = not fetched yet
  const hasCtx = ctx !== null && ctx !== undefined;

  useEffect(() => {
    if (hasCtx) return undefined;
    let live = true;
    fetchAdminUser().then((u) => { if (live) setFetched(u); });
    return () => { live = false; };
  }, [hasCtx]);

  const user = hasCtx ? ctx.user : fetched;
  const loading = hasCtx ? !!ctx.loading : fetched === undefined;

  useEffect(() => {
    if (!loading && !user) router.replace('/admin/login');
  }, [loading, user, router]);

  return {
    user: user || null,
    denied: !!(user && perm && !hasPermission(user.role, perm)),
    loading: loading || !user,
  };
}

/** Load page data client-side once the guard passes.
 *  loader: () => Promise<data>. 401 -> /admin/login; other failures
 *  surface as { error } so the page can show the reason (never silent). */
export function useAdminData(loader, deps = [], enabled = true) {
  const router = useRouter();
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    loaderRef.current()
      .then((data) => { if (live) setState({ data, loading: false, error: null }); })
      .catch((e) => {
        if (!live) return;
        if (e?.status === 401) { router.replace('/admin/login'); return; }
        setState({ data: null, loading: false, error: e?.message || 'Something went wrong' });
      });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, router, ...deps]);

  return state;
}

export function AdminLoading({ label = 'Loading…' }) {
  return <div className="skeleton" style={{ height: 180 }} role="status" aria-label={label} />;
}

export function AdminError({ error }) {
  return (
    <div className="card" style={{ maxWidth: 640, margin: '48px auto', textAlign: 'center', padding: 40 }}>
      <p className="eyebrow">Could not load</p>
      <p className="muted">{error}</p>
      <button type="button" className="btn btn-gold" style={{ marginTop: 12 }}
        onClick={() => window.location.reload()}>Try again</button>
    </div>
  );
}

/** /admin/login: already-signed-in staff go straight to the console
 *  (the old server redirect, now checked in the browser). */
export function AdminLoginRedirect() {
  const router = useRouter();
  useEffect(() => {
    let live = true;
    fetchAdminUser().then((u) => { if (live && u) router.replace('/admin'); });
    return () => { live = false; };
  }, [router]);
  return null;
}
