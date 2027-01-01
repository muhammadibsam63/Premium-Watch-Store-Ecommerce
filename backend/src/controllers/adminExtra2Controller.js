// Admin parity, part 2 of 2 — see adminExtraController.js header for the
// parity rules (permission keys, payload shapes, audit actions, no secrets).
// This file: analytics, customer activity, legacy customers, discounts,
// inventory, logs, notifications, order detail/update, payments, product
// bulk/export/import, questions, reports, reviews, security, settings,
// staff, support, testimonials, users bulk/detail/edit, wishlists.
import crypto from 'crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import {
  ActivityLog, Address, AnalyticsEvent, Banner, BlogPost, Campaign, Cart,
  Category, Collection, ContactMessage, Coupon, CustomizerOption,
  CustomerActivity, EmailLog, InventoryTx, Media, Newsletter, Notification,
  Order, Page, PaymentTx, Product, Question, Review, StoreSettings, User,
  WatchConfig, Wishlist,
} from '../models/index.js';
import { logActivity, hashPassword } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import {
  canUserAction, esc, fmtPKR, hasPermission, isStaff, karachiDayStart,
  slugify, CUSTOMER_ACTIVITY_EVENTS, HOMEPAGE_SECTIONS, ORDER_STATUSES,
  VALID_TRANSITIONS,
} from '../utils/utils.js';
import { validateEmailAddress } from '../utils/emailValidation.js';
import { sendEmail, emailShell, mailerConfigured } from '../services/mailer.js';
import { issueVerification, appUrlFrom } from '../services/verification.js';
import { recordCustomerActivity } from '../services/customerActivity.js';
import { restoreStockLine, notify } from '../services/commerce.js';
import {
  bad, bool, compact, dateOrUndef, escRx, h, num, paging, send, ser, str, strArr,
} from './adminExtraController.js';

/* ---------------- analytics --------------------------------------------- */

export const analytics = h(async (req, res) => {
  await connectDB();
  const range = req.query.range || '30';
  const days = { 7: 7, 30: 30, 90: 90 }[range];
  const since = days ? new Date(Date.now() - days * 86400000) : null;
  const evFilter = since ? { createdAt: { $gte: since } } : {};
  const [byType, topViewed, orders, coupons, customerCount, pendingCustomers,
    newCustomers, productCount, bestSellers, lowStock, recentActivity] = await Promise.all([
    AnalyticsEvent.aggregate([{ $match: evFilter }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
    AnalyticsEvent.aggregate([
      { $match: { ...evFilter, type: 'product_view', productSlug: { $ne: null } } },
      { $group: { _id: '$productSlug', views: { $sum: 1 } } }, { $sort: { views: -1 } }, { $limit: 10 },
    ]),
    Order.find(since ? { createdAt: { $gte: since } } : {}).select('total status couponCode createdAt').lean(),
    Coupon.find().select('code usedCount type value active').sort({ usedCount: -1 }).lean(),
    User.countDocuments({ role: 'customer', status: { $ne: 'pending' } }),
    User.countDocuments({ role: 'customer', status: 'pending' }),
    User.countDocuments({ role: 'customer', status: { $ne: 'pending' }, ...(since ? { createdAt: { $gte: since } } : {}) }),
    Product.countDocuments(),
    Product.find({ soldCount: { $gt: 0 } }).sort({ soldCount: -1 }).limit(6)
      .select('name slug soldCount price salePrice images stock').lean(),
    Product.find({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } })
      .sort({ stock: 1 }).limit(10).select('name slug sku stock lowStockThreshold images').lean(),
    ActivityLog.find().sort({ createdAt: -1 }).limit(8).lean(),
  ]);
  const events = Object.fromEntries(byType.map((r) => [r._id, r.count]));
  const valid = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status));
  const revenue = valid.reduce((s, o) => s + (o.total || 0), 0);
  const names = await Product.find({ slug: { $in: topViewed.map((t) => t._id) } })
    .select('slug name').lean();
  const nameMap = Object.fromEntries(names.map((p) => [p.slug, p.name]));
  const orderDistribution = ORDER_STATUSES
    .map((status) => ({ status, count: orders.filter((o) => o.status === status).length }))
    .filter((r) => r.count > 0);
  const trend = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    trend.push({
      day: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
      revenue: 0, orders: 0,
    });
  }
  const dayMap = new Map(trend.map((d) => [d.day, d]));
  for (const o of valid) {
    const row = dayMap.get(new Date(o.createdAt).toISOString().slice(0, 10));
    if (row) { row.revenue += o.total || 0; row.orders++; }
  }
  return send(res, {
    range, events,
    views: events.product_view || events.page_view || 0,
    addToCart: events.add_to_cart || 0,
    checkoutStart: events.checkout_start || 0,
    orderComplete: events.order_complete || 0,
    conversion: (events.product_view || events.page_view)
      ? ((events.order_complete || 0) / (events.product_view || events.page_view) * 100) : 0,
    revenue, orderCount: valid.length, totalOrders: orders.length,
    aov: valid.length ? Math.round(revenue / valid.length) : 0,
    couponOrders: valid.filter((o) => o.couponCode).length,
    customers: customerCount, pendingCustomers, newCustomers, products: productCount,
    orderDistribution, salesTrend: trend,
    bestSellers: ser(bestSellers), lowStock: ser(lowStock),
    recentActivity: ser(recentActivity),
    coupons: ser(coupons),
    topViewed: topViewed.map((t) => ({ slug: t._id, name: nameMap[t._id] || t._id, views: t.views })),
  });
});

/* ---------------- customer activity ------------------------------------- */

