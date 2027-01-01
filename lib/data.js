/* Public catalogue data for SSR — Express API client.
 *
 * Same exported signatures the pages always used, but every function now
 * reads GET {API}/api/public/* from the standalone backend (backend/)
 * instead of querying MongoDB directly. API base: API_URL, else
 * NEXT_PUBLIC_API_URL, else https://aureve-api.vercel.app.
 *
 * Resilience contract: if the API is down/unreachable or returns an
 * unexpected shape, functions return empty/default values ([] / {} /
 * null) so pages and `next build` never crash — the storefront renders
 * its empty states and recovers on the next request (no-store).
 * Responses are unwrapped tolerantly (bare array, { data }, or a named
 * key like { products }) so minor envelope differences don't break SSR.
 */
import { cache } from 'react';
import { apiUrl, serverApiBase } from './api.js';

export const serialize = (d) => JSON.parse(JSON.stringify(d));

/* One network call per distinct path per request (React cache), even
   though e.g. the homepage asks getProducts() seven times. */
const fetchPublic = cache(async (path) => {
  try {
    const res = await fetch(apiUrl(path, serverApiBase()), {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch { return null; }
});

function asArray(payload, keys = []) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  for (const k of [...keys, 'data', 'items', 'rows', 'results']) {
    if (Array.isArray(payload[k])) return payload[k];
    if (payload[k] && typeof payload[k] === 'object') {
      const inner = asArray(payload[k], keys);
      if (inner.length) return inner;
    }
  }
  return [];
}
function asObject(payload, keys = []) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  for (const k of keys) {
    if (payload[k] && typeof payload[k] === 'object' && !Array.isArray(payload[k])) return payload[k];
  }
  if (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) return payload.data;
  return payload;
}

/* --- Mongo-style filter/sort emulation for getProducts -----------------
   Pages pass filters like { collectionSlug: slug, slug: { $ne: slug } },
   { slug: { $in: [...] } }, { $or: [{ featured: true }, …] } — the old
   Mongoose query. The public endpoint returns the published catalogue;
   the same semantics are applied here so page code is unchanged. */
function matchValue(actual, expected) {
  if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
    return Object.entries(expected).every(([op, v]) => {
      switch (op) {
        case '$ne': return !matchValue(actual, v);
        case '$in': return Array.isArray(v) && v.some((x) => matchValue(actual, x));
        case '$nin': return Array.isArray(v) && !v.some((x) => matchValue(actual, x));
        case '$gt': return actual > v;
        case '$gte': return actual >= v;
        case '$lt': return actual < v;
        case '$lte': return actual <= v;
        case '$exists': return v ? actual !== undefined : actual === undefined;
        default: return false;
      }
    });
  }
  if (Array.isArray(actual)) return actual.includes(expected);
  return actual === expected;
}
function matches(row, filter = {}) {
  return Object.entries(filter).every(([key, expected]) => {
    if (key === '$or') return expected.some((f) => matches(row, f));
    if (key === '$and') return expected.every((f) => matches(row, f));
    if (key === '$nor') return !expected.some((f) => matches(row, f));
    return matchValue(row?.[key], expected);
  });
}
function compareValues(a, b) {
  if (a === b) return 0;
  if (a === undefined || a === null) return 1;
  if (b === undefined || b === null) return -1;
  if (typeof a === 'boolean' || typeof b === 'boolean') return (a ? 1 : 0) - (b ? 1 : 0);
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const da = Date.parse(a); const db = Date.parse(b);
  if (!Number.isNaN(da) && !Number.isNaN(db) && /[-T:]/.test(String(a))) return da - db;
  return String(a).localeCompare(String(b));
}
function sortRows(rows, sort = {}) {
  const keys = Object.entries(sort || {});
  if (!keys.length) return rows;
  return [...rows].sort((ra, rb) => {
    for (const [key, dir] of keys) {
      const c = compareValues(ra?.[key], rb?.[key]);
      if (c) return dir < 0 ? -c : c;
    }
    return 0;
  });
}
const bySortOrder = (rows) => sortRows(rows, { sortOrder: 1, createdAt: 1 });
const clampLimit = (limit, fallback) => {
  const n = Number(limit);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 500) : fallback;
};

/* --- Public data functions (signatures unchanged) ---------------------- */

