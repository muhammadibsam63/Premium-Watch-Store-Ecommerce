// Admin endpoints (staff + permission gated in routes/admin.js).
// Same safeguards as the storefront admin: suspend kills sessions
// (tokenVersion++), delete anonymizes PII but preserves orders/financials,
// self/staff/super-admin targets are protected, refunds are manual-payout
// records validated against the refundable balance. No password/token
// hashes are ever returned.
import crypto from 'crypto';
import { connectDB } from '../config/db.js';
import { User, Product, Order, Refund, CustomerActivity } from '../models/index.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import { logActivity, publicUser } from '../middleware/auth.js';
import { canUserAction, isStaff, slugify, VALID_TRANSITIONS } from '../utils/utils.js';
import { recordCustomerActivity } from '../services/customerActivity.js';
import { createRefund, transitionRefund, notifyRefundCustomer, publicRefund } from '../services/refunds.js';
import { restoreStockLine } from '../services/commerce.js';

const SAFE_USER_FIELDS = '-passwordHash -verifyCodeHash -verifyTokenHash -resetTokenHash -pendingEmailCodeHash';

export const dashboard = asyncHandler(async (_req, res) => {
  await connectDB();
  const [ordersAgg, customers, verified, suspended, pending, products, published, outOfStock, lowStock, pendingOrders, recentOrders, recentUsers] =
    await Promise.all([
      Order.aggregate([{
        $group: {
          _id: null, totalOrders: { $sum: 1 },
          revenue: { $sum: { $cond: [{ $in: ['$status', ['cancelled', 'refunded']] }, 0, { $ifNull: ['$total', 0] }] } },
        },
      }]),
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({ role: 'customer', emailVerified: true }),
      User.countDocuments({ role: 'customer', status: 'suspended' }),
      User.countDocuments({ role: 'customer', status: 'pending' }),
      Product.countDocuments({}),
      Product.countDocuments({ status: 'published' }),
      Product.countDocuments({ status: 'published', stock: { $lte: 0 } }),
      Product.countDocuments({ status: 'published', stock: { $gt: 0, $lte: 3 } }),
      Order.countDocuments({ status: 'pending' }),
      Order.find({}).sort({ createdAt: -1 }).limit(10)
        .select('orderNumber customer total status paymentStatus createdAt').lean(),
      User.find({ role: 'customer' }).sort({ createdAt: -1 }).limit(10)
        .select('name email status emailVerified createdAt').lean(),
    ]);
  const agg = ordersAgg[0] || { totalOrders: 0, revenue: 0 };
  res.json({
    stats: {
      revenue: agg.revenue, totalOrders: agg.totalOrders, pendingOrders,
      customers, verifiedCustomers: verified, suspendedCustomers: suspended,
      pendingCustomers: pending, products, publishedProducts: published,
      outOfStock, lowStock,
    },
    recentOrders, recentUsers,
  });
});

