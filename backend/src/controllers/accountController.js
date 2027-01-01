// Account endpoints — Express parity port of app/api/account/**/route.js
// (+ components/account/accountLib.js helpers, inlined here because that
// file is Next-side). Mount: app.use('/api/account', accountRoutes).
//
// Parity notes / deliberate security deviations from the Next routes:
//  - internalNotes is stripped from order LISTS too (Next only strips it
//    on the single-order/track/export responses; staff notes must never
//    reach the customer).
//  - PaymentTx.raw (raw gateway payload), Notification.sentByEmail /
//    broadcastId and Review.moderatedBy are stripped (Next returns them).
//  - Invalid ids on notification mark-read are a no-op {ok:true}
//    (Next throws a CastError -> 500).
//  - GET /profile is an additive extra (Next has PATCH only); it returns
//    the same {user} shape PATCH returns.
// Everything else mirrors Next shapes/status codes/messages exactly.
// Ownership is always scoped to req.user (session), never a client id.
import crypto from 'crypto';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import {
  User, Address, Order, PaymentTx, Product, AnalyticsEvent, WatchConfig,
  CustomizerOption, StoreSettings, ContactMessage, Notification, Review,
  Wishlist, Refund,
} from '../models/index.js';
import { asyncHandler } from '../middleware/error.js';
import {
  COOKIE, verifyPassword, hashPassword, issueSession, clearSession,
  publicUser, logActivity,
} from '../middleware/auth.js';
import { getOrCreateCart, customPrice } from '../services/commerce.js';
import { createRefund, publicRefund } from '../services/refunds.js';
import { recordCustomerActivity } from '../services/customerActivity.js';
import { validateEmailAddress } from '../utils/emailValidation.js';
import { sendEmail, emailShell, esc } from '../services/mailer.js';
import { CODE_TTL_MS, RESEND_COOLDOWN_MS, MAX_CODE_ATTEMPTS } from '../services/verification.js';

export const serialize = (d) => JSON.parse(JSON.stringify(d));
const bodyOf = (req) => (req.body && typeof req.body === 'object' ? req.body : {});

// In-process per-user rate limit, same semantics as lib/auth rateLimit().
const buckets = new Map();
export function rateLimit(key, limit = 10, windowMs = 60000) {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) return false;
  arr.push(now); buckets.set(key, arr);
  return true;
}

/* ── accountLib helpers (ported) ─────────────────────────────────────── */
export const SUPPORT_CATEGORIES = [
  'Order & Delivery', 'Payment', 'Product & Warranty',
  'Returns & Exchange', 'Account', 'Other',
];
export const ACTIVE_ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'return_requested'];
const titleCase = (s) => String(s || '')
  .replace(/([a-z])([A-Z])/g, '$1 $2')
  .replace(/[_-]+/g, ' ')
  .replace(/\b\w/g, (c) => c.toUpperCase());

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

const stripOrder = (o) => { const { internalNotes, ...safe } = o; return safe; };

export async function ownOrders(userId) {
  await connectDB();
  const rows = serialize(await Order.find({ userId }).sort({ createdAt: -1 }).lean());
  return rows.map(stripOrder);
}

export async function ownOrder(userId, idOrNumber) {
  await connectDB();
  const key = String(idOrNumber || '').trim();
  if (!key) return null;
  const query = mongoose.isValidObjectId(key)
    ? { _id: key, userId }
    : { orderNumber: key.toUpperCase(), userId };
  const found = await Order.findOne(query).lean();
  return found ? stripOrder(serialize(found)) : null;
}