export async function getSettings() {
  const payload = await fetchPublic('/api/public/settings');
  if (Array.isArray(payload) || Array.isArray(payload?.data) || Array.isArray(payload?.settings)) {
    // Tolerate a [{ key, value }] rows envelope.
    const rows = asArray(payload, ['settings']);
    const out = {};
    for (const r of rows) if (r?.key) out[r.key] = r.value;
    return out;
  }
  return asObject(payload, ['settings']) || {};
}

// Default limit covers the full 81-reference catalogue.
export async function getProducts(filter = {}, sort = { featured: -1, createdAt: -1 }, limit = 120) {
  const payload = await fetchPublic('/api/public/products?limit=500');
  let rows = asArray(payload, ['products']);
  // Old query was { status: 'published', ...filter }.
  if (!('status' in (filter || {}))) rows = rows.filter((p) => !p.status || p.status === 'published');
  rows = rows.filter((p) => matches(p, filter || {}));
  return serialize(sortRows(rows, sort).slice(0, clampLimit(limit, 120)));
}
export async function getProductBySlug(slug) {
  const payload = await fetchPublic(`/api/public/products/${encodeURIComponent(slug)}`);
  const product = asObject(payload, ['product']);
  if (product?.slug) return serialize(product);
  // Detail envelope mismatch / endpoint missing: fall back to the list.
  const rows = await getProducts({ slug }, {}, 1);
  return rows[0] || null;
}
export async function getCategories() {
  const rows = asArray(await fetchPublic('/api/public/categories'), ['categories']);
  return serialize(bySortOrder(rows.filter((c) => c.active !== false)));
}
export async function getCollections() {
  const rows = asArray(await fetchPublic('/api/public/collections'), ['collections']);
  return serialize(bySortOrder(rows.filter((c) => c.active !== false)));
}
/** Visible hero slides for components/Hero.js (Admin → Hero Slides).
 *  Returns [] when none are saved — Hero then renders the identical
 *  house defaults from lib/heroSlides.js. */
export async function getHeroSlides() {
  const rows = asArray(await fetchPublic('/api/public/hero-slides'), ['slides', 'heroSlides', 'banners']);
  return serialize(bySortOrder(rows
    .filter((b) => b.active !== false && (!b.placement || b.placement === 'hero')))
    .slice(0, 3));
}
export async function getJournal(limit = 12) {
  const n = clampLimit(limit, 12);
  const rows = asArray(await fetchPublic(`/api/public/journal?limit=${Math.min(n, 100)}`), ['posts', 'journal', 'articles']);
  return serialize(sortRows(rows.filter((p) => !p.status || p.status === 'published'), { publishedAt: -1 }).slice(0, n));
}
export async function getApprovedReviews(limit = 6) {
  const n = clampLimit(limit, 6);
  const rows = asArray(await fetchPublic(`/api/public/reviews/approved?limit=${Math.min(n, 100)}`), ['reviews']);
  return serialize(sortRows(rows.filter((r) => !r.status || r.status === 'approved'), { createdAt: -1 }).slice(0, n));
}
/** Featured testimonials for the homepage (Admin → Testimonials).
 *  Only genuine reviews that are BOTH approved and featured — hidden /
 *  rejected / pending reviews can never appear. Homepage code should
 *  fall back to getApprovedReviews() when this returns []. */