export const customerActivity = h(async (req, res) => {
  await connectDB();
  const { page, limit, q, params } = paging(req);
  const filter = {};
  const event = params.get('event');
  if (event && CUSTOMER_ACTIVITY_EVENTS[event]) filter.event = event;
  const userId = params.get('userId');
  if (userId && mongoose.isValidObjectId(userId)) filter.userId = userId;
  const from = params.get('from'); const to = params.get('to');
  if (from || to) {
    filter.createdAt = {};
    if (from && !Number.isNaN(Date.parse(from))) filter.createdAt.$gte = new Date(from);
    if (to && !Number.isNaN(Date.parse(to))) {
      const end = new Date(to); end.setUTCHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
    if (!Object.keys(filter.createdAt).length) delete filter.createdAt;
  }
  if (q) {
    const rx = { $regex: escRx(q), $options: 'i' };
    const named = await User.find({ $or: [{ name: rx }, { email: rx }] })
      .select('_id').limit(200).lean();
    filter.$or = [{ email: rx }, { userId: { $in: named.map((u) => u._id) } }];
  }
  const [rows, total] = await Promise.all([
    CustomerActivity.find(filter).sort({ createdAt: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    CustomerActivity.countDocuments(filter),
  ]);
  const ids = [...new Set(rows.map((r) => r.userId && String(r.userId)).filter(Boolean))];
  const users = ids.length
    ? await User.find({ _id: { $in: ids } }).select('name email status role').lean() : [];
  const byId = new Map(users.map((u) => [String(u._id), u]));
  const enriched = rows.map((r) => ({
    ...r, user: r.userId ? (byId.get(String(r.userId)) || null) : null,
  }));
  return send(res, {
    rows: ser(enriched), total, page,
    pages: Math.max(1, Math.ceil(total / limit)),
    events: CUSTOMER_ACTIVITY_EVENTS,
  });
});

/* ---------------- user-admin core (mirror lib/userAdmin.js) -------------
   Action tiers from USER_ACTION_ROLES; staff/self targets refused; every
   op writes ActivityLog + CustomerActivity; hashes never returned. */

export const SAFE_USER_FIELDS = [
  '_id', 'name', 'firstName', 'lastName', 'displayName', 'email', 'phone',
  'role', 'status', 'emailVerified', 'emailVerifiedAt', 'emailVerifiedBy',
  'marketingConsent', 'notes', 'adminNotes', 'avatarUrl', 'lastLoginAt',
  'loginAttempts', 'lockedUntil', 'tokenVersion', 'pendingExpiresAt',
  'suspendedAt', 'suspendedBy', 'suspensionReason', 'deletedAt', 'deletedBy',
  'createdAt', 'updatedAt',
];

export function safeUser(u) {
  if (!u) return null;
  const o = typeof u.toObject === 'function' ? u.toObject() : u;
  const out = {};
  for (const f of SAFE_USER_FIELDS) if (o[f] !== undefined) out[f] = o[f];
  out.status = out.status || 'active';
  return out;
}

function requireUserAction(actor, action) {
  if (!canUserAction(actor?.role, action)) {
    throw bad(`Your role (${String(actor?.role || '').replace(/_/g, ' ')}) cannot ${action.replace(/_/g, ' ')} users`, 403);
  }
}

async function loadCustomerTarget(actor, id, action) {
  requireUserAction(actor, action);
  if (!mongoose.isValidObjectId(id)) throw bad('Invalid user id', 400);
  if (String(actor._id) === String(id)) throw bad('You cannot perform this action on your own account', 409);
  const user = await User.findById(id);
  if (!user) throw bad('User not found', 404);
  if (isStaff(user.role) || user.role !== 'customer') {
    throw bad('Staff accounts are managed under Admin Users / Roles & Permissions, not Users', 409);
  }
  return user;
}

async function auditUser(actor, action, user, details, event, req) {
  await logActivity(actor, action, 'User', user._id, details);
  await recordCustomerActivity({ event, user, actor, details, req });
}

async function suspendUser(actor, id, { reason, req } = {}) {
  const user = await loadCustomerTarget(actor, id, 'suspend');
  const status = user.status || 'active';
  if (status === 'deleted') throw bad('This account has been deleted and cannot be suspended', 409);
  if (status === 'suspended') throw bad('This account is already suspended', 409);
  user.suspendedFrom = status === 'pending' ? 'pending' : 'active';
  user.status = 'suspended';
  user.suspendedAt = new Date();
  user.suspendedBy = actor.email;
  user.suspensionReason = reason ? String(reason).trim().slice(0, 500) : undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1; // revoke sessions now
  await user.save();
  await auditUser(actor, 'user-suspend', user,
    `${user.email}${user.suspensionReason ? ` — ${user.suspensionReason}` : ''}`,
    'account_suspended', req);
  return { user: safeUser(user), message: `${user.email} suspended — sessions revoked, login blocked` };
}

async function reactivateUser(actor, id, { req } = {}) {
  const user = await loadCustomerTarget(actor, id, 'reactivate');
  if ((user.status || 'active') !== 'suspended') throw bad('Only a suspended account can be reactivated', 409);
  const restore = user.suspendedFrom === 'pending' ? 'pending' : 'active';
  user.status = restore;
  if (restore === 'pending') user.pendingExpiresAt = new Date(Date.now() + 24 * 3600000);
  user.suspendedAt = undefined; user.suspendedBy = undefined;
  user.suspensionReason = undefined; user.suspendedFrom = undefined;
  await user.save();
  await auditUser(actor, 'user-reactivate', user, `${user.email} → ${restore}`, 'account_reactivated', req);
  return {
    user: safeUser(user),
    message: restore === 'pending'
      ? `${user.email} reactivated as pending — email verification is still required`
      : `${user.email} reactivated`,
  };
}

async function deleteUser(actor, id, { req } = {}) {
  const user = await loadCustomerTarget(actor, id, 'delete');
  if ((user.status || 'active') === 'deleted') throw bad('This account has already been deleted', 409);
  const originalEmail = user.email;
  const anonEmail = `deleted+${user._id}@deleted.aureve.invalid`;
  user.name = 'Deleted customer';
  user.firstName = undefined; user.lastName = undefined; user.displayName = undefined;
  user.dateOfBirth = undefined;
  user.email = anonEmail;
  user.phone = undefined; user.avatarUrl = undefined;
  user.pendingEmail = undefined; user.pendingEmailCodeHash = undefined;
  user.pendingEmailCodeExpires = undefined; user.pendingEmailSentAt = undefined;
  user.passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
  user.status = 'deleted';
  user.deletedAt = new Date(); user.deletedBy = actor.email;
  user.emailVerified = false; user.emailVerifiedAt = undefined; user.emailVerifiedBy = undefined;
  user.marketingConsent = false;
  user.notes = undefined; user.adminNotes = [];
  user.verifyTokenHash = undefined; user.verifyTokenExpires = undefined;
  user.verifyCodeHash = undefined; user.verifyCodeExpires = undefined;
  user.verifyCodeSentAt = undefined; user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined; user.pendingExpiresAt = undefined;
  user.lockedUntil = undefined; user.loginAttempts = 0;
  user.suspendedAt = undefined; user.suspendedBy = undefined;
  user.suspensionReason = undefined; user.suspendedFrom = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  await Promise.all([
    Address.deleteMany({ userId: user._id }),
    Wishlist.deleteMany({ userId: user._id }),
    Cart.deleteMany({ userId: user._id }),
    Notification.deleteMany({ userId: user._id }),
    Review.updateMany({ userId: user._id }, { $set: { authorName: 'Deleted customer' } }),
    ContactMessage.updateMany({ userId: user._id },
      { $set: { name: 'Deleted customer', email: anonEmail, phone: undefined } }),
    CustomerActivity.updateMany({ userId: user._id }, { $set: { email: anonEmail } }),
  ]).catch((e) => console.error('[aureve user-delete] scrub partial failure', e?.message || e));
  const orderCount = await Order.countDocuments({ userId: user._id });
  await auditUser(actor, 'user-delete', user,
    `anonymized (was ${originalEmail}); ${orderCount} order record(s) preserved`,
    'account_deleted', req);
  return {
    user: safeUser(user), ordersPreserved: orderCount,
    message: `Account deleted and anonymized — ${orderCount} order record(s) preserved`,
  };
}

const PHONE_RX = /^[+0-9][0-9\s\-()]{6,19}$/;
async function editUser(actor, id, { fields = {}, req } = {}) {
  const user = await loadCustomerTarget(actor, id, 'edit');
  if ((user.status || 'active') === 'deleted') throw bad('A deleted account cannot be edited', 409);
  const changed = [];
  const setStr = (key, max, { required = false } = {}) => {
    if (fields[key] === undefined) return;
    const v = String(fields[key] ?? '').trim().slice(0, max);
    if (required && v.length < 2) throw bad(`${key} must be at least 2 characters`);
    user[key] = v || undefined;
    changed.push(key);
  };
  setStr('name', 80, { required: true });
  setStr('firstName', 40); setStr('lastName', 40); setStr('displayName', 80);
  if (fields.phone !== undefined) {
    const phone = String(fields.phone ?? '').trim();
    if (phone && !PHONE_RX.test(phone)) throw bad('Enter a valid phone number (digits, spaces, +, -)');
    user.phone = phone || undefined;
    changed.push('phone');
  }
  if (fields.marketingConsent !== undefined) {
    user.marketingConsent = !!fields.marketingConsent;
    changed.push('marketingConsent');
  }
  if (fields.notes !== undefined) {
    user.notes = String(fields.notes ?? '').slice(0, 5000) || undefined;
    changed.push('notes');
  }
  if (!changed.length) throw bad('Nothing to update');
  await user.save();
  await auditUser(actor, 'user-update', user, `${user.email}: ${changed.join(', ')}`, 'account_updated', req);
  return { user: safeUser(user), message: 'User updated' };
}

/* ---------------- legacy customers -------------------------------------- */

export const listCustomers = h(async (req, res) => {
  await connectDB();
  const { page, limit, q, params } = paging(req);
  const filter = { role: 'customer' };
  if (params.get('status')) filter.status = params.get('status');
  else filter.status = { $ne: 'deleted' };
  if (q) {
    const rx = { $regex: escRx(q), $options: 'i' };
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const users = await User.find(filter).select(SAFE_USER_FIELDS.join(' '))
    .sort({ createdAt: -1 }).lean();
  const stats = await Order.aggregate([
    { $match: { status: { $nin: ['cancelled', 'refunded'] } } },
    { $group: { _id: '$userId', orders: { $sum: 1 }, spent: { $sum: '$total' }, lastOrderAt: { $max: '$createdAt' } } },
  ]);
  const map = new Map(stats.map((s) => [String(s._id), s]));
  let rows = users.map((u) => {
    const s = map.get(String(u._id)) || { orders: 0, spent: 0 };
    return {
      ...u, status: u.status || 'active', orderCount: s.orders,
      totalSpent: s.spent, ltv: s.spent, lastOrderAt: s.lastOrderAt || null,
    };
  });
  const seg = params.get('segment');
  if (seg === 'repeat') rows = rows.filter((r) => r.orderCount >= 2);
  if (seg === 'no_orders') rows = rows.filter((r) => r.orderCount === 0);
  if (seg === 'high_value') rows = rows.filter((r) => r.totalSpent >= 500000);
  const total = rows.length;
  rows = rows.slice((page - 1) * limit, page * limit);
  return send(res, { rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

export const getCustomer = h(async (req, res) => {
  await connectDB();
  const user = await User.findById(req.params.id).lean();
  if (!user) throw bad('Customer not found', 404);
  const [orders, addresses] = await Promise.all([
    Order.find({ userId: req.params.id }).sort({ createdAt: -1 }).lean(),
    Address.find({ userId: req.params.id }).lean(),
  ]);
  const spent = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status))
    .reduce((s, o) => s + (o.total || 0), 0);
  return send(res, {
    user: ser(safeUser(user)), orders: ser(orders), addresses: ser(addresses),
    totalSpent: spent, orderCount: orders.length,
  });
});

export const patchCustomer = h(async (req, res) => {
  await connectDB();
  const b = req.body || {};
  let result;
  if (b.status === 'suspended') {
    result = await suspendUser(req.user, req.params.id, { reason: b.reason, req });
  } else if (b.status === 'active') {
    result = await reactivateUser(req.user, req.params.id, { req });
  } else if (b.status) {
    throw bad('Invalid status');
  } else {
    result = await editUser(req.user, req.params.id, {
      fields: {
        name: b.name, phone: b.phone, notes: b.notes,
        marketingConsent: b.marketingConsent,
      },
      req,
    });
  }
  return send(res, { user: ser(result.user), message: result.message });
});

export const resendVerifyCustomer = h(async (req, res) => {
  requireUserAction(req.user, 'resend_verify');
  await connectDB();
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ error: 'Customer not found' });
  if (user.role !== 'customer' || (user.status || 'active') === 'deleted') {
    return res.status(409).json({ error: 'Verification codes can only be resent to customer accounts' });
  }
  if (user.emailVerified) {
    return res.json({
      ok: true, alreadyVerified: true,
      message: 'This customer is already verified.', emailConfigured: mailerConfigured(),
    });
  }
  const mail = await issueVerification(user, appUrlFrom(req));
  if (mail.reason === 'cooldown') {
    return res.status(429).json({
      error: `A code was sent recently. Please wait ${mail.retryAfter} seconds before resending.`,
      code: 'COOLDOWN', retryAfter: mail.retryAfter,
    });
  }
  if (!mail.sent) {
    await logActivity(req.user, 'customer-resend-verification-failed', 'User', req.params.id,
      `${user.email} (${mail.reason || 'delivery failed'})`);
    const notConfigured = mail.reason === 'not_configured' || !mailerConfigured();
    return res.status(notConfigured ? 503 : 502).json({
      ok: false, emailConfigured: mailerConfigured(), reason: mail.reason || 'failed',
      error: notConfigured
        ? 'Email delivery is not configured, so no verification code was sent. The previous code (if any) is still valid.'
        : `Verification email could not be delivered (${mail.reason || 'delivery failed'}). The previous code (if any) is still valid — try again shortly.`,
    });
  }
  await logActivity(req.user, 'customer-resend-verification', 'User', req.params.id, user.email);
  await recordCustomerActivity({ event: 'verification_resent', user, actor: req.user, req });
  return res.json({
    ok: true, emailConfigured: true,
    message: `Verification code sent to ${user.email}.`,
  });
});

/* ---------------- users: detail / edit / bulk --------------------------- */

export const getUserDetail = h(async (req, res) => {
  await connectDB();
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw bad('Invalid user id', 400);
  const user = await User.findById(id).lean();
  if (!user) throw bad('User not found', 404);
  if (user.role !== 'customer') throw bad('Staff accounts are managed under Admin Users', 409);
  const [orders, addresses, wishlist, activity] = await Promise.all([
    Order.find({ userId: id }).sort({ createdAt: -1 }).limit(100).lean(),
    Address.find({ userId: id }).sort({ isDefault: -1, createdAt: -1 }).lean(),
    Wishlist.findOne({ userId: id }).lean(),
    CustomerActivity.find({ userId: id }).sort({ createdAt: -1 }).limit(100).lean(),
  ]);
  const orderIds = orders.map((o) => o._id);
  const [payments, wishProducts] = await Promise.all([
    orderIds.length
      ? PaymentTx.find({ orderId: { $in: orderIds } }).sort({ createdAt: -1 }).lean() : [],
    wishlist?.productIds?.length
      ? Product.find({ _id: { $in: wishlist.productIds } })
        .select('name slug price salePrice images').lean() : [],
  ]);
  const spentOrders = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status));
  const totalSpent = spentOrders.reduce((s, o) => s + (o.total || 0), 0);
  return send(res, {
    user: ser(safeUser(user)),
    orders: ser(orders),
    payments: ser(payments),
    orderPayments: ser(orders.map((o) => ({
      orderId: o._id, orderNumber: o.orderNumber, method: o.paymentMethod,
      status: o.paymentStatus, total: o.total, createdAt: o.createdAt,
    }))),
    addresses: ser(addresses),
    wishlist: ser(wishProducts),
    activity: ser(activity),
    stats: {
      orderCount: orders.length, totalSpent,
      averageOrder: spentOrders.length ? Math.round(totalSpent / spentOrders.length) : 0,
      lastOrderAt: orders[0]?.createdAt || null,
    },
    capabilities: {
      edit: canUserAction(req.user.role, 'edit'), note: canUserAction(req.user.role, 'note'),
      suspend: canUserAction(req.user.role, 'suspend'),
      reactivate: canUserAction(req.user.role, 'reactivate'),
      delete: canUserAction(req.user.role, 'delete'),
      markVerified: canUserAction(req.user.role, 'mark_verified'),
      resendVerify: canUserAction(req.user.role, 'resend_verify'),
    },
  });
});

export const patchUser = h(async (req, res) => {
  await connectDB();
  const result = await editUser(req.user, req.params.id, { fields: req.body || {}, req });
  return send(res, { user: ser(result.user), message: result.message });
});

export const bulkUsers = h(async (req, res) => {
  await connectDB();
  const b = req.body || {};
  const action = b.action;
  if (!['suspend', 'reactivate', 'delete', 'export'].includes(action)) throw bad('Unknown bulk action');
  const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String))];
  if (!ids.length) throw bad('Select at least one user');
  if (ids.length > 200) throw bad('Select at most 200 users at a time');
  requireUserAction(req.user, action === 'export' ? 'export' : action);
  if (action === 'delete' && b.confirm !== true) {
    throw bad('Bulk deletion requires confirmation — orders are preserved, personal data is anonymized');
  }
  if (action === 'export') {
    const users = await User.find({ _id: { $in: ids }, role: 'customer' }).lean();
    const found = new Map(users.map((u) => [String(u._id), u]));
    const results = ids.map((id) => (found.has(id)
      ? { id, ok: true, message: 'exported' }
      : { id, ok: false, message: 'not a customer account (skipped)' }));
    await logActivity(req.user, 'user-bulk-export', 'User', '', `${users.length} user(s) exported to CSV`);
    return send(res, {
      action, results,
      rows: ser(users.map((u) => safeUser(u))),
      message: `Exported ${users.length} user(s)`,
    });
  }
  const fn = { suspend: suspendUser, reactivate: reactivateUser, delete: deleteUser }[action];
  const results = [];
  for (const id of ids) {
    try {
      const r = await fn(req.user, id, { reason: b.reason, req });
      results.push({ id, ok: true, message: r.message });
    } catch (e) {
      results.push({ id, ok: false, message: e.message || 'Failed' });
    }
  }
  const okCount = results.filter((r) => r.ok).length;
  await logActivity(req.user, `user-bulk-${action}`, 'User', '', `${okCount}/${ids.length} succeeded`);
  return send(res, {
    action, results, succeeded: okCount, failed: ids.length - okCount,
    message: `${okCount} of ${ids.length} user(s) ${action === 'delete' ? 'deleted' : `${action}d`}`
      + (okCount < ids.length ? ` — ${ids.length - okCount} skipped (see details)` : ''),
  });
});