export async function paymentHistory(userId) {
  const orders = await ownOrders(userId);
  const orderIds = orders.map((o) => o._id);
  const txs = orderIds.length
    ? serialize(await PaymentTx.find({ orderId: { $in: orderIds } }).sort({ createdAt: -1 }).lean())
      .map(({ raw, ...t }) => t)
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

export function ticketFilter(user) {
  const or = [{ userId: user._id }];
  if (user?.emailVerified && user?.email) {
    or.push(
      { email: String(user.email).toLowerCase(), userId: { $exists: false } },
      { email: String(user.email).toLowerCase(), userId: null },
    );
  }
  return { $or: or };
}
export function ticketView(t) {
  const thread = [...(t.thread || [])];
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

const stripNotification = ({ sentByEmail, broadcastId, ...n }) => n;
const stripReview = ({ moderatedBy, ...r }) => r;

/* ── Addresses ───────────────────────────────────────────────────────── */
const ADDR_TYPES = ['shipping', 'billing'];
const PROVINCES = ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan',
  'Islamabad Capital Territory', 'Gilgit-Baltistan', 'Azad Jammu & Kashmir'];
const clean = (v, max = 120) => String(v ?? '').trim().slice(0, max);
const addrTypeOf = (a) => (ADDR_TYPES.includes(a?.type) ? a.type : 'shipping');

function validateAddress(body, { partial = false } = {}) {
  const out = {};
  const need = (key, label, max = 120) => {
    if (typeof body[key] !== 'string') {
      if (!partial) return `${label} is required.`;
      return null;
    }
    const v = clean(body[key], max);
    if (!v) return `${label} is required.`;
    out[key] = v;
    return null;
  };
  for (const [key, label, max] of [
    ['fullName', 'Full name', 80], ['line1', 'Street address', 200],
    ['city', 'City', 60], ['province', 'Province', 60],
  ]) {
    const err = need(key, label, max);
    if (err) return { error: err, field: key };
  }
  if (out.province && !PROVINCES.includes(out.province)) {
    return { error: 'Select a valid province.', field: 'province' };
  }
  if (typeof body.label === 'string') out.label = clean(body.label, 40) || 'Home';
  if (typeof body.line2 === 'string') out.line2 = clean(body.line2, 200);
  if (typeof body.postalCode === 'string') {
    const pc = clean(body.postalCode, 12);
    if (pc && !/^[A-Za-z0-9 -]{3,12}$/.test(pc)) return { error: 'Enter a valid postal code.', field: 'postalCode' };
    out.postalCode = pc;
  }
  if (typeof body.phone === 'string') {
    const phone = clean(body.phone, 30);
    if (phone && !/^\+?[\d\s()-]{7,20}$/.test(phone)) return { error: 'Enter a valid phone number.', field: 'phone' };
    out.phone = phone;
  } else if (!partial) out.phone = '';
  if (typeof body.country === 'string') out.country = clean(body.country, 60) || 'Pakistan';
  if (typeof body.isDefault === 'boolean') out.isDefault = body.isDefault;
  if (typeof body.type === 'string') {
    if (!ADDR_TYPES.includes(body.type)) return { error: 'Address type must be shipping or billing.', field: 'type' };
    out.type = body.type;
  } else if (!partial) out.type = 'shipping';
  if (typeof body.area === 'string') out.area = clean(body.area, 80);
  else if (!partial) out.area = '';
  return { out };
}

async function clearDefaults(userId, type, exceptId) {
  const mine = await Address.find({ userId }).lean();
  const targets = mine
    .filter((a) => a.isDefault && addrTypeOf(a) === type && String(a._id) !== String(exceptId || ''))
    .map((a) => a._id);
  if (targets.length) await Address.updateMany({ _id: { $in: targets }, userId }, { $set: { isDefault: false } });
}
const addressView = (a) => serialize({ ...a, type: addrTypeOf(a), area: a.area || '' });

export const listAddresses = asyncHandler(async (req, res) => {
  await connectDB();
  const addresses = await Address.find({ userId: req.user._id }).sort({ isDefault: -1, createdAt: -1 }).lean();
  res.json({ addresses: addresses.map(addressView) });
});

export const createAddress = asyncHandler(async (req, res) => {
  const { out, error, field } = validateAddress(bodyOf(req));
  if (error) return res.status(400).json({ error, field });
  await connectDB();
  const count = await Address.countDocuments({ userId: req.user._id });
  if (count >= 20) return res.status(400).json({ error: 'You can save up to 20 addresses. Delete one to add another.' });
  const isDefault = out.isDefault === true || count === 0;
  const a = await Address.create({ ...out, isDefault, userId: req.user._id });
  if (isDefault) await clearDefaults(req.user._id, out.type, a._id);
  const saved = await Address.findById(a._id).lean();
  return res.status(201).json({ address: addressView(saved) });
});

export const updateAddress = asyncHandler(async (req, res) => {
  const body = bodyOf(req);
  const { id } = body;
  if (!mongoose.isValidObjectId(id)) return res.status(404).json({ error: 'Address not found.' });
  const { out, error, field } = validateAddress(body, { partial: true });
  if (error) return res.status(400).json({ error, field });
  await connectDB();
  const existing = await Address.findOne({ _id: id, userId: req.user._id }).lean();
  if (!existing) return res.status(404).json({ error: 'Address not found.' });
  const type = out.type || addrTypeOf(existing);
  if (Object.keys(out).length) {
    await Address.updateOne({ _id: id, userId: req.user._id }, { $set: out });
  }
  if (out.isDefault === true) await clearDefaults(req.user._id, type, id);
  const saved = await Address.findOne({ _id: id, userId: req.user._id }).lean();
  return res.json({ address: addressView(saved) });
});

export const deleteAddress = asyncHandler(async (req, res) => {
  const id = bodyOf(req).id || req.query.id;
  if (!mongoose.isValidObjectId(id)) return res.status(404).json({ error: 'Address not found.' });
  await connectDB();
  const existing = await Address.findOne({ _id: id, userId: req.user._id }).lean();
  if (!existing) return res.status(404).json({ error: 'Address not found.' });
  await Address.deleteOne({ _id: id, userId: req.user._id });
  if (existing.isDefault) {
    const rest = await Address.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
    const next = rest.find((a) => addrTypeOf(a) === addrTypeOf(existing));
    if (next) await Address.updateOne({ _id: next._id, userId: req.user._id }, { $set: { isDefault: true } });
  }
  return res.json({ ok: true });
});

/* ── Orders / payments / track ───────────────────────────────────────── */
export const listOrders = asyncHandler(async (req, res) => {
  const orders = await ownOrders(req.user._id);
  res.json({ orders: orders.map((o) => ({ ...o, payment: paymentState(o) })) });
});

export const getOrder = asyncHandler(async (req, res) => {
  const order = await ownOrder(req.user._id, req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  return res.json({ order: { ...order, payment: paymentState(order) } });
});

export const listPayments = asyncHandler(async (req, res) => {
  res.json(await paymentHistory(req.user._id));
});

export const track = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!rateLimit(`acct-track:${user._id}`, 30, 60000)) {
    return res.status(429).json({ error: 'Too many attempts. Please wait a minute.' });
  }
  const orderNumber = req.query.orderNumber;
  if (orderNumber) {
    const order = await ownOrder(user._id, orderNumber);
    if (!order) {
      return res.status(404).json({
        error: 'No order with that number on your account. If you checked out as a guest, use the public Track Order page with your checkout email.',
      });
    }
    return res.json({ order: { ...order, payment: paymentState(order) } });
  }
  const orders = await ownOrders(user._id);
  const active = orders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status));
  return res.json({ orders: active.map((o) => ({ ...o, payment: paymentState(o) })) });
});