export async function getFeaturedTestimonials(limit = 6) {
  const n = clampLimit(limit, 6);
  const rows = asArray(await fetchPublic(`/api/public/testimonials/featured?limit=${Math.min(n, 100)}`), ['testimonials', 'reviews']);
  return serialize(sortRows(
    rows.filter((r) => (!r.status || r.status === 'approved') && r.featured !== false),
    { featuredAt: -1, createdAt: -1 },
  ).slice(0, n));
}
export async function getCustomizerOptions() {
  const rows = asArray(await fetchPublic('/api/public/customizer-options'), ['options', 'customizerOptions']);
  return serialize(bySortOrder(rows.filter((o) => o.active !== false)));
}
export async function ratingMap(slugs) {
  const wanted = [...new Set((slugs || []).filter(Boolean))];
  if (!wanted.length) return {};
  // Long slug lists (shop grid) would blow URL limits — ask for all ratings.
  const path = wanted.length <= 50
    ? `/api/public/ratings?slugs=${encodeURIComponent(wanted.join(','))}`
    : '/api/public/ratings';
  const payload = await fetchPublic(path);
  const out = {};
  const put = (slug, v) => {
    if (!slug || !v || typeof v !== 'object') return;
    const avg = Number(v.avg ?? v.rating ?? v.average);
    const count = Number(v.count ?? v.reviews ?? v.reviewCount);
    if (Number.isFinite(avg) && Number.isFinite(count) && count > 0) {
      out[slug] = { avg: Math.round(avg * 10) / 10, count };
    }
  };
  if (Array.isArray(payload) || Array.isArray(payload?.data) || Array.isArray(payload?.ratings)) {
    for (const r of asArray(payload, ['ratings'])) put(r.slug || r.productSlug || r._id, r);
  } else {
    const map = asObject(payload, ['ratings']) || {};
    for (const [slug, v] of Object.entries(map)) put(slug, v);
  }
  // Old aggregate only ever returned the requested slugs.
  for (const slug of Object.keys(out)) if (!wanted.includes(slug)) delete out[slug];
  return out;
}

/* --- Storefront extras (stream E) --------------------------------------
   Endpoints the backend does not expose yet are fetched tolerantly:
   fetchPublic returns null on 404/down, so these degrade to the same
   empty states the pages already render and light up automatically
   once the backend adds them. Missing today:
     GET /api/public/banners?placement=promo   (homepage promo band)
     GET /api/public/pages/:slug               (CMS static-page override)
     GET /api/public/questions?slug=           (answered product Q&A)
     GET /api/public/products/:slug/frequently-bought (co-purchase FBT)
     GET /api/public/journal/:slug             (single post; list fallback)
   Product reviews use the existing public GET /api/reviews?slug=. */
export async function getPromoBanners(limit = 3) {
  const rows = asArray(await fetchPublic('/api/public/banners?placement=promo'), ['banners', 'promoBanners']);
  return serialize(bySortOrder(rows
    .filter((b) => b.active !== false && (!b.placement || b.placement === 'promo')))
    .slice(0, clampLimit(limit, 3)));
}
export async function getStaticPage(slug) {
  const payload = await fetchPublic(`/api/public/pages/${encodeURIComponent(slug)}`);
  const page = asObject(payload, ['page']);
  return page?.slug ? serialize(page) : null;
}
export async function getProductReviews(slug, limit = 100) {
  const n = clampLimit(limit, 100);
  const rows = asArray(
    await fetchPublic(`/api/reviews?slug=${encodeURIComponent(slug)}&limit=${Math.min(n, 100)}`),
    ['reviews'],
  );
  return serialize(sortRows(rows.filter((r) => !r.status || r.status === 'approved'), { createdAt: -1 }).slice(0, n));
}
export async function getProductQuestions(slug) {
  const rows = asArray(
    await fetchPublic(`/api/public/questions?slug=${encodeURIComponent(slug)}`),
    ['questions'],
  );
  return serialize(sortRows(rows.filter((q) => !q.status || q.status === 'answered'), { createdAt: -1 }));
}
export async function getFrequentlyBought(slug, limit = 4) {
  const payload = await fetchPublic(`/api/public/products/${encodeURIComponent(slug)}/frequently-bought`);
  const rows = asArray(payload, ['products', 'frequentlyBought']);
  if (rows.length && rows[0]?.slug) return serialize(rows.slice(0, clampLimit(limit, 4)));
  // Tolerate a bare slug list ([{ slug }] / ['slug', …]) from the backend.
  const slugs = rows.map((r) => (typeof r === 'string' ? r : r?.slug || r?._id)).filter(Boolean);
  if (!slugs.length) return [];
  const products = await getProducts({ slug: { $in: slugs } }, {}, clampLimit(limit, 4));
  return products.sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug));
}
export async function getJournalPost(slug) {
  const payload = await fetchPublic(`/api/public/journal/${encodeURIComponent(slug)}`);
  const post = asObject(payload, ['post', 'article']);
  if (post?.slug) return serialize(post);
  // No single-post endpoint yet: find it in the published list (newest 100).
  const posts = await getJournal(100);
  return posts.find((p) => p.slug === slug) || null;
}
