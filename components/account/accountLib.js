// Server-only helpers for the customer dashboard (§12).
// Imported by app/account pages and app/api/account routes — never by client
// components (it pulls in Mongoose models). Every query here is scoped to the
// signed-in user's id; ownership is enforced server-side, never by the UI.
import mongoose from 'mongoose';
import { connectDB } from '@/lib/db.js';
import {
  Order, PaymentTx, Product, AnalyticsEvent, WatchConfig, CustomizerOption,
  StoreSettings, ContactMessage, Collection, Notification, Review,
} from '@/lib/models.js';
import { serialize } from '@/lib/data.js';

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

/* Honest payment state for an order — COD is never shown as "paid" until the
   cash is actually collected (paymentStatus flips to cod_collected on delivery). */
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

export async function ownOrders(userId) {
  await connectDB();
  return serialize(await Order.find({ userId }).sort({ createdAt: -1 }).lean());
}

/* Find one of the user's own orders by id or order number. Returns null for
   anyone else's order — callers answer 404 so existence is never leaked. */
export async function ownOrder(userId, idOrNumber) {
  await connectDB();
  const key = String(idOrNumber || '').trim();
  if (!key) return null;
  const query = mongoose.isValidObjectId(key)
    ? { _id: key, userId }
    : { orderNumber: key.toUpperCase(), userId };
  const found = await Order.findOne(query).lean();
  return found ? serialize(found) : null;
}

/* Payment history: one entry per own order (honest COD states) plus any real
   gateway transactions recorded against those orders. */
export async function paymentHistory(userId) {
  const orders = await ownOrders(userId);
  const orderIds = orders.map((o) => o._id);
  const txs = orderIds.length
    ? serialize(await PaymentTx.find({ orderId: { $in: orderIds } }).sort({ createdAt: -1 }).lean())
    : [];
  const entries = orders.map((o) => ({
    orderId: o._id, orderNumber: o.orderNumber, date: o.createdAt,
    method: o.paymentMethod, amount: o.total || 0, status: o.paymentStatus,
    orderStatus: o.status, ...paymentState(o),
  }));
  const paid = entries.filter((e) => ['paid', 'cod_collected'].includes(e.status))
    .reduce((s, e) => s + e.amount, 0);
  const due = entries.filter((e) => e.tone === 'due').reduce((s, e) => s + e.amount, 0);
  const refunded = entries.filter((e) => e.status === 'refunded').reduce((s, e) => s + e.amount, 0);
  return { entries, transactions: txs, summary: { paid, due, refunded, count: entries.length } };
}

/* Recently viewed — DB is the source of truth for signed-in customers.
   ProductDetail already records `product_view` analytics events with userId;
   guest localStorage slugs are synced in via POST /api/account/recently-viewed. */
export async function recentlyViewed(userId, limit = 24) {
  await connectDB();
  const events = await AnalyticsEvent.find({ userId, type: 'product_view', productSlug: { $nin: [null, ''] } })
    .sort({ createdAt: -1 }).limit(300).lean();
  const seen = new Map();
  for (const e of events) {
    const viewedAt = e.meta?.viewedAt ? new Date(e.meta.viewedAt) : e.createdAt;
    const prev = seen.get(e.productSlug);
    if (!prev || viewedAt > prev) seen.set(e.productSlug, viewedAt);
  }
  const slugs = [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([s]) => s);
  if (!slugs.length) return [];
  const products = serialize(await Product.find({ slug: { $in: slugs }, status: 'published' }).lean());
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  return slugs.map((s) => bySlug.get(s)).filter(Boolean)
    .map((p) => ({ ...p, viewedAt: seen.get(p.slug)?.toISOString?.() || null }));
}

/* Watch Studio: saved configurations with human labels + live-recomputed price
   (stored totalPrice can drift if atelier option prices change). */