/* ── Notifications ───────────────────────────────────────────────────── */
export const listNotifications = asyncHandler(async (req, res) => {
  await connectDB();
  const notifications = await Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ notifications: serialize(notifications).map(stripNotification) });
});

export const markNotificationsRead = asyncHandler(async (req, res) => {
  const { id } = bodyOf(req);
  await connectDB();
  if (id) {
    if (mongoose.isValidObjectId(id)) {
      await Notification.updateOne({ _id: id, userId: req.user._id }, { $set: { read: true } });
    }
  } else {
    await Notification.updateMany({ userId: req.user._id }, { $set: { read: true } });
  }
  res.json({ ok: true });
});

/* ── Profile ─────────────────────────────────────────────────────────── */
const profileView = (u) => ({
  user: {
    ...publicUser(u), avatarUrl: u.avatarUrl || '',
    firstName: u.firstName || '', lastName: u.lastName || '',
    displayName: u.displayName || '', gender: u.gender || '',
    dateOfBirth: u.dateOfBirth ? new Date(u.dateOfBirth).toISOString().slice(0, 10) : '',
  },
});

export const getProfile = asyncHandler(async (req, res) => {
  await connectDB();
  const u = await User.findById(req.user._id).lean();
  res.json(profileView(u));
});

export const updateProfile = asyncHandler(async (req, res) => {
  const me = req.user;
  const body = bodyOf(req);
  const set = {};
  const unset = {};

  const hasNameParts = ['firstName', 'lastName', 'displayName'].some((k) => typeof body[k] === 'string');
  if (hasNameParts) {
    const firstName = clean(body.firstName, 40);
    const lastName = clean(body.lastName, 40);
    const displayName = clean(body.displayName, 80);
    if (firstName.length < 1) return res.status(400).json({ error: 'Enter your first name.', field: 'firstName' });
    const name = displayName || [firstName, lastName].filter(Boolean).join(' ');
    if (name.length < 2) return res.status(400).json({ error: 'Enter your name.', field: 'displayName' });
    set.firstName = firstName;
    set.lastName = lastName;
    set.displayName = displayName;
    set.name = name;
  } else if (typeof body.name === 'string') {
    const name = clean(body.name, 80);
    if (name.length < 2) return res.status(400).json({ error: 'Enter your full name.' });
    set.name = name;
  }

  if (typeof body.dateOfBirth === 'string') {
    const dob = body.dateOfBirth.trim();
    if (!dob) {
      unset.dateOfBirth = '';
    } else {
      const d = new Date(`${dob}T00:00:00Z`);
      const now = new Date();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || Number.isNaN(d.getTime())
        || d.getTime() > now.getTime() || d.getUTCFullYear() < now.getUTCFullYear() - 120) {
        return res.status(400).json({ error: 'Enter a valid date of birth.', field: 'dateOfBirth' });
      }
      // Backend schema stores dateOfBirth as String ('YYYY-MM-DD'); legacy
      // Next-written Date values still read back via profileView.
      set.dateOfBirth = dob;
    }
  }

  if (typeof body.gender === 'string') {
    const gender = body.gender.trim();
    if (!['', 'female', 'male', 'other', 'prefer_not_to_say'].includes(gender)) {
      return res.status(400).json({ error: 'Select a valid gender option.', field: 'gender' });
    }
    set.gender = gender;
  }
  if (typeof body.phone === 'string') {
    const phone = clean(body.phone, 30);
    if (phone && !/^\+?[\d\s()-]{7,20}$/.test(phone)) {
      return res.status(400).json({ error: 'Enter a valid phone number.', field: 'phone' });
    }
    set.phone = phone;
  }
  if (typeof body.marketingConsent === 'boolean') {
    set.marketingConsent = body.marketingConsent;
    set['preferences.notifications.marketingEmails'] = body.marketingConsent;
  }
  if (typeof body.avatarUrl === 'string') {
    const url = clean(body.avatarUrl, 600);
    if (url && !/^https:\/\/[^\s]+$/i.test(url)) {
      return res.status(400).json({ error: 'Profile picture must be an https image URL.' });
    }
    set.avatarUrl = url;
  }
  if (!Object.keys(set).length && !Object.keys(unset).length) {
    return res.status(400).json({ error: 'Nothing to update.' });
  }
  await connectDB();
  await User.updateOne({ _id: me._id }, {
    ...(Object.keys(set).length ? { $set: set } : {}),
    ...(Object.keys(unset).length ? { $unset: unset } : {}),
  });
  const u = await User.findById(me._id).lean();
  return res.json(profileView(u));
});

/* ── Password ────────────────────────────────────────────────────────── */
export const changePassword = asyncHandler(async (req, res) => {
  const me = req.user;
  const { currentPassword, newPassword } = bodyOf(req);
  if (!newPassword || String(newPassword).length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }
  await connectDB();
  const u = await User.findById(me._id);
  if (!u || !(await verifyPassword(currentPassword || '', u.passwordHash))) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }
  u.passwordHash = await hashPassword(newPassword);
  u.tokenVersion = (u.tokenVersion || 0) + 1;
  u.resetTokenHash = undefined;
  u.resetTokenExpires = undefined;
  await u.save();
  await recordCustomerActivity({ event: 'password_changed', user: u, req });
  await issueSession(req, res, u, true);
  return res.json({ ok: true });
});

