'use client';
/* Client-side account data layer.
 *
 * The session cookie is issued by the Express API domain
 * (aureve-api.vercel.app), so the Next server can never read it — every
 * account page loads in the browser via api() (credentials: 'include')
 * instead of lib/db / lib/models / lib/auth getSessionUser.
 * A 401 from any loader redirects to /login?next=<current path>.
 *
 * Pure helpers below mirror components/account/accountLib.js (which is
 * now only used by the legacy app/api routes) so page UI is unchanged.
 */
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/components/checkout/ui.js';

export { api };

export const fmtDate = (d) => d
  ? new Date(d).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })
  : '—';
export const titleCase = (s) => String(s || '')
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/[_-]+/g, ' ')
  .replace(/\b\w/g, (c) => c.toUpperCase());

export const SUPPORT_CATEGORIES = [
  'Order & Delivery', 'Payment', 'Product & Warranty',
  'Returns & Exchange', 'Account', 'Other',
];
export const ACTIVE_ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'return_requested'];
export const COMPLETED_ORDER_STATUSES = ['delivered'];

export function paymentState(order) {
  const method = order?.paymentMethod === 'online' ? 'Online payment' : 'Cash on Delivery';
  switch (order?.paymentStatus) {
    case 'paid': return { method, label: 'Paid', tone: 'good', detail: 'Payment received.' };
    case 'cod_collected': return { method, label: 'Collected on delivery', tone: 'good', detail: 'Cash collected when your order was delivered.' };
    case 'cod_pending':
      return order?.status === 'cancelled'
        ? { method, label: 'No payment due', tone: 'muted', detail: 'This order was cancelled before delivery — nothing was charged.' }
        : { method, label: 'Pay on delivery', tone: 'due', detail: 'Nothing charged yet — please keep the amount ready for the courier.' };
    case 'pending': return { method, label: 'Payment pending', tone: 'due', detail: 'We are waiting for the payment provider to confirm.' };
    case 'failed': return { method, label: 'Payment failed', tone: 'bad', detail: 'The payment did not go through. Contact support to retry or switch to Cash on Delivery.' };
    case 'refunded': return { method, label: 'Refunded', tone: 'muted', detail: 'This payment has been refunded.' };
    default: return { method, label: titleCase(order?.paymentStatus || 'pending'), tone: 'muted', detail: '' };
  }
}

/** Load account data client-side; 401 → login redirect (preserving next). */
export function useAccountData(loader, deps = []) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    loader()
      .then((data) => { if (live) setState({ loading: false, data, error: '' }); })
      .catch((e) => {
        if (!live) return;
        if (e?.status === 401) {
          const next = pathname + (window.location.search || '');
          router.replace(`/login?next=${encodeURIComponent(next)}`);
          return;
        }
        setState({ loading: false, data: null, error: e?.message || 'Something went wrong. Please try again.', status: e?.status || 0 });
      });
    return () => { live = false; };
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [tick, pathname, ...deps]);
  return { ...state, retry: () => setTick((t) => t + 1) };
}

/** Shared loading / error block (existing account empty-state styling). */
export function AccountState({ loading, error, retry, label = 'Loading your account…' }) {
  if (loading) {
    return (
      <div className="empty acct-reveal" role="status" aria-live="polite">
        <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
        <p>{label}</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="empty acct-reveal" role="alert">
        <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
        <p>{error}</p>
        {retry ? <button type="button" className="btn btn-gold" onClick={retry}>Try Again</button> : null}
      </div>
    );
  }
  return null;
}

export const asList = (d, key) => (Array.isArray(d?.[key]) ? d[key] : Array.isArray(d) ? d : []);
/** Optional section fetch: failures (except 401) degrade to a fallback. */
export const optional = (p, fallback) => p.catch((e) => { if (e?.status === 401) throw e; return fallback; });

/* Overview composition from account + public API responses (mirrors the
   old accountLib recommended / recommendedCollections / accountActivity). */