/* ---------------- discounts (sale price on Product) --------------------- */

const onSale = (p) => p.salePrice != null && p.salePrice < p.price;
const discountView = (p) => ({
  ...p,
  onSale: onSale(p),
  discountPct: onSale(p) ? Math.round((1 - p.salePrice / p.price) * 100) : 0,
  saving: onSale(p) ? p.price - p.salePrice : 0,
});

export const listDiscounts = h(async (req, res) => {
  await connectDB();
  const { q, params } = paging(req);
  const filter = {};
  if (params.get('collection')) filter.collectionSlug = params.get('collection');
  if (params.get('category')) filter.categorySlugs = params.get('category');
  if (q) {
    filter.$or = ['name', 'sku', 'slug'].map((f) => ({ [f]: { $regex: escRx(q), $options: 'i' } }));
  }
  const rows = await Product.find(filter).sort({ name: 1 })
    .select('name slug sku price salePrice stock status collectionSlug categorySlugs images soldCount')
    .lean();
  const all = rows.map(discountView);
  const saleOnly = params.get('sale') === '1';
  return send(res, {
    rows: ser(saleOnly ? all.filter((p) => p.onSale) : all),
    total: all.length,
    onSaleCount: all.filter((p) => p.onSale).length,
    avgDiscountPct: all.some((p) => p.onSale)
      ? Math.round(all.filter((p) => p.onSale).reduce((s, p) => s + p.discountPct, 0)
        / all.filter((p) => p.onSale).length)
      : 0,
  });
});

async function applyDiscount(actor, ids, { percent, salePrice, clear }) {
  const products = await Product.find({ _id: { $in: ids } });
  if (!products.length) throw bad('No matching products', 404);
  let changed = 0;
  for (const p of products) {
    if (clear) {
      if (p.salePrice != null) { p.salePrice = null; changed++; await p.save(); }
      continue;
    }
    let next;
    if (percent != null) {
      const pct = Number(percent);
      if (Number.isNaN(pct) || pct <= 0 || pct >= 100) throw bad('Discount percent must be between 1 and 99');
      next = Math.round(p.price * (1 - pct / 100));
    } else {
      next = Number(salePrice);
      if (Number.isNaN(next) || next < 0) throw bad('Sale price must be 0 or more');
      if (next >= p.price) {
        throw bad(`Sale price must be lower than the regular price (${p.name}: PKR ${p.price.toLocaleString()})`);
      }
    }
    if (next !== p.salePrice) { p.salePrice = next; changed++; await p.save(); }
  }
  await logActivity(actor, clear ? 'discount-clear' : 'discount-apply', 'Product', ids.join(','),
    `${changed} product(s)${percent != null ? ` at ${percent}% off` : ''}`);
  return changed;
}

export const patchDiscount = h(async (req, res) => {
  await connectDB();
  const b = req.body || {};
  if (!b.id) throw bad('Product id is required');
  const clear = b.salePrice === null || b.clear === true;
  const changed = await applyDiscount(req.user, [b.id], { percent: b.percent, salePrice: b.salePrice, clear });
  const p = await Product.findById(b.id)
    .select('name slug sku price salePrice stock status collectionSlug images').lean();
  return send(res, {
    product: ser(discountView(p)), changed,
    message: clear ? 'Sale price removed' : 'Sale price saved',
  });
});

export const bulkDiscounts = h(async (req, res) => {
  await connectDB();
  const b = req.body || {};
  const ids = Array.isArray(b.ids) ? b.ids.filter(Boolean) : [];
  if (!ids.length) throw bad('Select at least one product');
  if (ids.length > 200) throw bad('Too many products in one request (max 200)');
  const changed = await applyDiscount(req.user, ids, { percent: b.percent, clear: b.clear === true });
  return send(res, {
    changed,
    message: b.clear
      ? `Sale removed from ${changed} product(s)`
      : `${b.percent}% sale applied to ${changed} product(s)`,
  });
});

/* ---------------- inventory --------------------------------------------- */