/* ── Settings ────────────────────────────────────────────────────────── */
const LANGUAGES = ['en', 'ur'];
const CURRENCIES = ['PKR'];

export const getSettings = asyncHandler(async (req, res) => {
  res.json({ settings: prefsOf(req.user) });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const user = req.user;
  const body = bodyOf(req);
  const current = prefsOf(user);
  const n = body.notifications || {};
  const bool = (v, fallback) => (typeof v === 'boolean' ? v : fallback);
  const marketing = bool(n.marketingEmails, bool(body.marketingConsent, current.marketingConsent));
  const preferences = {
    notifications: {
      orderUpdates: bool(n.orderUpdates, current.notifications.orderUpdates),
      shippingUpdates: bool(n.shippingUpdates, current.notifications.shippingUpdates),
      paymentAlerts: bool(n.paymentAlerts, current.notifications.paymentAlerts),
      accountAlerts: bool(n.accountAlerts, current.notifications.accountAlerts),
      marketingEmails: marketing,
    },
    language: LANGUAGES.includes(body.language) ? body.language : current.language,
    currency: CURRENCIES.includes(body.currency) ? body.currency : current.currency,
  };
  await connectDB();
  const updated = await User.findByIdAndUpdate(
    user._id,
    { preferences, marketingConsent: marketing },
    { new: true },
  ).lean();
  res.json({ settings: prefsOf(updated) });
});

/* ── Sessions ────────────────────────────────────────────────────────── */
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
const tokenOf = (req) => req.cookies?.[COOKIE]
  || (String(req.headers.authorization || '').startsWith('Bearer ')
    ? String(req.headers.authorization).slice(7) : null);

export const getSessions = asyncHandler(async (req, res) => {
  const user = req.user;
  const payload = jwtPayload(tokenOf(req));
  res.json({
    current: {
      device: deviceLabel(req.headers['user-agent']),
      issuedAt: payload?.iat ? new Date(payload.iat * 1000).toISOString() : null,
      expiresAt: payload?.exp ? new Date(payload.exp * 1000).toISOString() : null,
    },
    lastLoginAt: user.lastLoginAt || null,
    memberSince: user.createdAt || null,
  });
});

export const updateSessions = asyncHandler(async (req, res) => {
  const user = req.user;
  const { action } = bodyOf(req);
  if (!['revokeOthers', 'revokeAll'].includes(action)) {
    return res.status(400).json({ error: 'Unknown action.' });
  }
  await connectDB();
  const updated = await User.findByIdAndUpdate(
    user._id, { $inc: { tokenVersion: 1 } }, { new: true },
  ).lean();
  if (!updated) return res.status(401).json({ error: 'Please sign in to continue.' });
  await Notification.create({
    userId: user._id, title: 'Sessions signed out',
    body: action === 'revokeAll'
      ? 'You signed out on all devices. Sign in again to continue.'
      : 'You signed out on all other devices. This device stays signed in.',
    href: '/account/security',
  }).catch(() => {});
  if (action === 'revokeOthers') {
    await issueSession(req, res, updated, true);
    return res.json({ ok: true, message: 'All other devices have been signed out. This device stays signed in.' });
  }
  clearSession(res);
  return res.json({ ok: true, signedOut: true, message: 'You have been signed out on all devices.' });
});

/* ── Email change ────────────────────────────────────────────────────── */
const PENDING_FIELDS = ['pendingEmail', 'pendingEmailCodeHash', 'pendingEmailCodeExpires',
  'pendingEmailAttempts', 'pendingEmailSentAt'];
const codeHash = (userId, email, code) =>
  crypto.createHash('sha256').update(`${String(userId)}:${email}:${String(code).trim()}`).digest('hex');

function timingSafeEqualHex(a, b) {
  const ba = Buffer.from(String(a || ''), 'hex');
  const bb = Buffer.from(String(b || ''), 'hex');
  if (ba.length !== bb.length || ba.length === 0) return false;
  return crypto.timingSafeEqual(ba, bb);
}
const freshUser = (id) => User.findById(id).lean();
const setPending = (id, values) => User.updateOne({ _id: id }, { $set: values });
const clearPending = (id) => User.updateOne(
  { _id: id },
  { $unset: Object.fromEntries(PENDING_FIELDS.map((f) => [f, ''])) },
);