// ---- Users ----
export const listUsers = asyncHandler(async (req, res) => {
  await connectDB();
  const q = req.query;
  const filter = { role: 'customer' };
  if (q.status) filter.status = q.status;
  if (q.verified === 'true') filter.emailVerified = true;
  if (q.verified === 'false') filter.emailVerified = false;
  if (q.search) {
    const rx = new RegExp(String(q.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const limit = Math.min(200, Math.max(1, parseInt(q.limit || '50', 10) || 50));
  const page = Math.max(1, parseInt(q.page || '1', 10) || 1);
  const [users, total] = await Promise.all([
    User.find(filter).select(SAFE_USER_FIELDS)
      .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  // Order counts/spend per user (one aggregation, no N+1).
  const stats = await Order.aggregate([
    { $match: { userId: { $in: users.map((u) => u._id) } } },
    { $group: { _id: '$userId', orders: { $sum: 1 }, spent: { $sum: { $cond: [{ $in: ['$status', ['cancelled', 'refunded']] }, 0, '$total'] } } } },
  ]);
  const byId = Object.fromEntries(stats.map((s) => [String(s._id), s]));
  res.json({
    users: users.map((u) => ({
      ...u, totalOrders: byId[String(u._id)]?.orders || 0,
      totalSpent: byId[String(u._id)]?.spent || 0,
    })),
    total, page, limit,
  });
});

async function loadCustomerTarget(req, action) {
  if (!canUserAction(req.user.role, action)) {
    throw httpError(`Your role (${req.user.role.replace('_', ' ')}) cannot perform this user action`, 403);
  }
  const target = await User.findById(req.params.id);
  if (!target) throw httpError('User not found', 404);
  if (String(target._id) === String(req.user._id)) throw httpError('You cannot perform this action on your own account', 400);
  if (isStaff(target.role)) throw httpError('Staff accounts cannot be managed from customer actions', 400);
  return target;
}

export const getUser = asyncHandler(async (req, res) => {
  await connectDB();
  const user = await User.findById(req.params.id).select(SAFE_USER_FIELDS).lean();
  if (!user) throw httpError('User not found', 404);
  const [orders, activity] = await Promise.all([
    Order.find({ userId: user._id }).sort({ createdAt: -1 }).limit(20).lean(),
    CustomerActivity.find({ userId: user._id }).sort({ createdAt: -1 }).limit(50).lean(),
  ]);
  res.json({ user, orders, activity });
});

export const userAction = asyncHandler(async (req, res) => {
  await connectDB();
  const { action, reason, note } = req.body || {};
  const target = await loadCustomerTarget(req, action === 'note' ? 'note' : action);
  if (action === 'suspend') {
    if (target.status === 'deleted') throw httpError('Deleted accounts cannot be suspended', 409);
    target.suspendedFrom = target.status === 'pending' ? 'pending' : 'active';
    target.status = 'suspended';
    target.suspendedAt = new Date(); target.suspendedBy = req.user.email;
    target.suspensionReason = reason || '';
    target.tokenVersion = (target.tokenVersion || 0) + 1; // kill live sessions
    await target.save();
    await recordCustomerActivity({ event: 'account_suspended', user: target, actor: req.user, req });
  } else if (action === 'reactivate') {
    target.status = target.suspendedFrom || 'active'; // pending keeps verification gate
    target.suspendedAt = undefined; target.suspendedBy = undefined;
    target.suspensionReason = undefined; target.suspendedFrom = undefined;
    await target.save();
    await recordCustomerActivity({ event: 'account_reactivated', user: target, actor: req.user, req });
  } else if (action === 'delete') {
    // Anonymize PII, preserve orders/financial records, block login.
    target.name = 'Deleted customer';
    target.email = `deleted-${target._id}@deleted.aureve.invalid`;
    target.phone = ''; target.avatarUrl = undefined;
    target.status = 'deleted'; target.deletedAt = new Date(); target.deletedBy = req.user.email;
    target.passwordHash = await import('bcryptjs').then((m) =>
      m.default.hash(crypto.randomBytes(32).toString('hex'), 12));
    target.tokenVersion = (target.tokenVersion || 0) + 1;
    await target.save();
    await recordCustomerActivity({ event: 'account_deleted', user: target, actor: req.user, req });
  } else if (action === 'mark_verified') {
    target.emailVerified = true; target.emailVerifiedAt = new Date();
    target.emailVerifiedBy = req.user.email;
    if (target.status === 'pending') { target.status = 'active'; target.pendingExpiresAt = undefined; }
    await target.save();
    await recordCustomerActivity({ event: 'email_marked_verified', user: target, actor: req.user, req });
  } else if (action === 'note') {
    if (!note?.trim()) throw httpError('Note text is required', 400);
    target.adminNotes.push({ body: note.trim().slice(0, 1000), authorEmail: req.user.email, authorRole: req.user.role, at: new Date() });
    await target.save();
    await recordCustomerActivity({ event: 'admin_note_added', user: target, actor: req.user, req });
  } else {
    throw httpError('Unknown user action', 400);
  }
  await logActivity(req.user, `user.${action}`, 'User', target._id, reason || note || '');
  const safe = await User.findById(target._id).select(SAFE_USER_FIELDS).lean();
  res.json({ ok: true, user: safe });
});

// ---- Products ----
export const listAdminProducts = asyncHandler(async (req, res) => {
  await connectDB();
  const q = req.query;
  const filter = {};
  if (q.status) filter.status = q.status;
  if (q.collection) filter.collectionSlug = q.collection;
  if (q.category) filter.categorySlugs = q.category;
  if (q.search) {
    const rx = new RegExp(String(q.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { sku: rx }, { slug: rx }];
  }
  const limit = Math.min(200, Math.max(1, parseInt(q.limit || '50', 10) || 50));
  const page = Math.max(1, parseInt(q.page || '1', 10) || 1);
  const [products, total] = await Promise.all([
    Product.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);
  res.json({ products, total, page, limit });
});

const PRODUCT_FIELDS = [
  'name', 'sku', 'description', 'story', 'price', 'salePrice', 'images',
  'categorySlugs', 'collectionSlug', 'gender', 'movement', 'caseMaterial',
  'caseSize', 'dialColor', 'strapMaterial', 'strapColor', 'waterResistance',
  'glass', 'warranty', 'stock', 'lowStockThreshold', 'variants', 'featured',
  'bestseller', 'newArrival', 'limited', 'status', 'seoTitle', 'seoDescription', 'tags',
];
const pickProduct = (body) => Object.fromEntries(
  PRODUCT_FIELDS.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]),
);

export const createProduct = asyncHandler(async (req, res) => {
  await connectDB();
  const data = pickProduct(req.body || {});
  if (!data.name || !data.sku || data.price === undefined) {
    throw httpError('Name, SKU and price are required', 400);
  }
  data.slug = slugify(req.body.slug || data.name);
  const product = await Product.create(data);
  await logActivity(req.user, 'product.create', 'Product', product._id, product.name);
  res.status(201).json({ product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  await connectDB();
  const product = await Product.findByIdAndUpdate(
    req.params.id, pickProduct(req.body || {}), { new: true, runValidators: true },
  );
  if (!product) throw httpError('Product not found', 404);
  await logActivity(req.user, 'product.update', 'Product', product._id, product.name);
  res.json({ product });
});

export const duplicateProduct = asyncHandler(async (req, res) => {
  await connectDB();
  const src = await Product.findById(req.params.id).lean();
  if (!src) throw httpError('Product not found', 404);
  const { _id, createdAt, updatedAt, ...rest } = src;
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  const product = await Product.create({
    ...rest, name: `${src.name} (Copy)`, slug: `${src.slug}-copy-${suffix.toLowerCase()}`,
    sku: `${src.sku}-${suffix}`, status: 'draft', soldCount: 0, views: 0,
  });
  await logActivity(req.user, 'product.duplicate', 'Product', product._id, product.name);
  res.status(201).json({ product });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  await connectDB();
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) throw httpError('Product not found', 404);
  await logActivity(req.user, 'product.delete', 'Product', product._id, product.name);
  res.json({ ok: true });
});

// ---- Orders ----
export const listAdminOrders = asyncHandler(async (req, res) => {
  await connectDB();
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit || '50', 10) || 50));
  const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Order.countDocuments(filter),
  ]);
  res.json({ orders, total, page, limit });
});

export const updateOrder = asyncHandler(async (req, res) => {
  await connectDB();
  const order = await Order.findById(req.params.id);
  if (!order) throw httpError('Order not found', 404);
  const { status, trackingNumber, courier, internalNotes, paymentStatus } = req.body || {};
  if (status && status !== order.status) {
    if (!(VALID_TRANSITIONS[order.status] || []).includes(status)) {
      throw httpError(`Order cannot move from ${order.status} to ${status}`, 409);
    }
    if (status === 'cancelled') {
      for (const line of order.items) await restoreStockLine(line.toObject(), `Order ${order.orderNumber} cancelled`);
    }
    order.status = status;
    order.statusHistory.push({ status, note: `Updated by ${req.user.email}`, by: req.user.email, at: new Date() });
  }
  if (trackingNumber !== undefined) order.trackingNumber = trackingNumber;
  if (courier !== undefined) order.courier = courier;
  if (internalNotes !== undefined) order.internalNotes = internalNotes;
  if (paymentStatus !== undefined) order.paymentStatus = paymentStatus;
  await order.save();
  await logActivity(req.user, 'order.update', 'Order', order._id, order.orderNumber);
  res.json({ order });
});

// ---- Refunds (manual payout records; no gateway) ----
export const listRefunds = asyncHandler(async (req, res) => {
  await connectDB();
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const refunds = await Refund.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  res.json({ refunds: refunds.map(publicRefund) });
});

export const createAdminRefund = asyncHandler(async (req, res) => {
  await connectDB();
  const { orderId, orderNumber, amount, reason, method } = req.body || {};
  const order = orderId
    ? await Order.findById(orderId).lean()
    : await Order.findOne({ orderNumber: String(orderNumber || '').toUpperCase() }).lean();
  if (!order) throw httpError('Order not found', 404);
  const doc = await createRefund({
    order, amount, reason, method, requestedBy: 'admin', actorEmail: req.user.email,
  });
  await logActivity(req.user, 'refund.create', 'Refund', doc._id, doc.orderNumber);
  res.status(201).json({ refund: publicRefund(doc) });
});

export const transitionAdminRefund = asyncHandler(async (req, res) => {
  await connectDB();
  const doc = await Refund.findById(req.params.id);
  if (!doc) throw httpError('Refund not found', 404);
  const { status, note, reference } = req.body || {};
  await transitionRefund(doc, status, { by: req.user.email, note, reference });
  await notifyRefundCustomer(doc);
  await logActivity(req.user, `refund.${status}`, 'Refund', doc._id, doc.orderNumber);
  res.json({ refund: publicRefund(doc) });
});