export const listInventory = h(async (req, res) => {
  await connectDB();
  const { page, limit, q, params } = paging(req);
  const filter = {};
  if (q) filter.$or = ['name', 'sku'].map((f) => ({ [f]: { $regex: escRx(q), $options: 'i' } }));
  if (params.get('level') === 'out') filter.stock = 0;
  if (params.get('level') === 'low') {
    filter.$expr = { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', '$lowStockThreshold'] }] };
  }
  const [rows, total, history] = await Promise.all([
    Product.find(filter).select('name sku slug stock lowStockThreshold status variants images')
      .sort({ stock: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
    InventoryTx.find().sort({ createdAt: -1 }).limit(40).lean(),
  ]);
  return send(res, {
    rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)),
    history: ser(history),
  });
});

export const adjustInventory = h(async (req, res) => {
  await connectDB();
  const b = req.body || {};
  if (!b.productId) throw bad('productId is required');
  if (!b.reason?.trim()) throw bad('A reason is required for stock adjustments');
  const product = await Product.findById(b.productId);
  if (!product) throw bad('Product not found', 404);
  const variant = b.variantSku ? product.variants.find((v) => v.sku === b.variantSku) : null;
  if (b.variantSku && !variant) throw bad('Variant not found on this product', 404);
  const current = variant ? variant.stock : product.stock;
  const target = b.setTo != null ? Number(b.setTo) : current + Number(b.change || 0);
  if (!Number.isFinite(target) || target < 0) throw bad('Resulting stock cannot be negative');
  const change = target - current;
  if (change === 0) throw bad('No change to apply');
  if (variant) { variant.stock = target; product.stock = Math.max(0, product.stock + change); }
  else product.stock = target;
  await product.save();
  await InventoryTx.create({
    productId: product._id, productName: product.name, sku: b.variantSku || product.sku,
    change, stockAfter: product.stock, reason: b.reason.trim(), by: req.user.email,
  });
  await logActivity(req.user, 'stock-adjust', 'Product', product._id,
    `${change > 0 ? '+' : ''}${change} ${b.variantSku || ''} — ${b.reason}`);
  return send(res, {
    product: ser(product),
    message: `Stock ${change > 0 ? 'increased' : 'decreased'} by ${Math.abs(change)}`,
  });
});

export const bulkInventory = h(async (req, res) => {
  await connectDB();
  const { updates, reason } = req.body || {};
  if (!Array.isArray(updates) || !updates.length) throw bad('No stock updates supplied');
  let changed = 0; const errors = [];
  for (const u of updates) {
    try {
      const p = await Product.findById(u.productId);
      if (!p) { errors.push('Product not found'); continue; }
      const target = Number(u.stock);
      if (!Number.isFinite(target) || target < 0) { errors.push(`${p.name}: invalid stock`); continue; }
      const change = target - p.stock;
      if (!change) continue;
      p.stock = target; await p.save();
      await InventoryTx.create({
        productId: p._id, productName: p.name, sku: p.sku, change, stockAfter: target,
        reason: reason || 'Bulk stock update', by: req.user.email,
      });
      changed++;
    } catch (e) { errors.push(e.message); }
  }
  await logActivity(req.user, 'bulk-stock', 'Product', '', `${changed} updated`);
  return send(res, {
    changed, errors,
    message: `${changed} product(s) updated${errors.length ? `, ${errors.length} failed` : ''}`,
  });
});

/* ---------------- logs --------------------------------------------------- */

export const listLogs = h(async (req, res) => {
  await connectDB();
  const { page, limit, q, params } = paging(req);
  const isEmail = params.get('type') === 'email';
  const which = isEmail ? EmailLog : ActivityLog;
  const filter = {};
  if (q) {
    const rx = { $regex: escRx(q), $options: 'i' };
    filter.$or = isEmail
      ? [{ to: rx }, { subject: rx }, { template: rx }]
      : [{ actor: rx }, { action: rx }, { entity: rx }, { details: rx }];
  }
  const [rows, total] = await Promise.all([
    which.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    which.countDocuments(filter),
  ]);
  return send(res, { rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

/* ---------------- notifications ------------------------------------------ */

export const listNotifications = h(async (req, res) => {
  await connectDB();
  const { page, limit } = paging(req);
  const [rows, total, broadcasts, unread] = await Promise.all([
    Notification.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
      .populate('userId', 'name email').lean(),
    Notification.countDocuments(),
    Notification.aggregate([
      { $match: { broadcastId: { $exists: true, $ne: null } } },
      {
        $group: {
          _id: '$broadcastId', title: { $first: '$title' }, audience: { $first: '$audience' },
          sentByEmail: { $first: '$sentByEmail' }, recipients: { $sum: 1 },
          readCount: { $sum: { $cond: ['$read', 1, 0] } }, at: { $max: '$createdAt' },
        },
      },
      { $sort: { at: -1 } }, { $limit: 10 },
    ]),
    Notification.countDocuments({ read: false }),
  ]);
  return send(res, {
    rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)),
    broadcasts: ser(broadcasts), stats: { total, unread, broadcasts: broadcasts.length },
  });
});

export const broadcastNotification = h(async (req, res) => {
  await connectDB();
  const b = req.body || {};
  const title = str(b.title, 160); const text = str(b.body, 2000); const href = str(b.href, 300);
  if (!title || !text) throw bad('Title and message are required');
  if (href && !href.startsWith('/') && !/^https:\/\//i.test(href)) {
    throw bad('Link must start with “/” (site page) or “https://”');
  }
  let targets = [];
  let audience = 'one';
  if (b.audience === 'all') {
    audience = 'all';
    targets = (await User.find({ role: 'customer', status: 'active' }).select('_id').lean())
      .map((u) => u._id);
    if (!targets.length) throw bad('No active customers to notify yet', 409);
  } else if (b.userId) {
    const u = await User.findOne({ _id: b.userId, role: 'customer' }).select('_id').lean();
    if (!u) throw bad('Customer not found', 404);
    targets = [u._id];
  } else throw bad('Choose a customer or “all customers”');
  const broadcastId = crypto.randomUUID();
  await Notification.insertMany(targets.map((userId) => ({
    userId, title, body: text, href, audience, broadcastId, sentByEmail: req.user.email,
  })));
  await logActivity(req.user, audience === 'all' ? 'notify-broadcast' : 'notify', 'Notification',
    broadcastId, `${title} → ${targets.length} recipient(s)`);
  return send(res, {
    sent: targets.length, broadcastId,
    message: audience === 'all'
      ? `Broadcast sent to ${targets.length} active customer(s) — it now appears in their account notifications`
      : 'Notification sent — it now appears in the customer’s account notifications',
  }, 201);
});

/* ---------------- orders: detail + update --------------------------------
   Fuller than the Express core's PATCH (restock on returned too, COD
   collected/refunded payment sync, customer notification + email). If the
   integrator mounts this router before routes/admin.js, this PATCH wins;
   mounted after, the core PATCH wins and only GET detail is added. */

export const getOrder = h(async (req, res) => {
  await connectDB();
  const doc = await Order.findById(req.params.id).lean();
  if (!doc) throw bad('Order not found', 404);
  return send(res, ser(doc));
});

export const updateOrderFull = h(async (req, res) => {
  await connectDB();
  const order = await Order.findById(req.params.id);
  if (!order) throw bad('Order not found', 404);
  const b = req.body || {};
  const meta = compact({
    internalNotes: str(b.internalNotes, 5000),
    trackingNumber: str(b.trackingNumber), courier: str(b.courier),
  });
  Object.assign(order, meta);
  if (b.status && b.status !== order.status) {
    const allowed = VALID_TRANSITIONS[order.status] || [];
    if (!allowed.includes(b.status)) {
      throw bad(`Cannot move an order from “${order.status.replace(/_/g, ' ')}” to “${String(b.status).replace(/_/g, ' ')}”. Allowed: ${allowed.join(', ') || 'none'}`, 409);
    }
    const prev = order.status;
    order.status = b.status;
    order.statusHistory.push({ status: b.status, note: str(b.note) || '', by: req.user.email, at: new Date() });
    if (['cancelled', 'returned'].includes(b.status)
      && !['cancelled', 'returned', 'refunded'].includes(prev)) {
      for (const line of order.items) {
        await restoreStockLine(line.toObject ? line.toObject() : line,
          `Order ${order.orderNumber} ${b.status}`);
      }
    }
    if (b.status === 'delivered' && order.paymentMethod === 'cod') order.paymentStatus = 'cod_collected';
    if (b.status === 'refunded') order.paymentStatus = 'refunded';
    const statusMsg = `Order ${order.orderNumber} is now ${b.status.replace(/_/g, ' ')}`;
    await order.save();
    if (order.userId) {
      await notify(order.userId, `Order ${order.orderNumber} update`,
        `Your order is now ${b.status.replace(/_/g, ' ')}.${order.trackingNumber ? ` Tracking: ${order.trackingNumber} (${order.courier || 'courier'})` : ''}`,
        `/account/orders/${order.orderNumber}`);
    }
    let emailNote = '';
    if (order.customer?.email) {
      const r = await sendEmail({
        to: order.customer.email, template: 'order_status',
        subject: `AUREVÉ — Order ${order.orderNumber} ${b.status.replace(/_/g, ' ')}`,
        html: emailShell(`Order ${esc(order.orderNumber)}`,
          `<p>Your order status is now <strong>${esc(b.status.replace(/_/g, ' '))}</strong>.</p><p>Total: ${fmtPKR(order.total)}</p>${order.trackingNumber ? `<p>Tracking: ${esc(order.trackingNumber)} via ${esc(order.courier || 'courier')}</p>` : ''}`),
      });
      emailNote = r.sent ? ' Customer emailed.' : ' Email not sent (email service not configured or failed — see email log).';
    }
    await logActivity(req.user, 'order-status', 'Order', req.params.id, `${prev} → ${b.status}`);
    return send(res, { order: ser(order), message: statusMsg + emailNote });
  }
  await order.save();
  await logActivity(req.user, 'order-update', 'Order', req.params.id, Object.keys(meta).join(', '));
  return send(res, { order: ser(order), message: 'Order saved' });
});

/* ---------------- payments ------------------------------------------------ */

export const listPayments = h(async (req, res) => {
  await connectDB();
  const { page, limit, params } = paging(req);
  const filter = params.get('status') ? { status: params.get('status') } : {};
  const [rows, total, cod] = await Promise.all([
    PaymentTx.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    PaymentTx.countDocuments(filter),
    Order.aggregate([
      { $match: { paymentMethod: 'cod' } },
      { $group: { _id: '$paymentStatus', count: { $sum: 1 }, amount: { $sum: '$total' } } },
    ]),
  ]);
  return send(res, { rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)), cod });
});

/* ---------------- products: detail / bulk / export / import -------------
   (create/update/delete/duplicate already exist in the Express core;
   bulk delete keeps Next's super_admin+admin-only restriction.) */

export const getAdminProduct = h(async (req, res) => {
  await connectDB();
  const doc = await Product.findById(req.params.id).lean();
  if (!doc) throw bad('Product not found', 404);
  return send(res, { product: ser(doc) });
});

const BULK_ACTIONS = {
  publish: { status: 'published' }, unpublish: { status: 'draft' }, archive: { status: 'archived' },
  unarchive: { status: 'draft' },
  feature: { featured: true }, unfeature: { featured: false },
};
const BULK_LABELS = {
  publish: 'published', unpublish: 'moved to draft', archive: 'archived',
  unarchive: 'unarchived (now draft — publish to relist)',
  feature: 'featured', unfeature: 'unfeatured', delete: 'deleted',
};

export const bulkProducts = h(async (req, res) => {
  await connectDB();
  const { ids, action } = req.body || {};
  if (!Array.isArray(ids) || !ids.length) throw bad('Select at least one product');
  if (ids.length > 500) throw bad('Bulk actions are limited to 500 products at a time');
  const validIds = ids.filter((id) => mongoose.isValidObjectId(id));
  if (!validIds.length) throw bad('No valid product ids were provided');
  if (action !== 'delete' && !BULK_ACTIONS[action]) throw bad('Unknown bulk action');
  if (action === 'delete' && !['super_admin', 'admin'].includes(req.user.role)) {
    throw bad(`Your role (${String(req.user.role || '').replace(/_/g, ' ')}) cannot delete products. Deletion is restricted to Super Admin and Admin — unpublish the product instead, or ask an admin.`, 403);
  }
  const targets = await Product.find({ _id: { $in: validIds } }).select('name sku').lean();
  if (!targets.length) throw bad('None of the selected products exist any more', 404);
  let affected = 0;
  if (action === 'delete') {
    affected = (await Product.deleteMany({ _id: { $in: validIds } })).deletedCount;
  } else {
    affected = (await Product.updateMany(
      { _id: { $in: validIds } }, { $set: BULK_ACTIONS[action] },
    )).matchedCount;
  }
  await logActivity(req.user, `bulk-${action}`, 'Product', '',
    `${affected} product(s): ${targets.slice(0, 12).map((t) => t.sku).join(', ')}${targets.length > 12 ? '…' : ''}`);
  return send(res, { affected, message: `${affected} product(s) ${BULK_LABELS[action]}` });
});

/* CSV helpers mirror app/api/admin/_bi.js (columns round-trip import). */
const CSV_COLUMNS = [
  'name', 'sku', 'slug', 'description', 'story', 'price', 'salePrice', 'stock', 'lowStockThreshold',
  'status', 'collectionSlug', 'categories', 'gender', 'movement', 'caseMaterial', 'caseSize',
  'dialColor', 'strapMaterial', 'strapColor', 'waterResistance', 'glass', 'warranty',
  'featured', 'bestseller', 'newArrival', 'limited', 'images', 'image', 'seoTitle', 'seoDescription',
  'tags', 'soldQty', 'updatedAt',
];

function productToCsvRow(p) {
  const images = (p.images || []).map((i) => i.url).filter(Boolean);
  return {
    name: p.name, sku: p.sku, slug: p.slug, description: p.description || '', story: p.story || '',
    price: p.price, salePrice: p.salePrice ?? '', stock: p.stock ?? 0,
    lowStockThreshold: p.lowStockThreshold ?? 3, status: p.status,
    collectionSlug: p.collectionSlug || '', categories: (p.categorySlugs || []).join('|'),
    gender: p.gender || 'unisex', movement: p.movement || '', caseMaterial: p.caseMaterial || '',
    caseSize: p.caseSize || '', dialColor: p.dialColor || '', strapMaterial: p.strapMaterial || '',
    strapColor: p.strapColor || '', waterResistance: p.waterResistance || '', glass: p.glass || '',
    warranty: p.warranty || '', featured: p.featured ? 'true' : 'false',
    bestseller: p.bestseller ? 'true' : 'false', newArrival: p.newArrival ? 'true' : 'false',
    limited: p.limited ? 'true' : 'false', images: images.join('|'), image: images[0] || '',
    seoTitle: p.seoTitle || '', seoDescription: p.seoDescription || '',
    tags: (p.tags || []).join('|'), soldQty: p.soldQty ?? 0,
    updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : '',
  };
}

function toCSV(rows, columns = CSV_COLUMNS) {
  const escCell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // formula-injection guard
    return `"${s.replace(/"/g, '""')}"`;
  };
  return `\ufeff${[columns.map(escCell).join(','),
    ...rows.map((r) => columns.map((c) => escCell(r[c])).join(','))].join('\r\n')}\r\n`;
}

function parseCSV(text) {
  const src = String(text || '').replace(/^\ufeff/, '');
  const rows = []; let row = []; let cur = ''; let inQ = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQ) {
      if (c === '"' && src[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim())) rows.push(row);
  if (!rows.length) return { headers: [], records: [] };
  const headers = rows[0].map((x) => x.trim());
  const records = rows.slice(1).map((r, i) => ({
    line: i + 2,
    data: Object.fromEntries(headers.map((x, j) => [x, (r[j] ?? '').trim()])),
  }));
  return { headers, records };
}

function productFilterFromParams(params) {
  const filter = {};
  const q = (params.get('q') || '').trim();
  if (q) filter.$or = ['name', 'sku', 'slug'].map((f) => ({ [f]: { $regex: escRx(q), $options: 'i' } }));
  const status = params.get('status');
  if (['published', 'draft', 'archived'].includes(status)) filter.status = status;
  if (params.get('collection')) filter.collectionSlug = params.get('collection');
  if (params.get('category')) filter.categorySlugs = params.get('category');
  const featured = params.get('featured');
  if (featured === 'true') filter.featured = true;
  if (featured === 'false') filter.featured = { $ne: true };
  const stockStatus = params.get('stock');
  if (stockStatus === 'out') filter.stock = { $lte: 0 };
  else if (stockStatus === 'in') filter.stock = { $gt: 0 };
  else if (stockStatus === 'low') {
    filter.$expr = { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 3] }] }] };
  }
  const minPrice = params.get('minPrice'); const maxPrice = params.get('maxPrice');
  const price = {};
  if (minPrice !== null && minPrice !== '' && Number.isFinite(Number(minPrice))) price.$gte = Number(minPrice);
  if (maxPrice !== null && maxPrice !== '' && Number.isFinite(Number(maxPrice))) price.$lte = Number(maxPrice);
  if (Object.keys(price).length) filter.price = price;
  return filter;
}

const PRODUCT_SORTS = {
  updated_desc: { updatedAt: -1 }, updated_asc: { updatedAt: 1 },
  created_desc: { createdAt: -1 }, created_asc: { createdAt: 1 },
  name_asc: { name: 1 }, name_desc: { name: -1 },
  price_asc: { price: 1 }, price_desc: { price: -1 },
  stock_asc: { stock: 1 }, stock_desc: { stock: -1 },
};

async function soldQtyBySlug(slugs) {
  if (!slugs?.length) return {};
  const rows = await Order.aggregate([
    { $match: { status: { $nin: ['cancelled', 'refunded'] } } },
    { $unwind: '$items' },
    { $match: { 'items.slug': { $in: slugs }, 'items.customConfig': null } },
    { $group: { _id: '$items.slug', soldQty: { $sum: { $ifNull: ['$items.qty', 0] } } } },
  ]);
  return Object.fromEntries(rows.map((r) => [r._id, { soldQty: r.soldQty }]));
}