function changeEmailMail({ name, code }) {
  const first = esc((name || '').split(' ')[0] || 'there');
  const spaced = esc(String(code).split('').join('  '));
  const html = emailShell('Confirm Your New Email', `
<p style="margin:0 0 14px;">Dear ${first},</p>
<p style="margin:0 0 6px;">You asked to move your AUREVÉ account to this email address. Enter this code in My Profile to confirm the change:</p>
<p style="text-align:center;margin:24px 0 8px;"><span style="display:inline-block;font-family:'Courier New',monospace;font-size:38px;font-weight:bold;letter-spacing:6px;color:#E8CC91;background:#031B15;border:1px solid rgba(214,179,106,.55);border-radius:14px;padding:16px 28px;">${spaced}</span></p>
<p style="text-align:center;margin:0 0 6px;color:#A9B1AA;font-size:13px;">This code expires in <strong style="color:#E9E2D0;">10 minutes</strong>. Never share it with anyone — AUREVÉ will never ask for it.</p>
<p style="margin:18px 0 0;color:#A9B1AA;font-size:13px;">If you did not request this change, ignore this email — your account stays on its current address.</p>`);
  const text = `Dear ${name || 'there'},\n\nYou asked to move your AUREVÉ account to this email address.\nYour confirmation code is: ${code}\nIt expires in 10 minutes. Never share it with anyone.\n\nIf you did not request this change, ignore this email.\n\nAUREVÉ WATCHES — TIMELESS BY DESIGN`;
  return { subject: 'Confirm your new AUREVÉ email address', html, text };
}
function oldAddressNotice({ name, newEmail }) {
  const first = esc((name || '').split(' ')[0] || 'there');
  const html = emailShell('Your Email Address Was Changed', `
<p style="margin:0 0 14px;">Dear ${first},</p>
<p style="margin:0;">The email address on your AUREVÉ account has been changed to <strong>${esc(newEmail)}</strong>, and all other signed-in devices have been signed out.</p>
<p style="margin:14px 0 0;color:#A9B1AA;font-size:13px;">If this was not you, contact AUREVÉ support immediately.</p>`);
  const text = `Dear ${name || 'there'},\n\nThe email address on your AUREVÉ account has been changed to ${newEmail}, and all other signed-in devices have been signed out.\nIf this was not you, contact AUREVÉ support immediately.\n\nAUREVÉ WATCHES — TIMELESS BY DESIGN`;
  return { subject: 'Your AUREVÉ email address was changed', html, text };
}

async function issueCode(user, newEmail) {
  const now = Date.now();
  const code = String(crypto.randomInt(100000, 1000000));
  const prev = Object.fromEntries(PENDING_FIELDS.map((f) => [f, user[f]]));
  await setPending(user._id, {
    pendingEmail: newEmail,
    pendingEmailCodeHash: codeHash(user._id, newEmail, code),
    pendingEmailCodeExpires: new Date(now + CODE_TTL_MS),
    pendingEmailAttempts: 0,
    pendingEmailSentAt: new Date(now),
  });
  const mail = changeEmailMail({ name: user.name, code });
  const result = await sendEmail({ to: newEmail, template: 'email-change', ...mail });
  if (!result.sent) {
    if (prev.pendingEmail) await setPending(user._id, prev).catch(() => {});
    else await clearPending(user._id).catch(() => {});
    return { sent: false, reason: result.reason || 'failed' };
  }
  return { sent: true, expiresInSeconds: CODE_TTL_MS / 1000, cooldownSeconds: RESEND_COOLDOWN_MS / 1000 };
}

export const getEmailChange = asyncHandler(async (req, res) => {
  await connectDB();
  const user = await freshUser(req.user._id);
  const pending = user?.pendingEmail || null;
  const sentAt = user?.pendingEmailSentAt ? new Date(user.pendingEmailSentAt).getTime() : 0;
  res.json({
    email: user?.email || req.user.email,
    pendingEmail: pending,
    expiresAt: pending && user.pendingEmailCodeExpires ? user.pendingEmailCodeExpires : null,
    resendInSeconds: pending ? Math.max(0, Math.ceil((sentAt + RESEND_COOLDOWN_MS - Date.now()) / 1000)) : 0,
  });
});