const GROUP_LABELS = {
  model: 'Model', caseSize: 'Case size', caseMaterial: 'Case material', dial: 'Dial',
  dialColor: 'Dial colour', strapMaterial: 'Strap material', strapColor: 'Strap colour', movement: 'Movement',
  caseFinish: 'Case finish', indexStyle: 'Index style', glass: 'Glass', crown: 'Crown',
  hands: 'Hands', bezel: 'Bezel', engraving: 'Engraving', waterResistance: 'Water resistance',
};
export async function watchConfigs(userId) {
  await connectDB();
  const [configs, options, settings] = await Promise.all([
    WatchConfig.find({ userId }).sort({ createdAt: -1 }).lean(),
    CustomizerOption.find({ active: true }).lean(),
    StoreSettings.findOne({ key: 'customizer' }).lean(),
  ]);
  const basePrice = settings?.value?.basePrice || 240000;
  return serialize(configs).map((c) => {
    let price = basePrice;
    const parts = Object.entries(c.selections || {}).map(([group, value]) => {
      const opt = options.find((o) => o.group === group && o.value === value);
      if (opt) price += opt.priceDelta || 0;
      return { group, groupLabel: GROUP_LABELS[group] || titleCase(group), value, label: opt?.label || titleCase(value), priceDelta: opt?.priceDelta || 0 };
    });
    return { ...c, parts, price, savedPrice: c.totalPrice || null };
  });
}

/* Support tickets owned by the user. Legacy contact-form messages sent from the
   account email are shown too (only when that email is verified), and are
   claimed (userId stamped) on first follow-up. */
export function ticketFilter(user) {
  const or = [{ userId: user._id }];
  if (user?.emailVerified && user?.email) or.push({ email: String(user.email).toLowerCase(), userId: { $exists: false } }, { email: String(user.email).toLowerCase(), userId: null });
  return { $or: or };
}
export function ticketView(t) {
  const thread = [...(t.thread || [])];
  // The opening message is thread[0] for dashboard tickets; legacy contact
  // messages only have `message`. Admin replies land in `reply`.
  const messages = [];
  if (!thread.length && t.message) messages.push({ author: 'customer', body: t.message, at: t.createdAt });
  for (const m of thread) messages.push({ author: m.author || 'customer', body: m.body, at: m.at });
  if (t.reply && !messages.some((m) => m.author === 'support' && m.body === t.reply)) {
    messages.push({ author: 'support', body: t.reply, at: t.updatedAt || t.createdAt });
  }
  messages.sort((a, b) => new Date(a.at || 0) - new Date(b.at || 0));
  return {
    id: String(t._id), subject: t.subject || 'Support request', category: t.category || 'General',
    orderNumber: t.orderNumber || '', status: t.status || 'new', createdAt: t.createdAt,
    updatedAt: t.updatedAt, messages,
  };
}
export async function ownTickets(user) {
  await connectDB();
  const rows = await ContactMessage.find(ticketFilter(user)).sort({ updatedAt: -1 }).limit(50).lean();
  return serialize(rows).map(ticketView);
}
export async function ownTicket(user, id) {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const found = await ContactMessage.findOne({ _id: id, ...ticketFilter(user) }).lean();
  return found ? serialize(found) : null;
}

/* Account preferences with safe defaults; marketing toggle mirrors
   user.marketingConsent (which gates campaign sends). */
export function prefsOf(user) {
  const p = user?.preferences || {};
  const n = p.notifications || {};
  return {
    notifications: {
      orderUpdates: n.orderUpdates !== false,
      shippingUpdates: n.shippingUpdates !== false,
      paymentAlerts: n.paymentAlerts !== false,
      accountAlerts: n.accountAlerts !== false,
      marketingEmails: typeof n.marketingEmails === 'boolean' ? n.marketingEmails : !!user?.marketingConsent,
    },
    language: p.language || 'en',
    currency: p.currency || 'PKR',
    marketingConsent: !!user?.marketingConsent,
  };
}