export const exportProducts = h(async (req, res) => {
  await connectDB();
  const { params } = paging(req);
  const filter = productFilterFromParams(params);
  const sortKey = params.get('sort') || 'updated_desc';
  const sort = PRODUCT_SORTS[sortKey] || { updatedAt: -1 };
  const MAX_EXPORT = 5000;
  const total = await Product.countDocuments(filter);
  if (total > MAX_EXPORT) {
    throw bad(`Export is limited to ${MAX_EXPORT} products — narrow the filters (currently ${total} match).`);
  }
  const rows = await Product.find(filter).sort(sort).limit(MAX_EXPORT).lean();
  const sold = await soldQtyBySlug(rows.map((r) => r.slug));
  const csv = toCSV(rows.map((p) => productToCsvRow({ ...p, soldQty: sold[p.slug]?.soldQty || 0 })));
  await logActivity(req.user, 'export', 'Product', '', `${rows.length} product(s) exported to CSV`);
  const stamp = new Date().toISOString().slice(0, 10);
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="aureve-products-${stamp}.csv"`,
    'X-Export-Count': String(rows.length),
  });
  return res.send(csv);
});

/* Product clean/validate mirror app/api/admin/_product.js. */
function cleanProduct(b) {
  return compact({
    name: str(b.name), slug: b.slug || b.name ? slugify(b.slug || b.name) : undefined,
    sku: b.sku ? String(b.sku).trim().toUpperCase() : undefined,
    description: str(b.description, 20000), story: str(b.story, 20000),
    price: num(b.price),
    salePrice: b.salePrice === '' || b.salePrice === null ? null : num(b.salePrice),
    images: Array.isArray(b.images)
      ? b.images.filter((i) => i?.url).map((i) => ({ url: String(i.url).trim(), alt: str(i.alt) || '' }))
      : undefined,
    categorySlugs: strArr(b.categorySlugs), collectionSlug: str(b.collectionSlug),
    gender: str(b.gender), movement: str(b.movement), caseMaterial: str(b.caseMaterial),
    caseSize: str(b.caseSize), dialColor: str(b.dialColor), strapMaterial: str(b.strapMaterial),
    strapColor: str(b.strapColor), waterResistance: str(b.waterResistance), glass: str(b.glass),
    warranty: str(b.warranty), caseFinish: str(b.caseFinish), tags: strArr(b.tags),
    badges: strArr(b.badges),
    stock: num(b.stock), lowStockThreshold: num(b.lowStockThreshold),
    variants: Array.isArray(b.variants) ? b.variants.filter((v) => v?.sku).map((v) => ({
      sku: String(v.sku).trim().toUpperCase(), label: str(v.label) || '',
      caseSize: str(v.caseSize) || '', caseMaterial: str(v.caseMaterial) || '',
      caseFinish: str(v.caseFinish) || '', dialColor: str(v.dialColor) || '',
      strapMaterial: str(v.strapMaterial) || '', strapColor: str(v.strapColor) || '',
      priceDelta: Number(v.priceDelta) || 0,
      stock: Math.max(0, Math.trunc(Number(v.stock) || 0)),
    })) : undefined,
    featured: bool(b.featured), bestseller: bool(b.bestseller),
    newArrival: bool(b.newArrival), limited: bool(b.limited),
    status: str(b.status),
    publishAt: b.publishAt === null || b.publishAt === '' ? null : dateOrUndef(b.publishAt),
    seoTitle: str(b.seoTitle), seoDescription: str(b.seoDescription),
  });
}

const isImageUrl = (u) => /^https?:\/\/\S+$/i.test(u) || /^\/\S*$/.test(u);
function validateProduct(d) {
  if (!d.name) throw bad('Product name is required');
  if (!d.sku) throw bad('SKU is required');
  if (!/^[A-Z0-9][A-Z0-9\-_]*$/i.test(d.sku)) throw bad('SKU may only contain letters, numbers, hyphens and underscores');
  if (!d.slug) throw bad('Slug is required');
  if (d.price == null || !Number.isFinite(d.price) || d.price < 0) throw bad('Price must be a number, 0 or more');
  if (d.salePrice != null && (!Number.isFinite(d.salePrice) || d.salePrice < 0)) throw bad('Sale price cannot be negative');
  if (d.salePrice != null && d.salePrice >= d.price) throw bad('Sale price must be lower than the regular price');
  if (d.stock != null && (!Number.isFinite(d.stock) || d.stock < 0 || !Number.isInteger(d.stock))) {
    throw bad('Stock must be a whole number, 0 or more');
  }
  if (d.lowStockThreshold != null
    && (!Number.isFinite(d.lowStockThreshold) || d.lowStockThreshold < 0
      || !Number.isInteger(d.lowStockThreshold))) {
    throw bad('Low-stock threshold must be a whole number, 0 or more');
  }
  if (d.status && !['published', 'draft', 'archived'].includes(d.status)) throw bad('Invalid status');
  if (d.gender && !['men', 'women', 'unisex'].includes(d.gender)) throw bad('Invalid gender');
  if (Array.isArray(d.images)) {
    for (const img of d.images) {
      if (!isImageUrl(img.url)) {
        throw bad(`Image URL is not valid: “${String(img.url).slice(0, 80)}”. Use a full https:// URL or a site path starting with /.`);
      }
    }
    if (d.images.length > 24) throw bad('A product can have at most 24 images');
  }
  if (d.publishAt && Number.isNaN(new Date(d.publishAt).getTime())) throw bad('Publish date is not valid');
  const skus = (d.variants || []).map((v) => v.sku);
  if (new Set(skus).size !== skus.length) throw bad('Variant SKUs must be unique within the product');
}

const truthy = (v) => v === true || /^(true|1|yes)$/i.test(String(v ?? '').trim());
const splitList = (v) => String(v ?? '').split(/[|,]/).map((x) => x.trim()).filter(Boolean);

function rowToProduct(r) {
  const imageUrls = splitList(r.images).length ? splitList(r.images) : splitList(r.image);
  return cleanProduct({
    name: r.name, sku: r.sku, slug: r.slug || undefined,
    description: r.description, story: r.story,
    price: r.price, salePrice: r.salePrice === '' || r.salePrice == null ? null : r.salePrice,
    stock: r.stock === '' || r.stock == null ? 0 : r.stock,
    lowStockThreshold: r.lowStockThreshold === '' || r.lowStockThreshold == null ? 3 : r.lowStockThreshold,
    status: r.status || 'draft',
    collectionSlug: r.collectionSlug || r.collection || '',
    categorySlugs: splitList(r.categories || r.categorySlugs),
    gender: r.gender || 'unisex', movement: r.movement, caseMaterial: r.caseMaterial,
    caseSize: r.caseSize, dialColor: r.dialColor, strapMaterial: r.strapMaterial,
    strapColor: r.strapColor, waterResistance: r.waterResistance, glass: r.glass,
    warranty: r.warranty, caseFinish: r.caseFinish, tags: splitList(r.tags),
    featured: truthy(r.featured), bestseller: truthy(r.bestseller),
    newArrival: truthy(r.newArrival), limited: truthy(r.limited),
    seoTitle: r.seoTitle, seoDescription: r.seoDescription,
    images: imageUrls.map((url) => ({ url, alt: r.name || '' })),
  });
}

export const importProducts = h(async (req, res) => {
  await connectDB();
  const payload = req.body || {};
  const dryRun = payload.dryRun === true;
  let records;
  if (typeof payload.csv === 'string') {
    if (payload.csv.length > 2000000) throw bad('CSV file is too large (2 MB limit)');
    const parsed = parseCSV(payload.csv);
    if (!parsed.headers.length) throw bad('That file has no header row. Expected columns like name, sku, price…');
    const missing = ['name', 'sku', 'price'].filter((c) => !parsed.headers.includes(c));
    if (missing.length) throw bad(`CSV is missing required column(s): ${missing.join(', ')}`);
    records = parsed.records;
  } else if (Array.isArray(payload.rows)) {
    records = payload.rows.map((data, i) => ({ line: i + 2, data }));
  } else throw bad('Send the CSV text as { csv } (optionally with dryRun: true)');
  if (!records.length) throw bad('No data rows found in that CSV');
  if (records.length > 500) throw bad(`Import is limited to 500 rows at a time (got ${records.length})`);

  const report = [];
  const seenSku = new Map(); const seenSlug = new Map();
  let created = 0; let updated = 0; let failed = 0;
  for (const { line, data: r } of records) {
    try {
      const data = rowToProduct(r || {});
      validateProduct(data);
      if (seenSku.has(data.sku)) throw bad(`SKU “${data.sku}” is repeated in this file (first on row ${seenSku.get(data.sku)})`);
      if (seenSlug.has(data.slug)) throw bad(`Slug “${data.slug}” is repeated in this file (first on row ${seenSlug.get(data.slug)})`);
      seenSku.set(data.sku, line); seenSlug.set(data.slug, line);
      const [bySku, bySlug] = await Promise.all([
        Product.findOne({ sku: data.sku }),
        Product.findOne({ slug: data.slug }).select('sku name').lean(),
      ]);
      if (bySlug && bySlug.sku !== data.sku) {
        throw bad(`Slug “${data.slug}” already belongs to “${bySlug.name}” (${bySlug.sku})`);
      }
      if (bySku) {
        if (!dryRun) {
          const stockBefore = bySku.stock ?? 0;
          Object.assign(bySku, data);
          await bySku.save();
          if (data.stock !== stockBefore) {
            await InventoryTx.create({
              productId: bySku._id, productName: bySku.name, sku: bySku.sku,
              change: data.stock - stockBefore, stockAfter: data.stock,
              reason: 'CSV import', by: req.user.email,
            }).catch(() => {});
          }
        }
        updated++;
        report.push({ line, sku: data.sku, name: data.name, action: dryRun ? 'would-update' : 'updated' });
      } else {
        if (!dryRun) await Product.create(data);
        created++;
        report.push({ line, sku: data.sku, name: data.name, action: dryRun ? 'would-create' : 'created' });
      }
    } catch (e) {
      failed++;
      report.push({
        line, sku: String(r?.sku || '').trim().toUpperCase(), name: String(r?.name || ''),
        action: 'error',
        error: e.code === 11000 ? 'Duplicate SKU or slug in the catalogue' : e.message,
      });
    }
  }
  if (!dryRun) {
    await logActivity(req.user, 'import', 'Product', '',
      `${created} created, ${updated} updated, ${failed} failed of ${records.length} rows`);
  }
  const errors = report.filter((x) => x.action === 'error').map((x) => `Row ${x.line}: ${x.error}`);
  return send(res, {
    dryRun, total: records.length, created, updated, failed, report, errors,
    message: dryRun
      ? `Checked ${records.length} row(s): ${created} new, ${updated} update(s)${failed ? `, ${failed} with errors` : ''}. Nothing was saved yet.`
      : `Imported: ${created} created, ${updated} updated${failed ? `, ${failed} row(s) failed` : ''}`,
  });
});

/* ---------------- questions / reviews moderation ------------------------ */

export const patchQuestion = h(async (req, res) => {
  await connectDB();
  const b = req.body || {};
  const q = await Question.findById(req.params.id);
  if (!q) throw bad('Question not found', 404);
  if (b.answer != null) {
    if (!String(b.answer).trim()) throw bad('Answer cannot be empty');
    q.answer = str(b.answer, 5000); q.answeredBy = req.user.name; q.status = 'answered';
  }
  if (b.status && ['pending', 'answered', 'hidden'].includes(b.status)) q.status = b.status;
  await q.save();
  if (q.userId && b.answer) {
    await notify(q.userId, 'Your question was answered', q.question,
      q.productSlug ? `/products/${q.productSlug}` : '/account');
  }
  await logActivity(req.user, 'question-update', 'Question', req.params.id, q.status);
  return send(res, { question: ser(q), message: b.answer ? 'Answer published' : 'Question updated' });
});

export const deleteQuestion = h(async (req, res) => {
  await connectDB();
  const doc = await Question.findByIdAndDelete(req.params.id);
  if (!doc) throw bad('Question not found', 404);
  await logActivity(req.user, 'delete', 'Question', req.params.id, '');
  return send(res, { deleted: true, message: 'Question deleted' });
});

export const patchReview = h(async (req, res) => {
  await connectDB();
  const b = req.body || {};
  const doc = await Review.findById(req.params.id);
  if (!doc) throw bad('Review not found', 404);
  const changes = [];
  if (b.status !== undefined) {
    if (!['pending', 'approved', 'rejected', 'hidden'].includes(b.status)) throw bad('Invalid review status');
    doc.status = b.status;
    changes.push(`status=${b.status}`);
    if (b.status !== 'approved' && doc.featured) {
      doc.featured = false; doc.featuredAt = undefined;
      changes.push('unfeatured (not approved)');
    }
  }
  if (b.featured !== undefined) {
    if (b.featured && doc.status !== 'approved') {
      throw bad('Only an approved review can be featured as a testimonial — approve it first', 409);
    }
    doc.featured = !!b.featured;
    doc.featuredAt = b.featured ? new Date() : undefined;
    changes.push(b.featured ? 'featured' : 'unfeatured');
  }
  if (!changes.length) throw bad('Nothing to change');
  doc.moderatedBy = req.user.email; doc.moderatedAt = new Date();
  await doc.save();
  await logActivity(req.user, 'review-moderate', 'Review', req.params.id,
    `${doc.productSlug || ''} · ${changes.join(', ')}`);
  const message = doc.featured ? 'Featured as a homepage testimonial'
    : doc.status === 'hidden' ? 'Review hidden from the storefront'
      : `Review ${doc.status}`;
  return send(res, { review: ser(doc), message });
});