export const postEmailChange = asyncHandler(async (req, res) => {
  const body = bodyOf(req);
  const action = body.action || 'request';
  await connectDB();
  const user = await freshUser(req.user._id);
  if (!user) return res.status(401).json({ error: 'Please sign in to continue.' });

  if (action === 'cancel') {
    await clearPending(user._id);
    return res.json({ ok: true, message: 'Email change cancelled. Your address is unchanged.' });
  }

  if (action === 'request' || action === 'resend') {
    if (!rateLimit(`acct-email-change:${user._id}`, 5, 15 * 60000)) {
      return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    }
    let newEmail;
    if (action === 'resend') {
      if (!user.pendingEmail) {
        return res.status(400).json({ error: 'There is no pending email change. Enter your new email address first.' });
      }
      newEmail = user.pendingEmail;
    } else {
      const check = await validateEmailAddress(body.email);
      if (!check.ok) {
        return res.status(400).json({
          error: check.error, code: check.code, field: 'email',
          ...(check.suggestion ? { suggestion: check.suggestion } : {}),
        });
      }
      newEmail = check.email;
      if (newEmail === String(user.email).toLowerCase()) {
        return res.status(400).json({ error: 'That is already your account email address.', field: 'email' });
      }
      if (!(await verifyPassword(body.currentPassword || '', user.passwordHash))) {
        return res.status(401).json({ error: 'Current password is incorrect.', field: 'currentPassword' });
      }
    }
    const sentAt = user.pendingEmailSentAt ? new Date(user.pendingEmailSentAt).getTime() : 0;
    if (user.pendingEmail === newEmail && sentAt && Date.now() - sentAt < RESEND_COOLDOWN_MS) {
      const retryAfter = Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - sentAt)) / 1000);
      return res.status(429).json({
        error: `Please wait ${retryAfter} seconds before requesting another code.`,
        code: 'RESEND_COOLDOWN', retryAfter,
      });
    }
    const taken = await User.findOne({ email: newEmail, _id: { $ne: user._id } }).select('_id').lean();
    if (taken) {
      return res.status(409).json({ error: 'An account with this email address already exists.', field: 'email' });
    }
    const issued = await issueCode(user, newEmail);
    if (!issued.sent) {
      return res.status(502).json({
        error: issued.reason === 'not_configured'
          ? 'Email delivery is not configured on this store yet, so we cannot send the confirmation code. Your address is unchanged — please contact support.'
          : 'We could not send the confirmation code to that address. Your email is unchanged — please check the address and try again.',
        code: issued.reason === 'not_configured' ? 'EMAIL_NOT_CONFIGURED' : 'EMAIL_DELIVERY_FAILED',
      });
    }
    return res.json({
      ok: true, pendingEmail: newEmail,
      expiresInSeconds: issued.expiresInSeconds, cooldownSeconds: issued.cooldownSeconds,
      message: `Confirmation code sent to ${newEmail}. Enter it to finish the change.`,
    });
  }

  if (action === 'verify') {
    if (!rateLimit(`acct-email-verify:${user._id}`, 10, 15 * 60000)) {
      return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
    }
    if (!user.pendingEmail || !user.pendingEmailCodeHash) {
      return res.status(400).json({ error: 'There is no pending email change. Enter your new email address first.' });
    }
    if ((user.pendingEmailAttempts || 0) >= MAX_CODE_ATTEMPTS) {
      await clearPending(user._id);
      return res.status(429).json({ error: 'Too many incorrect codes. Please request a new code to try again.', code: 'CODE_ATTEMPTS_EXCEEDED' });
    }
    if (!user.pendingEmailCodeExpires || new Date(user.pendingEmailCodeExpires).getTime() < Date.now()) {
      return res.status(410).json({ error: 'This code has expired. Request a new code and try again.', code: 'CODE_EXPIRED' });
    }
    const code = String(body.code || '').replace(/\D/g, '');
    if (code.length !== 6 || !timingSafeEqualHex(codeHash(user._id, user.pendingEmail, code), user.pendingEmailCodeHash)) {
      await setPending(user._id, { pendingEmailAttempts: (user.pendingEmailAttempts || 0) + 1 });
      const left = MAX_CODE_ATTEMPTS - ((user.pendingEmailAttempts || 0) + 1);
      return res.status(400).json({
        error: left > 0
          ? `That code is incorrect. ${left} attempt${left === 1 ? '' : 's'} remaining.`
          : 'That code is incorrect. Please request a new code to try again.',
        code: 'CODE_INVALID',
      });
    }
    const newEmail = user.pendingEmail;
    const oldEmail = user.email;
    const taken = await User.findOne({ email: newEmail, _id: { $ne: user._id } }).select('_id').lean();
    if (taken) {
      await clearPending(user._id);
      return res.status(409).json({ error: 'An account with this email address already exists.', field: 'email' });
    }
    try {
      await User.updateOne(
        { _id: user._id },
        {
          $set: {
            email: newEmail, emailVerified: true, emailVerifiedAt: new Date(),
            tokenVersion: (user.tokenVersion || 0) + 1,
          },
          $unset: Object.fromEntries(PENDING_FIELDS.map((f) => [f, ''])),
        },
      );
    } catch (e) {
      if (e?.code === 11000) {
        await clearPending(user._id).catch(() => {});
        return res.status(409).json({ error: 'An account with this email address already exists.', field: 'email' });
      }
      throw e;
    }
    const updated = await freshUser(user._id);
    await issueSession(req, res, updated, true);
    await Notification.create({
      userId: user._id, title: 'Email address changed',
      body: `Your account email is now ${newEmail}. All other devices have been signed out.`,
      href: '/account/security',
    }).catch(() => {});
    const notice = oldAddressNotice({ name: user.name, newEmail });
    await sendEmail({ to: oldEmail, template: 'email-changed-notice', ...notice }).catch(() => {});
    await logActivity(updated, 'email_changed', 'User', user._id, `${oldEmail} -> ${newEmail}`);
    return res.json({ ok: true, email: newEmail, message: `Your email address is now ${newEmail}.` });
  }

  return res.status(400).json({ error: 'Unknown action.' });
});

/* ── Export ──────────────────────────────────────────────────────────── */
export const exportData = asyncHandler(async (req, res) => {
  const user = req.user;
  await connectDB();
  const [orders, addresses, notifications, reviews, configs, tickets, wish] = await Promise.all([
    ownOrders(user._id),
    Address.find({ userId: user._id }).lean(),
    Notification.find({ userId: user._id }).sort({ createdAt: -1 }).limit(200).lean(),
    Review.find({ userId: user._id }).lean(),
    WatchConfig.find({ userId: user._id }).lean(),
    ownTickets(user),
    Wishlist.findOne({ userId: user._id }).lean(),
  ]);
  const wishProducts = wish?.productIds?.length
    ? await Product.find({ _id: { $in: wish.productIds } }).select('name slug price salePrice').lean()
    : [];
  const payload = {
    exportedAt: new Date().toISOString(),
    account: {
      name: user.name, firstName: user.firstName || '', lastName: user.lastName || '',
      displayName: user.displayName || '',
      dateOfBirth: user.dateOfBirth || null,
      email: user.email, phone: user.phone || '',
      emailVerified: !!user.emailVerified, memberSince: user.createdAt,
      settings: prefsOf(user),
    },
    orders,
    addresses: serialize(addresses),
    notifications: serialize(notifications).map(stripNotification),
    reviews: serialize(reviews).map(stripReview),
    watchConfigurations: serialize(configs),
    supportRequests: tickets,
    wishlist: serialize(wishProducts),
  };
  res.set({
    'Content-Type': 'application/json',
    'Content-Disposition': 'attachment; filename="aureve-my-data.json"',
  });
  return res.send(JSON.stringify(payload, null, 2));
});

