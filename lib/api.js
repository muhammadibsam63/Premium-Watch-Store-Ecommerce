/* Central API base for the AUREVÉ frontend.
 *
 * The storefront (Next.js) talks to the standalone Express backend in
 * backend/ — a different origin in production — so every client request
 * must be absolute, send credentials (the session cookie is issued by the
 * API domain; cross-domain cookie attributes are handled backend-side),
 * and carry the stable guest id used for guest cart/wishlist/configs.
 *
 * NEXT_PUBLIC_API_URL is inlined at build time for the browser. Server
 * components may override it at runtime with API_URL (e.g. an internal
 * address) via serverApiBase() — see lib/data.js and lib/serverApi.js.
 */
export const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || 'https://aureve-api.vercel.app'
).replace(/\/+$/, '');

export function serverApiBase() {
  return (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'https://aureve-api.vercel.app'
  ).replace(/\/+$/, '');
}

/** Absolute API URL for a path like '/api/cart' (absolute URLs pass through). */
export function apiUrl(path, base = API_BASE) {
  const p = String(path || '');
  if (/^https?:\/\//i.test(p)) return p;
  return `${base}${p.startsWith('/') ? p : `/${p}`}`;
}

/** Stable guest identity, shared by every api() helper (one localStorage key). */
export function guestId() {
  try {
    let id = localStorage.getItem('aureve_guest');
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : 'g-' + Date.now() + '-' + Math.random().toString(36).slice(2));
      localStorage.setItem('aureve_guest', id);
    }
    return id;
  } catch { return ''; }
}

export function guestHeaders() {
  const gid = guestId();
  return gid ? { 'x-guest-id': gid } : {};
}

/** Download a file from the API (CSV/JSON exports) with credentials.
 *  A plain cross-origin <a href download> cannot send the guest header and
 *  the download attribute is ignored cross-origin, so exports are fetched
 *  as a blob and saved via an object URL. The server-provided filename
 *  (Content-Disposition) wins over the fallback. */
export async function downloadFromApi(path, fallbackFilename = 'aureve-export') {
  const res = await fetch(apiUrl(path), {
    credentials: 'include',
    headers: { ...guestHeaders() },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Download failed (${res.status})`);
  }
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  const filename = match ? decodeURIComponent(match[1]) : fallbackFilename;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