export const deleteReview = h(async (req, res) => {
  await connectDB();
  const doc = await Review.findByIdAndDelete(req.params.id);
  if (!doc) throw bad('Review not found', 404);
  await logActivity(req.user, 'delete', 'Review', req.params.id, '');
  return send(res, { deleted: true, message: 'Review deleted' });
});

export const listTestimonials = h(async (req, res) => {
  await connectDB();
  const { page, limit, q, params } = paging(req);
  const filter = {};
  const f = params.get('filter') || 'all';
  if (f === 'featured') { filter.featured = true; filter.status = 'approved'; }
  else if (['approved', 'pending', 'hidden', 'rejected'].includes(f)) filter.status = f;
  if (q) {
    const rx = { $regex: escRx(q), $options: 'i' };
    filter.$or = [{ authorName: rx }, { title: rx }, { body: rx }, { productSlug: rx }];
  }
  const [rows, total, counts] = await Promise.all([
    Review.find(filter).sort({ featured: -1, featuredAt: -1, createdAt: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    Review.countDocuments(filter),
    Review.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
  ]);
  const featured = await Review.countDocuments({ status: 'approved', featured: true });
  return send(res, {
    rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)),
    counts: { ...Object.fromEntries(counts.map((c) => [c._id, c.count])), featured },
  });
});

/* ---------------- reports ------------------------------------------------ */

const reportCsvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const reportCsv = (rows) => `\ufeff${rows.map((r) => r.map(reportCsvEsc).join(',')).join('\n')}`;

export const reports = h(async (req, res) => {
  await connectDB();
  const { params } = paging(req);
  const range = params.get('range') || '30';
  const days = { 7: 7, 30: 30, 90: 90 }[range];
  const since = days ? new Date(Date.now() - days * 86400000) : null;
  const filter = since ? { createdAt: { $gte: since } } : {};

  const dailySales = (orders) => {
    const byDay = new Map();
    for (const o of orders) {
      const day = new Date(o.createdAt).toISOString().slice(0, 10);
      const r = byDay.get(day)
        || { day, orders: 0, revenue: 0, discounts: 0, shipping: 0, cancelled: 0, cod: 0, online: 0 };
      r.orders++;
      if (['cancelled', 'refunded'].includes(o.status)) r.cancelled++;
      else { r.revenue += o.total || 0; r.discounts += o.discount || 0; r.shipping += o.shippingFee || 0; }
      if (o.paymentMethod === 'cod') r.cod++; else r.online++;
      byDay.set(day, r);
    }
    return [...byDay.values()].sort((a, b) => b.day.localeCompare(a.day));
  };

  if (params.get('format') === 'csv') {
    const type = params.get('type') || 'sales';
    let rows;
    if (type === 'orders') {
      const orders = await Order.find(filter).sort({ createdAt: -1 }).lean();
      rows = [
        ['order_number', 'date', 'customer', 'email', 'phone', 'city', 'items', 'subtotal', 'discount', 'shipping_fee', 'total', 'coupon', 'shipping_method', 'payment_method', 'payment_status', 'status'],
        ...orders.map((o) => [
          o.orderNumber, new Date(o.createdAt).toISOString(), o.customer?.name, o.customer?.email,
          o.customer?.phone, o.shippingAddress?.city,
          (o.items || []).map((i) => `${i.name} x${i.qty}`).join('; '),
          o.subtotal, o.discount, o.shippingFee, o.total, o.couponCode || '',
          o.shippingMethod, o.paymentMethod, o.paymentStatus, o.status,
        ]),
      ];
    } else if (type === 'customers') {
      const [users, stats] = await Promise.all([
        User.find({ role: 'customer' })
          .select('name email phone status emailVerified marketingConsent createdAt')
          .sort({ createdAt: -1 }).lean(),
        Order.aggregate([
          { $match: { status: { $nin: ['cancelled', 'refunded'] } } },
          { $group: { _id: '$userId', orders: { $sum: 1 }, spent: { $sum: '$total' } } },
        ]),
      ]);
      const map = new Map(stats.map((s) => [String(s._id), s]));
      rows = [
        ['name', 'email', 'phone', 'status', 'email_verified', 'marketing_consent', 'orders', 'total_spent', 'joined'],
        ...users.map((u) => {
          const s = map.get(String(u._id)) || { orders: 0, spent: 0 };
          return [u.name, u.email, u.phone || '', u.status || 'active',
            u.emailVerified ? 'yes' : 'no', u.marketingConsent ? 'yes' : 'no',
            s.orders, s.spent, new Date(u.createdAt).toISOString()];
        }),
      ];
    } else if (type === 'inventory') {
      const products = await Product.find().sort({ stock: 1 })
        .select('name sku slug price salePrice stock lowStockThreshold status collectionSlug soldCount')
        .lean();
      rows = [
        ['product', 'sku', 'slug', 'collection', 'price', 'sale_price', 'stock', 'low_stock_threshold', 'sold', 'status'],
        ...products.map((p) => [p.name, p.sku, p.slug, p.collectionSlug || '', p.price,
          p.salePrice ?? '', p.stock, p.lowStockThreshold, p.soldCount || 0, p.status]),
      ];
    } else if (type === 'sales') {
      const orders = await Order.find(filter)
        .select('total status paymentMethod discount shippingFee createdAt').lean();
      rows = [
        ['day', 'orders', 'revenue', 'discounts', 'shipping', 'cancelled', 'cod_orders', 'online_orders'],
        ...dailySales(orders).map((r) => [r.day, r.orders, r.revenue, r.discounts,
          r.shipping, r.cancelled, r.cod, r.online]),
      ];
    } else {
      throw bad(`Unknown report type "${type}"`);
    }
    await logActivity(req.user, 'report-export', 'Report', type, `${rows.length - 1} row(s), range ${range}`);
    res.set({
      'Content-Type': 'text/csv;charset=utf-8',
      'Content-Disposition': `attachment; filename="aureve-${type}-report-${range}.csv"`,
    });
    return res.send(reportCsv(rows));
  }

  const orders = await Order.find(filter)
    .select('total status paymentMethod discount shippingFee createdAt').lean();
  const rows = dailySales(orders);
  const totals = rows.reduce((t, r) => ({
    orders: t.orders + r.orders, revenue: t.revenue + r.revenue,
    discounts: t.discounts + r.discounts, shipping: t.shipping + r.shipping,
    cancelled: t.cancelled + r.cancelled,
  }), { orders: 0, revenue: 0, discounts: 0, shipping: 0, cancelled: 0 });
  return send(res, { range, rows, totals });
});

/* ---------------- security ----------------------------------------------- */

export const security = h(async (req, res) => {
  let mongo = false;
  try { await connectDB(); mongo = mongoose.connection.readyState === 1; } catch { mongo = false; }
  return send(res, {
    session: {
      name: req.user.name, email: req.user.email, role: req.user.role,
      lastLoginAt: req.user.lastLoginAt || null,
    },
    integrations: {
      mongo,
      mongoUriConfigured: !!process.env.MONGODB_URI,
      brevoEmail: !!process.env.BREVO_API_KEY,
      resendEmail: !!process.env.RESEND_API_KEY,
      emailConfigured: !!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY),
      cloudinary: !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY
        && process.env.CLOUDINARY_API_SECRET),
      onlinePayments: !!(process.env.PAYMENT_PROVIDER_KEY || process.env.STRIPE_SECRET_KEY
        || process.env.PAYFAST_MERCHANT_ID),
      googleAuth: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      sessionSecret: !!(process.env.SESSION_SECRET || process.env.AUTH_SECRET),
    },
  });
});

const EXPORT_MODELS = {
  Category, Collection, Product, Order, Coupon, Review, Question,
  CustomizerOption, Banner, Page, BlogPost, Newsletter, ContactMessage,
  StoreSettings, Campaign, Media, InventoryTx,
};

export const securityExport = h(async (req, res) => {
  await connectDB();
  const data = {}; const counts = {};
  for (const [name, Model] of Object.entries(EXPORT_MODELS)) {
    const rows = await Model.find().lean();
    counts[name] = rows.length;
    data[name] = rows;
  }
  counts.User = await User.countDocuments();
  counts.Cart = await Cart.countDocuments();
  counts.Wishlist = await Wishlist.countDocuments();
  counts.AnalyticsEvent = await AnalyticsEvent.countDocuments();
  await logActivity(req.user, 'backup-export', 'Security', '',
    Object.entries(counts).map(([k, v]) => `${k}:${v}`).join(' '));
  const payload = {
    exportedAt: new Date().toISOString(), exportedBy: req.user.email,
    note: 'Business data export. User password hashes, carts, wishlists and raw analytics are counted but not included.',
    counts, data,
  };
  res.set({
    'Content-Type': 'application/json',
    'Content-Disposition': `attachment; filename="aureve-backup-${new Date().toISOString().slice(0, 10)}.json"`,
  });
  return res.send(JSON.stringify(payload, null, 2));
});

/* ---------------- settings (per-key permission, as in Next) --------------
   Route is mounted WITHOUT requireAdmin; each key is guarded here by the
   permission that owns its module, with requireAdmin's exact messages. */

const SETTINGS_KEY_PERM = {
  store: 'settings', seo: 'settings', maintenance: 'settings',
  customizer: 'settings', emailTemplates: 'settings', social: 'settings',
  shipping: 'shipping', homepage: 'content', announcement: 'content',
};

function assertPerm(req, perm) {
  if (!req.user) throw bad('Please sign in', 401);
  if (!isStaff(req.user.role)) throw bad('Admin access required', 403);
  if (perm && !hasPermission(req.user.role, perm)) {
    throw bad(`Your role (${req.user.role.replace('_', ' ')}) cannot access ${perm}`, 403);
  }
}

async function getAllSettings() {
  await connectDB();
  const rows = await StoreSettings.find().lean();
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

const nonNeg = (v, label) => {
  const n = Number(v);
  if (v === '' || v == null || Number.isNaN(n) || n < 0) throw bad(`${label} must be a number of 0 or more`);
  return n;
};

function cleanSettingsValue(key, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw bad('Settings value must be an object');
  }
  if (key === 'shipping') {
    return {
      ...value,
      standardFee: nonNeg(value.standardFee ?? 0, 'Standard fee'),
      expressFee: nonNeg(value.expressFee ?? 0, 'Express fee'),
      freeAbove: value.freeAbove === '' || value.freeAbove == null
        ? null : nonNeg(value.freeAbove, 'Free-shipping threshold'),
    };
  }
  if (key === 'homepage') {
    const out = { ...value };
    for (const [section] of HOMEPAGE_SECTIONS) {
      if (out[section] !== undefined) out[section] = !!out[section];
    }
    if (out.sectionOrder !== undefined) {
      const valid = new Set(HOMEPAGE_SECTIONS.map(([s]) => s));
      if (!Array.isArray(out.sectionOrder) || out.sectionOrder.some((s) => !valid.has(s))) {
        throw bad('Section order contains an unknown homepage section');
      }
      out.sectionOrder = [...new Set(out.sectionOrder)];
    }
    for (const k of ['featuredProductSlugs', 'featuredCollectionSlugs']) {
      if (out[k] !== undefined) {
        if (!Array.isArray(out[k])) throw bad(`${k} must be a list`);
        out[k] = [...new Set(out[k].map((s) => String(s).trim()).filter(Boolean))].slice(0, 24);
      }
    }
    delete out.sections;
    return out;
  }
  if (key === 'announcement') {
    return { text: String(value.text || '').trim().slice(0, 300), visible: value.visible !== false };
  }
  return value;
}