/* ── Recently viewed ─────────────────────────────────────────────────── */
export const getRecentlyViewed = asyncHandler(async (req, res) => {
  res.json({ products: await recentlyViewed(req.user._id) });
});

export const syncRecentlyViewed = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!rateLimit(`acct-recent:${user._id}`, 20, 60000)) {
    return res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
  }
  const { slugs } = bodyOf(req);
  const wanted = [...new Set((Array.isArray(slugs) ? slugs : [])
    .filter((s) => typeof s === 'string' && s.length < 120))].slice(0, 12);
  if (!wanted.length) return res.json({ products: await recentlyViewed(user._id), synced: 0 });
  await connectDB();
  const real = await Product.find({ slug: { $in: wanted }, status: 'published' }).select('slug').lean();
  const realSlugs = new Set(real.map((p) => p.slug));
  const existing = await AnalyticsEvent.find({ userId: user._id, type: 'product_view', productSlug: { $in: wanted } })
    .select('productSlug').lean();
  const have = new Set(existing.map((e) => e.productSlug));
  const now = Date.now();
  const fresh = wanted.filter((s) => realSlugs.has(s) && !have.has(s));
  if (fresh.length) {
    await AnalyticsEvent.insertMany(fresh.map((slug, i) => ({
      type: 'product_view', productSlug: slug, userId: user._id,
      meta: { source: 'guest-sync', viewedAt: new Date(now - (i + 1) * 60000).toISOString() },
    })));
  }
  return res.json({ products: await recentlyViewed(user._id), synced: fresh.length });
});

export const clearRecentlyViewed = asyncHandler(async (req, res) => {
  await connectDB();
  const r = await AnalyticsEvent.deleteMany({ userId: req.user._id, type: 'product_view' });
  res.json({ ok: true, cleared: r.deletedCount || 0 });
});

/* ── Refunds ─────────────────────────────────────────────────────────── */
export const listRefunds = asyncHandler(async (req, res) => {
  await connectDB();
  const rows = await Refund.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ refunds: rows.map(publicRefund) });
});

export const createRefundRequest = asyncHandler(async (req, res) => {
  const user = req.user;
  await connectDB();
  if (!rateLimit(`refund:${user._id}`, 5, 3600000)) {
    return res.status(429).json({ error: 'Too many refund requests. Please try again later or contact support.' });
  }
  const b = bodyOf(req);
  if (!b.orderId || !mongoose.isValidObjectId(b.orderId)) {
    return res.status(400).json({ error: 'Please choose one of your orders' });
  }
  const order = await Order.findOne({ _id: b.orderId, userId: user._id }).lean();
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (['pending', 'confirmed', 'processing', 'packed'].includes(order.status)) {
    return res.status(409).json({ error: 'This order has not been delivered yet. Please contact support to cancel it instead of requesting a refund.' });
  }
  const open = await Refund.countDocuments({ orderId: order._id, status: { $in: ['requested', 'approved'] } });
  if (open) {
    return res.status(409).json({ error: 'A refund for this order is already being processed. We will notify you when its status changes.' });
  }
  const doc = await createRefund({
    order, amount: b.amount ?? order.total, reason: b.reason, method: b.method,
    requestedBy: 'customer', actorEmail: user.email,
  });
  await logActivity(user, 'refund-request', 'Refund', doc._id, `${order.orderNumber} · PKR ${doc.amount}`);
  return res.status(201).json({
    refund: publicRefund(doc.toObject()),
    message: 'Refund request received. Our team will review it and notify you — approved refunds are paid out manually (bank transfer or cash).',
  });
});

/* ── Own reviews ─────────────────────────────────────────────────────── */
export const listOwnReviews = asyncHandler(async (req, res) => {
  await connectDB();
  const reviews = await Review.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ reviews: serialize(reviews).map(stripReview) });
});

export const deleteOwnReview = asyncHandler(async (req, res) => {
  const id = bodyOf(req).id || req.query.id;
  if (!mongoose.isValidObjectId(id)) return res.status(404).json({ error: 'Review not found.' });
  await connectDB();
  const r = await Review.deleteOne({ _id: id, userId: req.user._id });
  if (!r.deletedCount) return res.status(404).json({ error: 'Review not found.' });
  return res.json({ ok: true });
});

/* ── Support ─────────────────────────────────────────────────────────── */
export const listSupport = asyncHandler(async (req, res) => {
  res.json({ tickets: await ownTickets(req.user), categories: SUPPORT_CATEGORIES });
});