/* Recommended collections: real active collections with live piece counts. */
export async function recommendedCollections(limit = 3) {
  await connectDB();
  const collections = serialize(await Collection.find({ active: true })
    .sort({ featured: -1, sortOrder: 1 }).limit(limit).lean());
  const counts = await Promise.all(collections.map((c) =>
    Product.countDocuments({ status: 'published', collectionSlug: c.slug })));
  return collections.map((c, i) => ({ ...c, pieceCount: counts[i] }));
}

/* Account activity: a real merged timeline of the customer's own events —
   orders placed/status changes, notifications, reviews, support requests,
   saved configurations and account milestones. Nothing invented. */
export async function accountActivity(user, limit = 8) {
  await connectDB();
  const [orders, notifs, reviews, tickets, configs] = await Promise.all([
    Order.find({ userId: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
    Notification.find({ userId: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
    Review.find({ userId: user._id }).sort({ createdAt: -1 }).limit(5).lean(),
    ContactMessage.find(ticketFilter(user)).sort({ createdAt: -1 }).limit(5).lean(),
    WatchConfig.find({ userId: user._id }).sort({ createdAt: -1 }).limit(5).lean(),
  ]);
  const events = [];
  for (const o of orders) {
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
  for (const n of notifs) {
    events.push({ at: n.createdAt, icon: 'fa-regular fa-bell', href: n.href || '/account/notifications', title: n.title || 'Notification', body: n.body || '' });
  }
  for (const r of reviews) {
    events.push({ at: r.createdAt, icon: 'fa-regular fa-star', href: '/account/reviews', title: `You reviewed a timepiece (${r.rating}/5)`, body: r.title || 'Review awaiting moderation.' });
  }
  for (const t of tickets) {
    events.push({ at: t.createdAt, icon: 'fa-regular fa-life-ring', href: '/account/support', title: 'Support request opened', body: t.subject || 'Support request' });
    if (t.reply) events.push({ at: t.updatedAt, icon: 'fa-solid fa-reply', href: '/account/support', title: 'The atelier replied to your request', body: t.subject || '' });
  }
  for (const c of configs) {
    events.push({ at: c.createdAt, icon: 'fa-solid fa-screwdriver-wrench', href: '/account/watch-studio', title: 'Watch configuration saved', body: c.name || 'Custom AUREVÉ Watch' });
  }
  if (user?.emailVerifiedAt) {
    events.push({ at: user.emailVerifiedAt, icon: 'fa-solid fa-envelope-circle-check', href: '/account/security', title: 'Email verified', body: `${user.email} confirmed.` });
  }
  if (user?.createdAt) {
    events.push({ at: user.createdAt, icon: 'fa-solid fa-gem', href: '/account/profile', title: 'Welcome to AUREVÉ', body: 'Your account was created.' });
  }
  return serialize(events.filter((e) => e.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, limit));
}

/* Recommended watches: real published pieces, featured/bestseller first,
   excluding anything already purchased or wishlisted when possible. */
export async function recommended(userId, limit = 4) {
  await connectDB();
  const [orders, wish] = await Promise.all([
    Order.find({ userId }).select('items.slug').lean(),
    import('@/lib/models.js').then((m) => m.Wishlist.findOne({ userId }).select('productIds').lean()),
  ]);
  const bought = new Set(orders.flatMap((o) => (o.items || []).map((i) => i.slug).filter(Boolean)));
  const wishIds = new Set((wish?.productIds || []).map(String));
  const pool = serialize(await Product.find({ status: 'published', stock: { $gt: 0 } })
    .sort({ featured: -1, bestseller: -1, soldCount: -1, createdAt: -1 }).limit(24).lean());
  const fresh = pool.filter((p) => !bought.has(p.slug) && !wishIds.has(String(p._id)));
  return (fresh.length >= limit ? fresh : [...fresh, ...pool.filter((p) => !fresh.includes(p))]).slice(0, limit);
}