export const getSettings = h(async (req, res) => {
  const key = req.query.key;
  if (key) {
    if (!SETTINGS_KEY_PERM[key]) throw bad(`Unknown settings key "${key}"`);
    assertPerm(req, SETTINGS_KEY_PERM[key]);
    const settings = await getAllSettings();
    return send(res, { key, value: settings[key] ?? null });
  }
  assertPerm(req, 'settings');
  return send(res, { settings: await getAllSettings() });
});

export const patchSettings = h(async (req, res) => {
  const b = req.body || {};
  const entries = b.settings && typeof b.settings === 'object' ? Object.entries(b.settings)
    : b.key ? [[b.key, b.value]] : [];
  if (!entries.length) throw bad('Nothing to save');
  for (const [key] of entries) {
    if (!SETTINGS_KEY_PERM[key]) throw bad(`Unknown settings key "${key}"`);
  }
  for (const perm of [...new Set(entries.map(([k]) => SETTINGS_KEY_PERM[k]))]) {
    assertPerm(req, perm);
  }
  await connectDB();
  for (const [key, value] of entries) {
    await StoreSettings.findOneAndUpdate(
      { key }, { value: cleanSettingsValue(key, value) }, { upsert: true },
    );
  }
  await logActivity(req.user, 'settings-update', 'StoreSettings', '',
    entries.map(([k]) => k).join(', '));
  const all = await getAllSettings();
  const saved = Object.fromEntries(entries.map(([k]) => [k, all[k]]));
  return send(res, { settings: saved, message: 'Settings saved' });
});

/* ---------------- staff --------------------------------------------------- */

const STAFF_ROLES_LIST = ['super_admin', 'admin', 'manager', 'product_manager', 'order_manager', 'support'];
const ELEVATED = ['super_admin', 'admin', 'manager'];

const staffSafe = (doc) => {
  const {
    passwordHash, verifyTokenHash, verifyCodeHash, resetTokenHash,
    pendingEmailCodeHash, ...safe
  } = doc.toObject ? doc.toObject() : doc;
  return safe;
};

export const listStaff = h(async (_req, res) => {
  await connectDB();
  const rows = await User.find({ role: { $in: STAFF_ROLES_LIST } })
    .select('name email phone role status emailVerified lastLoginAt tokenVersion createdAt updatedAt')
    .sort({ createdAt: 1 }).lean();
  return send(res, { rows: ser(rows), total: rows.length });
});

export const createStaff = h(async (req, res) => {
  await connectDB();
  const b = req.body || {};
  const name = str(b.name); const email = str(b.email)?.toLowerCase(); const role = str(b.role);
  if (!name || !email) throw bad('Name and email are required');
  const check = await validateEmailAddress(email);
  if (!check.ok) throw bad(check.error);
  if (!STAFF_ROLES_LIST.includes(role)) throw bad('Choose a valid staff role');
  if (ELEVATED.includes(role) && req.user.role !== 'super_admin') {
    throw bad('Only a super admin can create admin or manager accounts', 403);
  }
  if (!b.password || String(b.password).length < 8) throw bad('Password must be at least 8 characters');
  if (await User.exists({ email })) throw bad(`Email “${email}” is already registered`, 409);
  const doc = await User.create({
    name, email, role, passwordHash: await hashPassword(String(b.password)),
    emailVerified: true, status: 'active',
  });
  await logActivity(req.user, 'create', 'Staff', doc._id, `${email} (${role})`);
  return send(res, { user: ser(staffSafe(doc)), message: `Staff account created for ${email}` }, 201);
});

async function guardLastSuperAdmin(target, nextRole, nextStatus) {
  if (target.role !== 'super_admin') return;
  const losing = (nextRole && nextRole !== 'super_admin') || nextStatus === 'suspended';
  if (!losing) return;
  const count = await User.countDocuments({ role: 'super_admin', status: 'active' });
  if (count <= 1) throw bad('This is the last active super admin — promote another super admin first', 409);
}

export const patchStaff = h(async (req, res) => {
  await connectDB();
  const { id } = req.params;
  const target = await User.findById(id);
  if (!target || !STAFF_ROLES_LIST.includes(target.role)) throw bad('Staff member not found', 404);
  const b = req.body || {};
  const role = str(b.role); const status = str(b.status);
  if (role && !STAFF_ROLES_LIST.includes(role)) throw bad('Choose a valid staff role');
  if (status && !['active', 'suspended'].includes(status)) throw bad('Invalid status');
  if (String(req.user._id) === id && ((role && role !== req.user.role) || status === 'suspended')) {
    throw bad('You cannot demote or suspend your own account', 409);
  }
  if ((ELEVATED.includes(role) || ELEVATED.includes(target.role))
    && req.user.role !== 'super_admin' && String(req.user._id) !== id) {
    throw bad('Only a super admin can change admin or manager accounts', 403);
  }
  if (ELEVATED.includes(role) && req.user.role !== 'super_admin') {
    throw bad('Only a super admin can grant admin or manager roles', 403);
  }
  await guardLastSuperAdmin(target, role, status);
  if (role) target.role = role;
  if (status) target.status = status;
  if (b.name) target.name = str(b.name);
  if (b.password) {
    if (String(b.password).length < 8) throw bad('Password must be at least 8 characters');
    target.passwordHash = await hashPassword(String(b.password));
  }
  if (role || status === 'suspended' || b.password) {
    target.tokenVersion = (target.tokenVersion || 0) + 1;
  }
  await target.save();
  await logActivity(req.user, 'staff-update', 'Staff', id, `${target.email} → ${target.role}/${target.status}`);
  return send(res, { user: ser(staffSafe(target)), message: 'Staff member updated' });
});

export const deleteStaff = h(async (req, res) => {
  await connectDB();
  const { id } = req.params;
  if (String(req.user._id) === id) throw bad('You cannot delete your own account', 409);
  const target = await User.findById(id);
  if (!target || !STAFF_ROLES_LIST.includes(target.role)) throw bad('Staff member not found', 404);
  if (ELEVATED.includes(target.role) && req.user.role !== 'super_admin') {
    throw bad('Only a super admin can remove an admin or manager account', 403);
  }
  await guardLastSuperAdmin(target, 'customer', 'suspended');
  await target.deleteOne();
  await logActivity(req.user, 'delete', 'Staff', id, target.email);
  return send(res, { deleted: true, message: 'Staff member removed' });
});

/* ---------------- support -------------------------------------------------- */

export const listSupport = h(async (req, res) => {
  await connectDB();
  const { page, limit, q, params } = paging(req);
  const filter = {};
  if (params.get('status')) filter.status = params.get('status');
  if (q) {
    const rx = { $regex: escRx(q), $options: 'i' };
    filter.$or = [{ name: rx }, { email: rx }, { subject: rx }, { orderNumber: rx }];
  }
  const [rows, total, staff] = await Promise.all([
    ContactMessage.find(filter).sort({ createdAt: -1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    ContactMessage.countDocuments(filter),
    User.find({ role: { $ne: 'customer' }, status: 'active' }).select('name email role').lean(),
  ]);
  return send(res, {
    rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)),
    staff: ser(staff),
  });
});

export const getSupport = h(async (req, res) => {
  await connectDB();
  const doc = await ContactMessage.findById(req.params.id).lean();
  if (!doc) throw bad('Message not found', 404);
  return send(res, { row: ser(doc) });
});

export const patchSupport = h(async (req, res) => {
  await connectDB();
  const msg = await ContactMessage.findById(req.params.id);
  if (!msg) throw bad('Message not found', 404);
  const b = req.body || {};
  let message = 'Message updated';
  if (b.assignedTo != null) {
    msg.assignedTo = str(b.assignedTo);
    if (msg.status === 'new') msg.status = 'assigned';
    message = `Assigned to ${msg.assignedTo}`;
  }
  if (b.reply != null) {
    if (!String(b.reply).trim()) throw bad('Reply cannot be empty');
    msg.reply = str(b.reply, 10000); msg.status = 'replied';
    let emailNote = ' No email address on the message.';
    if (msg.email) {
      const r = await sendEmail({
        to: msg.email, template: 'support_reply',
        subject: `Re: ${msg.subject || 'Your message to AUREVÉ'}`,
        html: emailShell('A reply from AUREVÉ', `<p>${esc(msg.reply).replace(/\n/g, '<br/>')}</p>`),
      });
      emailNote = r.sent
        ? ' Reply emailed to the customer.'
        : ' Reply saved, but email was not sent (email service not configured or failed — see email log).';
    }
    message = 'Reply saved.' + emailNote;
  }
  if (b.status && ['new', 'assigned', 'replied', 'resolved', 'archived'].includes(b.status)) {
    msg.status = b.status; message = `Message ${b.status}`;
  }
  await msg.save();
  await logActivity(req.user, 'support-update', 'ContactMessage', req.params.id, msg.status);
  return send(res, { row: ser(msg), message });
});

export const deleteSupport = h(async (req, res) => {
  await connectDB();
  const doc = await ContactMessage.findByIdAndDelete(req.params.id);
  if (!doc) throw bad('Message not found', 404);
  await logActivity(req.user, 'delete', 'ContactMessage', req.params.id, doc.subject || '');
  return send(res, { deleted: true, message: 'Message deleted' });
});

/* ---------------- wishlists ------------------------------------------------ */

export const wishlistAnalytics = h(async (_req, res) => {
  await connectDB();
  const [total, withItems, accountLists, guestLists, top] = await Promise.all([
    Wishlist.countDocuments(),
    Wishlist.countDocuments({ 'productIds.0': { $exists: true } }),
    Wishlist.countDocuments({ userId: { $exists: true, $ne: null } }),
    Wishlist.countDocuments({ guestId: { $exists: true, $ne: null } }),
    Wishlist.aggregate([
      { $unwind: '$productIds' },
      { $group: { _id: '$productIds', wishlists: { $sum: 1 } } },
      { $sort: { wishlists: -1 } }, { $limit: 20 },
    ]),
  ]);
  const totalItems = top.length
    ? (await Wishlist.aggregate([{ $unwind: '$productIds' }, { $count: 'n' }]))[0]?.n || 0 : 0;
  const products = await Product.find({ _id: { $in: top.map((t) => t._id) } })
    .select('name slug sku price salePrice stock status images soldCount').lean();
  const byId = Object.fromEntries(products.map((p) => [String(p._id), p]));
  return send(res, {
    total, withItems, accountLists, guestLists, totalItems,
    avgItems: withItems ? Math.round((totalItems / withItems) * 10) / 10 : 0,
    top: ser(top.map((t) => ({ wishlists: t.wishlists, product: byId[String(t._id)] || null }))
      .filter((t) => t.product)),
  });
});