export const createSupport = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!rateLimit(`acct-support:${user._id}`, 10, 60000)) {
    return res.status(429).json({ error: 'Too many messages. Please wait a minute.' });
  }
  const body = bodyOf(req);
  const subject = String(body.subject || '').trim().slice(0, 160);
  const message = String(body.message || '').trim().slice(0, 5000);
  const category = SUPPORT_CATEGORIES.includes(body.category) ? body.category : 'Other';
  const orderNumber = String(body.orderNumber || '').trim().toUpperCase().slice(0, 40);
  if (!subject) return res.status(400).json({ error: 'Add a subject so the atelier can route your request.' });
  if (message.length < 10) return res.status(400).json({ error: 'Please describe your request in a little more detail (at least 10 characters).' });
  await connectDB();
  if (orderNumber) {
    const owned = await Order.exists({
      orderNumber,
      $or: [{ userId: user._id }, { 'customer.email': String(user.email).toLowerCase() }],
    });
    if (!owned) return res.status(400).json({ error: 'That order number is not on your account. Check it, or leave the field empty.' });
  }
  const ticket = await ContactMessage.create({
    name: user.name, email: String(user.email).toLowerCase(), phone: user.phone || '',
    subject, message, category, orderNumber: orderNumber || undefined,
    userId: user._id, status: 'new',
    thread: [{ author: 'customer', body: message, at: new Date() }],
  });
  return res.json({ ticket: ticketView(serialize(ticket)) });
});

const ticketNotFound = (res) => res.status(404).json({ error: 'Support request not found.' });

export const getSupportTicket = asyncHandler(async (req, res) => {
  const ticket = await ownTicket(req.user, req.params.id);
  if (!ticket) return ticketNotFound(res);
  return res.json({ ticket: ticketView(ticket) });
});

export const replySupportTicket = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!rateLimit(`acct-support-reply:${user._id}`, 20, 60000)) {
    return res.status(429).json({ error: 'Too many messages. Please wait a minute.' });
  }
  const found = await ownTicket(user, req.params.id);
  if (!found) return ticketNotFound(res);
  const message = String(bodyOf(req).message || '').trim().slice(0, 5000);
  if (!message) return res.status(400).json({ error: 'Write a message first.' });
  await connectDB();
  const ticket = await ContactMessage.findById(req.params.id);
  if (!ticket) return ticketNotFound(res);
  if (ticket.userId && String(ticket.userId) !== String(user._id)) return ticketNotFound(res);
  if (!ticket.userId) ticket.userId = user._id;
  if (!ticket.thread?.length && ticket.message) {
    ticket.thread = [{ author: 'customer', body: ticket.message, at: ticket.createdAt || new Date() }];
    if (ticket.reply) ticket.thread.push({ author: 'support', body: ticket.reply, at: ticket.updatedAt || new Date() });
  }
  ticket.thread.push({ author: 'customer', body: message, at: new Date() });
  if (['replied', 'resolved', 'archived'].includes(ticket.status)) {
    ticket.status = ticket.assignedTo ? 'assigned' : 'new';
  }
  await ticket.save();
  return res.json({ ticket: ticketView(serialize(ticket)) });
});

/* ── Watch configs ───────────────────────────────────────────────────── */
export const listWatchConfigs = asyncHandler(async (req, res) => {
  res.json({ configs: await watchConfigs(req.user._id) });
});

export const claimWatchConfigs = asyncHandler(async (req, res) => {
  const user = req.user;
  const body = bodyOf(req);
  if (body.action !== 'claim') return res.status(400).json({ error: 'Unknown action.' });
  const guestId = String(body.guestId || '').trim();
  if (!guestId || guestId.length > 80) {
    return res.json({ configs: await watchConfigs(user._id), claimed: 0 });
  }
  await connectDB();
  const r = await WatchConfig.updateMany(
    { guestId, $or: [{ userId: { $exists: false } }, { userId: null }] },
    { $set: { userId: user._id } },
  );
  return res.json({ configs: await watchConfigs(user._id), claimed: r.modifiedCount || 0 });
});

async function ownConfig(userId, id) {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  return WatchConfig.findOne({ _id: id, userId });
}
const configNotFound = (res) => res.status(404).json({ error: 'Saved configuration not found.' });

export const getWatchConfig = asyncHandler(async (req, res) => {
  const config = await ownConfig(req.user._id, req.params.id);
  if (!config) return configNotFound(res);
  const shaped = (await watchConfigs(req.user._id)).find((c) => String(c._id) === String(req.params.id));
  return res.json({ config: shaped });
});

export const renameWatchConfig = asyncHandler(async (req, res) => {
  const config = await ownConfig(req.user._id, req.params.id);
  if (!config) return configNotFound(res);
  const name = String(bodyOf(req).name || '').trim().slice(0, 80);
  if (!name) return res.status(400).json({ error: 'Give your configuration a name.' });
  config.name = name;
  await config.save();
  return res.json({ ok: true, name });
});

export const watchConfigAction = asyncHandler(async (req, res) => {
  const config = await ownConfig(req.user._id, req.params.id);
  if (!config) return configNotFound(res);
  const body = bodyOf(req);
  if (body.action !== 'addToCart') return res.status(400).json({ error: 'Unknown action.' });
  const qty = Math.max(1, Math.min(10, Number(body.qty) || 1));
  const unitPrice = await customPrice(config.selections || {});
  const cart = await getOrCreateCart(req.user, null);
  cart.items.push({
    name: config.name || 'Custom AUREVÉ Watch', image: '', unitPrice, qty,
    customConfig: config.selections || {},
  });
  await cart.save();
  const count = cart.items.filter((i) => !i.savedForLater).reduce((s, i) => s + (i.qty || 0), 0);
  return res.json({ ok: true, cartCount: count, unitPrice });
});

export const deleteWatchConfig = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return configNotFound(res);
  await connectDB();
  const r = await WatchConfig.deleteOne({ _id: req.params.id, userId: req.user._id });
  if (!r.deletedCount) return configNotFound(res);
  return res.json({ ok: true });
});