export function recommendedFrom(products, orders, wishlistProducts, limit = 4) {
  const bought = new Set((orders || []).flatMap((o) => (o.items || []).map((i) => i.slug).filter(Boolean)));
  const wishIds = new Set((wishlistProducts || []).map((p) => String(p._id)));
  const pool = (products || [])
    .filter((p) => (!p.status || p.status === 'published') && (p.stock ?? 1) > 0)
    .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0)
      || (b.bestseller ? 1 : 0) - (a.bestseller ? 1 : 0)
      || (b.soldCount || 0) - (a.soldCount || 0)
      || new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .slice(0, 24);
  const fresh = pool.filter((p) => !bought.has(p.slug) && !wishIds.has(String(p._id)));
  return (fresh.length >= limit ? fresh : [...fresh, ...pool.filter((p) => !fresh.includes(p))]).slice(0, limit);
}

export function collectionsWithCounts(collections, products, limit = 3) {
  return (collections || [])
    .filter((c) => c.active !== false)
    .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || (a.sortOrder || 0) - (b.sortOrder || 0))
    .slice(0, limit)
    .map((c) => ({
      ...c,
      pieceCount: (products || []).filter((p) => p.collectionSlug === c.slug
        && (!p.status || p.status === 'published')).length,
    }));
}

export function buildActivity(user, { orders = [], notifs = [], reviews = [], tickets = [], configs = [] } = {}, limit = 7) {
  const events = [];
  for (const o of orders.slice(0, 10)) {
    events.push({
      at: o.createdAt, icon: 'fa-solid fa-box-open', href: `/account/orders/${o._id}`,
      title: `Order ${o.orderNumber} placed`,
      body: `${(o.items || []).reduce((s, i) => s + (i.qty || 0), 0)} item(s) · ${paymentState(o).method}`,
    });
    for (const h of (o.statusHistory || []).slice(1)) {
      events.push({
        at: h.at, icon: 'fa-solid fa-truck-fast', href: `/account/track-order?order=${o.orderNumber}`,
        title: `Order ${o.orderNumber} ${titleCase(h.status).toLowerCase()}`,
        body: h.note || `Your order is now ${titleCase(h.status).toLowerCase()}.`,
      });
    }
  }
  for (const n of notifs.slice(0, 10)) {
    events.push({ at: n.createdAt, icon: 'fa-regular fa-bell', href: n.href || '/account/notifications', title: n.title || 'Notification', body: n.body || '' });
  }
  for (const r of reviews.slice(0, 5)) {
    events.push({ at: r.createdAt, icon: 'fa-regular fa-star', href: '/account/reviews', title: `You reviewed a timepiece (${r.rating}/5)`, body: r.title || 'Review awaiting moderation.' });
  }
  for (const t of tickets.slice(0, 5)) {
    const replied = (t.messages || []).some((m) => m.author === 'support');
    events.push({ at: t.createdAt, icon: 'fa-regular fa-life-ring', href: '/account/support', title: 'Support request opened', body: t.subject || 'Support request' });
    if (replied) events.push({ at: t.updatedAt, icon: 'fa-solid fa-reply', href: '/account/support', title: 'The atelier replied to your request', body: t.subject || '' });
  }
  for (const c of configs.slice(0, 5)) {
    events.push({ at: c.createdAt, icon: 'fa-solid fa-screwdriver-wrench', href: '/account/watch-studio', title: 'Watch configuration saved', body: c.name || 'Custom AUREVÉ Watch' });
  }
  if (user?.emailVerifiedAt) {
    events.push({ at: user.emailVerifiedAt, icon: 'fa-solid fa-envelope-circle-check', href: '/account/security', title: 'Email verified', body: `${user.email} confirmed.` });
  }
  if (user?.createdAt) {
    events.push({ at: user.createdAt, icon: 'fa-solid fa-gem', href: '/account/profile', title: 'Welcome to AUREVÉ', body: 'Your account was created.' });
  }
  return events.filter((e) => e.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, limit);
}