export const listWishlists = h(async (req, res) => {
  await connectDB();
  const { page, limit, q } = paging(req);
  const [total, withItems, accountLists, guestLists, top, itemAgg] = await Promise.all([
    Wishlist.countDocuments(),
    Wishlist.countDocuments({ 'productIds.0': { $exists: true } }),
    Wishlist.countDocuments({ userId: { $exists: true, $ne: null } }),
    Wishlist.countDocuments({
      guestId: { $exists: true, $ne: null },
      $or: [{ userId: null }, { userId: { $exists: false } }],
    }),
    Wishlist.aggregate([
      { $unwind: '$productIds' },
      { $group: { _id: '$productIds', wishlists: { $sum: 1 } } },
      { $sort: { wishlists: -1 } }, { $limit: 20 },
    ]),
    Wishlist.aggregate([{ $unwind: '$productIds' }, { $count: 'n' }]),
  ]);
  const totalItems = itemAgg[0]?.n || 0;
  const lists = await Wishlist.find({ 'productIds.0': { $exists: true } })
    .sort({ updatedAt: -1 }).limit(500).lean();
  const productIds = [...new Set(lists.flatMap((l) => (l.productIds || []).map(String)))];
  const userIds = [...new Set(lists.map((l) => l.userId && String(l.userId)).filter(Boolean))];
  const [products, users] = await Promise.all([
    Product.find({ _id: { $in: productIds } })
      .select('name slug sku price salePrice stock status images').lean(),
    User.find({ _id: { $in: userIds } }).select('name email status').lean(),
  ]);
  const pById = Object.fromEntries(products.map((p) => [String(p._id), p]));
  const uById = Object.fromEntries(users.map((u) => [String(u._id), u]));
  const countByProduct = Object.fromEntries(top.map((t) => [String(t._id), t.wishlists]));
  let records = lists.flatMap((l) => (l.productIds || []).map((pid) => {
    const p = pById[String(pid)] || null;
    const u = l.userId ? uById[String(l.userId)] || null : null;
    return {
      id: `${l._id}:${pid}`,
      wishlistId: String(l._id),
      product: p ? {
        id: String(p._id), name: p.name, slug: p.slug, sku: p.sku,
        price: p.salePrice && p.salePrice < p.price ? p.salePrice : p.price,
        stock: p.stock, status: p.status, image: p.images?.[0]?.url || '',
        wishlists: countByProduct[String(pid)] || 1,
      } : null,
      owner: u
        ? { type: 'account', id: String(u._id), name: u.name, email: u.email, status: u.status }
        : { type: 'guest', name: 'Guest', email: '' },
      itemCount: (l.productIds || []).length,
      createdAt: l.createdAt, updatedAt: l.updatedAt,
    };
  })).filter((r) => r.product);
  if (q) {
    const needle = q.toLowerCase();
    records = records.filter((r) => [r.product.name, r.product.sku, r.product.slug,
      r.owner.name, r.owner.email].join(' ').toLowerCase().includes(needle));
  }
  const totalRecords = records.length;
  const rows = records.slice((page - 1) * limit, page * limit);
  const topProducts = top.map((t) => {
    const p = pById[String(t._id)];
    return p ? {
      wishlists: t.wishlists,
      product: {
        id: String(p._id), name: p.name, slug: p.slug, sku: p.sku,
        price: p.salePrice && p.salePrice < p.price ? p.salePrice : p.price,
        stock: p.stock, status: p.status, image: p.images?.[0]?.url || '',
      },
    } : null;
  }).filter(Boolean);
  return send(res, {
    rows: ser(rows), total: totalRecords, page,
    pages: Math.max(1, Math.ceil(totalRecords / limit)),
    stats: {
      total, withItems, accountLists, guestLists, totalItems,
      avgItems: withItems ? Math.round((totalItems / withItems) * 10) / 10 : 0,
      distinctProducts: top.length,
    },
    top: ser(topProducts),
  });
});

/* ---------------- fuller list endpoints ----------------------------------
   The Express core already has GET /users, /orders, /products with thinner
   shapes. These mirror Next exactly (rows/stats/capabilities/soldQty…)
   and ALSO alias the core keys (users/orders/products) so either consumer
   works. Whichever router the integrator mounts first serves these paths;
   mounting adminExtra first gives full Next parity. */

const USER_SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  orders: { orderCount: -1, createdAt: -1 },
  spending: { totalSpent: -1, createdAt: -1 },
  last_login: { lastLoginAt: -1, createdAt: -1 },
};

async function usersOverviewStats() {
  const now = Date.now();
  const weekAgo = new Date(now - 7 * 86400000);
  const todayStart = karachiDayStart(new Date(now));
  const base = { role: 'customer', status: { $ne: 'deleted' } };
  const [total, active, suspended, pending, verified, new7d, recentlyActive, today, deleted] =
    await Promise.all([
      User.countDocuments(base),
      User.countDocuments({ ...base, status: 'active' }),
      User.countDocuments({ ...base, status: 'suspended' }),
      User.countDocuments({ ...base, status: 'pending' }),
      User.countDocuments({ ...base, emailVerified: true }),
      User.countDocuments({ ...base, createdAt: { $gte: weekAgo } }),
      User.countDocuments({ ...base, lastLoginAt: { $gte: weekAgo } }),
      User.countDocuments({ ...base, createdAt: { $gte: todayStart } }),
      User.countDocuments({ role: 'customer', status: 'deleted' }),
    ]);
  return {
    total, active, suspended, pending, deleted,
    verified, unverified: total - verified,
    newRegistrations7d: new7d, recentlyActive7d: recentlyActive,
    registeredToday: today,
  };
}

export const listUsersFull = h(async (req, res) => {
  await connectDB();
  const { page, limit, params } = paging(req);
  const q = (params.get('q') || params.get('search') || '').trim();
  const match = { role: 'customer' };
  const status = params.get('status');
  if (status && ['pending', 'active', 'suspended', 'deleted'].includes(status)) match.status = status;
  else match.status = { $ne: 'deleted' };
  const verified = params.get('verified');
  if (verified === 'true') match.emailVerified = true;
  if (verified === 'false') match.emailVerified = { $ne: true };
  const from = params.get('from'); const to = params.get('to');
  if (from || to) {
    match.createdAt = {};
    if (from && !Number.isNaN(Date.parse(from))) match.createdAt.$gte = new Date(from);
    if (to && !Number.isNaN(Date.parse(to))) {
      const end = new Date(to); end.setUTCHours(23, 59, 59, 999);
      match.createdAt.$lte = end;
    }
    if (!Object.keys(match.createdAt).length) delete match.createdAt;
  }
  if (q) {
    const rx = { $regex: escRx(q), $options: 'i' };
    match.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const segment = params.get('segment');
  const sort = USER_SORTS[params.get('sort')] || USER_SORTS.newest;
  const project = Object.fromEntries(SAFE_USER_FIELDS.map((f) => [f, 1]));
  const pipeline = [
    { $match: match },
    {
      $lookup: {
        from: 'orders', localField: '_id', foreignField: 'userId', as: '_ord',
        pipeline: [{
          $group: {
            _id: null,
            orderCount: { $sum: 1 },
            totalSpent: {
              $sum: { $cond: [{ $in: ['$status', ['cancelled', 'refunded']] }, 0, { $ifNull: ['$total', 0] }] },
            },
            lastOrderAt: { $max: '$createdAt' },
          },
        }],
      },
    },
    {
      $addFields: {
        orderCount: { $ifNull: [{ $arrayElemAt: ['$_ord.orderCount', 0] }, 0] },
        totalSpent: { $ifNull: [{ $arrayElemAt: ['$_ord.totalSpent', 0] }, 0] },
        lastOrderAt: { $ifNull: [{ $arrayElemAt: ['$_ord.lastOrderAt', 0] }, null] },
      },
    },
  ];
  if (segment === 'repeat') pipeline.push({ $match: { orderCount: { $gte: 2 } } });
  if (segment === 'no_orders') pipeline.push({ $match: { orderCount: 0 } });
  if (segment === 'high_value') pipeline.push({ $match: { totalSpent: { $gte: 500000 } } });
  pipeline.push(
    { $sort: sort },
    {
      $facet: {
        rows: [
          { $skip: (page - 1) * limit }, { $limit: limit },
          { $project: { ...project, orderCount: 1, totalSpent: 1, lastOrderAt: 1 } },
        ],
        total: [{ $count: 'n' }],
      },
    },
  );
  const [agg, stats] = await Promise.all([User.aggregate(pipeline), usersOverviewStats()]);
  const rows = agg[0]?.rows || [];
  const total = agg[0]?.total?.[0]?.n || 0;
  return send(res, {
    rows: ser(rows), users: ser(rows), total, page, limit,
    pages: Math.max(1, Math.ceil(total / limit)), stats,
    capabilities: {
      edit: canUserAction(req.user.role, 'edit'),
      suspend: canUserAction(req.user.role, 'suspend'),
      delete: canUserAction(req.user.role, 'delete'),
      export: canUserAction(req.user.role, 'export'),
      markVerified: canUserAction(req.user.role, 'mark_verified'),
    },
  });
});

export const listOrdersFull = h(async (req, res) => {
  await connectDB();
  const { page, limit, q, params } = paging(req);
  const filter = {};
  if (params.get('status')) filter.status = params.get('status');
  if (params.get('payment')) filter.paymentStatus = params.get('payment');
  if (q) {
    const rx = { $regex: escRx(q), $options: 'i' };
    filter.$or = [
      { orderNumber: rx }, { 'customer.name': rx }, { 'customer.email': rx },
      { 'customer.phone': rx }, { trackingNumber: rx },
    ];
  }
  const [rows, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Order.countDocuments(filter),
  ]);
  return send(res, {
    rows: ser(rows), orders: ser(rows), total, page, limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

const SOLD_SORTS = {
  ...PRODUCT_SORTS,
  sold_desc: { soldQty: -1, updatedAt: -1 }, sold_asc: { soldQty: 1, updatedAt: -1 },
};

export const listProductsFull = h(async (req, res) => {
  await connectDB();
  const { page, limit, params } = paging(req);
  const filter = productFilterFromParams(params);
  const sortKey = params.get('sort') || 'updated_desc';
  const sort = SOLD_SORTS[sortKey] || SOLD_SORTS.updated_desc;
  let rows; let total;
  if (sortKey === 'sold_desc' || sortKey === 'sold_asc') {
    const [facet] = await Product.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: 'orders',
          let: { slug: '$slug' },
          pipeline: [
            {
              $match: {
                status: { $nin: ['cancelled', 'refunded'] },
                $expr: { $in: ['$$slug', { $ifNull: ['$items.slug', []] }] },
              },
            },
            { $unwind: '$items' },
            { $match: { 'items.customConfig': null, $expr: { $eq: ['$items.slug', '$$slug'] } } },
            { $group: { _id: null, soldQty: { $sum: { $ifNull: ['$items.qty', 0] } } } },
          ],
          as: '__sold',
        },
      },
      { $addFields: { soldQty: { $ifNull: [{ $arrayElemAt: ['$__sold.soldQty', 0] }, 0] } } },
      { $project: { __sold: 0 } },
      { $sort: sort },
      { $facet: { rows: [{ $skip: (page - 1) * limit }, { $limit: limit }], meta: [{ $count: 'total' }] } },
    ]);
    rows = facet.rows; total = facet.meta[0]?.total || 0;
  } else {
    [rows, total] = await Promise.all([
      Product.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);
    const sold = await soldQtyBySlug(rows.map((r) => r.slug));
    rows = rows.map((r) => ({ ...r, soldQty: sold[r.slug]?.soldQty || 0 }));
  }
  const [agg, categories, collections] = await Promise.all([
    Product.aggregate([{
      $group: {
        _id: null, total: { $sum: 1 },
        published: { $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] } },
        draft: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] } },
        archived: { $sum: { $cond: [{ $eq: ['$status', 'archived'] }, 1, 0] } },
        featured: { $sum: { $cond: ['$featured', 1, 0] } },
        outOfStock: { $sum: { $cond: [{ $lte: ['$stock', 0] }, 1, 0] } },
        lowStock: {
          $sum: {
            $cond: [{ $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 3] }] }] }, 1, 0],
          },
        },
      },
    }]),
    Category.find().sort({ sortOrder: 1, name: 1 }).select('name slug').lean(),
    Collection.find().sort({ sortOrder: 1, name: 1 }).select('name slug').lean(),
  ]);
  const stats = agg[0] || {
    total: 0, published: 0, draft: 0, archived: 0, featured: 0, outOfStock: 0, lowStock: 0,
  };
  return send(res, {
    rows: ser(rows), products: ser(rows), total, page, limit,
    pages: Math.max(1, Math.ceil(total / limit)),
    stats,
    categories: categories.map((c) => ({ name: c.name, slug: c.slug })),
    collections: collections.map((c) => ({ name: c.name, slug: c.slug })),
    canDelete: ['super_admin', 'admin'].includes(req.user.role),
    role: req.user.role,
  });
});

export const listQuestions = asyncHandler(async (req,res)=>{ await connectDB(); const questions=await Question.find({}).sort({createdAt:-1}).limit(200).lean(); res.json({questions:JSON.parse(JSON.stringify(questions)),data:{questions:JSON.parse(JSON.stringify(questions))}}); });
