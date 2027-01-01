// Cart / wishlist / checkout / orders / reviews / newsletter / contact —
// mirrors the storefront contracts. Prices are always re-computed from the
// database (services/commerce.js); client prices are never trusted.
import crypto from 'crypto';
import { z } from 'zod';
import { connectDB } from '../config/db.js';
import {
  Product, Wishlist, Order, Coupon, Review, Newsletter, ContactMessage, User, StoreSettings,
} from '../models/index.js';
import { asyncHandler, httpError } from '../middleware/error.js';
import {
  getOrCreateCart, priceCart, customPrice, decrementStock, restoreStockLine,
  newOrderNumber, trackEvent, notify,
} from '../services/commerce.js';
import { validateEmailAddress } from '../utils/emailValidation.js';
import { productPrice, fmtPKR } from '../utils/utils.js';
import { sendEmail, emailShell } from '../services/mailer.js';

const guestIdOf = (req) => req.headers['x-guest-id'] || 'guest-anon';

async function cartCtx(req) {
  await connectDB();
  const cart = await getOrCreateCart(req.user, guestIdOf(req));
  return { cart };
}
async function cartResponse(res, cart, user) {
  const priced = await priceCart(cart, user);
  const saved = cart.items.filter((i) => i.savedForLater).map((i) => JSON.parse(JSON.stringify(i)));
  return res.json({ cart: { ...priced, items: [...priced.lines, ...saved], couponCode: cart.couponCode || null } });
}

export const getCart = asyncHandler(async (req, res) => {
  const { cart } = await cartCtx(req);
  return cartResponse(res, cart, req.user);
});

export const cartSchema = z.object({
  action: z.enum(['add', 'update', 'remove', 'saveForLater', 'moveToCart', 'coupon', 'clearCoupon']),
  slug: z.string().optional(), variantSku: z.string().optional(),
  qty: z.number().int().optional(), itemId: z.string().optional(),
  code: z.string().optional(), name: z.string().optional(), image: z.string().optional(),
  customConfig: z.record(z.any()).optional(),
});

export const updateCart = asyncHandler(async (req, res) => {
  const { cart } = await cartCtx(req);
  const body = req.body;
  if (body.action === 'add') {
    const qty = Math.max(1, Math.min(10, body.qty || 1));
    if (body.customConfig) {
      const unitPrice = await customPrice(body.customConfig);
      cart.items.push({ name: body.name || 'Custom AUREVÉ Watch', image: body.image || '', unitPrice, qty, customConfig: body.customConfig });
    } else {
      const p = await Product.findOne({ slug: body.slug, status: 'published' }).lean();
      if (!p) throw httpError('Product not found.', 404);
      const variant = body.variantSku ? p.variants.find((v) => v.sku === body.variantSku) : (p.variants[0] || null);
      const stock = variant ? variant.stock : p.stock;
      if (stock <= 0) throw httpError(`"${p.name}" is out of stock.`, 409);
      const existing = cart.items.find((i) => i.slug === p.slug && i.variantSku === (variant?.sku || '') && !i.savedForLater);
      if (existing) {
        if (existing.qty + qty > stock) throw httpError(`Only ${stock} available for "${p.name}".`, 409);
        existing.qty += qty;
      } else {
        cart.items.push({
          productId: p._id, slug: p.slug, name: p.name, image: p.images?.[0]?.url || '',
          variantSku: variant?.sku || '', variantLabel: variant?.label || '',
          unitPrice: productPrice(p) + (variant?.priceDelta || 0), qty,
        });
      }
    }
  } else if (body.action === 'update') {
    const item = cart.items.id(body.itemId);
    if (!item) throw httpError('Item not found in bag.', 404);
    if ((body.qty ?? 1) <= 0) cart.items.pull(body.itemId);
    else item.qty = Math.min(10, body.qty);
  } else if (body.action === 'remove') {
    cart.items.pull(body.itemId);
  } else if (body.action === 'saveForLater') {
    const item = cart.items.id(body.itemId); if (item) item.savedForLater = true;
  } else if (body.action === 'moveToCart') {
    const item = cart.items.id(body.itemId); if (item) item.savedForLater = false;
  } else if (body.action === 'coupon') {
    cart.couponCode = String(body.code || '').toUpperCase().trim() || undefined;
    await cart.save();
    const priced = await priceCart(cart, req.user);
    if (priced.coupon?.error) {
      cart.couponCode = undefined; await cart.save();
      throw httpError(priced.coupon.error, 400);
    }
    return cartResponse(res, cart, req.user);
  } else if (body.action === 'clearCoupon') {
    cart.couponCode = undefined;
  }
  await cart.save();
  return cartResponse(res, cart, req.user);
});

async function wishlistCtx(req) {
  await connectDB();
  const query = req.user ? { userId: req.user._id } : { guestId: guestIdOf(req) };
  let list = await Wishlist.findOne(query);
  if (!list) list = await Wishlist.create({ ...query, productIds: [] });
  return list;
}

export const getWishlist = asyncHandler(async (req, res) => {
  const list = await wishlistCtx(req);
  const products = await Product.find({ _id: { $in: list.productIds }, status: 'published' }).lean();
  res.json({ products, count: products.length });
});

export const toggleWishlist = asyncHandler(async (req, res) => {
  const list = await wishlistCtx(req);
  const p = await Product.findOne({ slug: req.body?.slug }).select('_id');
  if (!p) throw httpError('Product not found.', 404);
  const has = list.productIds.some((id) => String(id) === String(p._id));
  list.productIds = has
    ? list.productIds.filter((id) => String(id) !== String(p._id))
    : [...list.productIds, p._id];
  await list.save();
  res.json({ wishlisted: !has, count: list.productIds.length });
});

export const checkoutSchema = z.object({
  customer: z.object({
    name: z.string().trim().min(1, 'Name, email and phone are required.'),
    email: z.string().trim().min(1, 'Name, email and phone are required.'),
    phone: z.string().trim().min(1, 'Name, email and phone are required.'),
  }),
  shippingAddress: z.object({
    line1: z.string().trim().min(1, 'Shipping address and city are required.'),
    line2: z.string().optional(), city: z.string().trim().min(1, 'Shipping address and city are required.'),
    province: z.string().optional(), postalCode: z.string().optional(),
    country: z.string().optional().default('Pakistan'),
  }),
  shippingMethod: z.enum(['standard', 'express']).optional().default('standard'),
  paymentMethod: z.enum(['cod', 'online']).optional().default('cod'),
  note: z.string().optional(),
});

export const checkout = asyncHandler(async (req, res) => {
  const { customer, shippingAddress, shippingMethod, paymentMethod, note } = req.body;
  if (paymentMethod === 'online' && !process.env.PAYMENT_PROVIDER_KEY) {
    throw httpError('Online payment is not configured yet. Please choose Cash on Delivery.', 400);
  }
  await connectDB();
  const user = req.user;
  if (user && user.role === 'customer' && !user.emailVerified) {
    return res.status(403).json({
      error: 'Please verify your email before placing an order. We sent a 6-digit code to your inbox — enter it to unlock checkout.',
      code: 'EMAIL_NOT_VERIFIED', verifyUrl: '/verify-email?next=/checkout',
    });
  }
  if (!user) {
    const pending = await User.findOne({
      email: String(customer.email).trim().toLowerCase(), status: 'pending',
    }).select('_id').lean();
    if (pending) {
      return res.status(403).json({
        error: 'This email has a pending AUREVÉ account. Please verify your email with the 6-digit code we sent, then sign in to complete your order.',
        code: 'EMAIL_NOT_VERIFIED', verifyUrl: '/verify-email?next=/checkout',
      });
    }
  }
  const cart = await getOrCreateCart(user, guestIdOf(req));
  const priced = await priceCart(cart, user);
  if (!priced.lines.length) throw httpError('Your bag is empty.', 400);
  const unavailable = priced.lines.find((l) => !l.available);
  if (unavailable) throw httpError(`"${unavailable.name}" no longer has enough stock. Please adjust your bag.`, 409);

  const settings = await StoreSettings.findOne({ key: 'shipping' }).lean();
  const ship = settings?.value || { standardFee: 2500, expressFee: 6000, freeAbove: 300000 };
  let shippingFee = priced.shippingFee;
  if (shippingMethod === 'express') {
    shippingFee = priced.subtotal - priced.discount >= (ship.freeAbove ?? Infinity)
      ? Math.round((ship.expressFee || 6000) / 2) : (ship.expressFee || 6000);
  }
  const total = Math.max(0, priced.subtotal - priced.discount + shippingFee);
  const orderNumber = newOrderNumber();

  await decrementStock(priced.lines, orderNumber); // atomic; rolls back on failure
  let order;
  try {
    order = await Order.create({
      orderNumber, userId: user?._id, customer, shippingAddress, shippingMethod, paymentMethod,
      items: priced.lines.map((l) => ({
        productId: l.productId, slug: l.slug, name: l.name, image: l.image,
        variantSku: l.variantSku, variantLabel: l.variantLabel,
        unitPrice: l.unitPrice, qty: l.qty, customConfig: l.customConfig,
      })),
      subtotal: priced.subtotal, discount: priced.discount, shippingFee, total,
      couponCode: priced.coupon && !priced.coupon.error ? priced.coupon.code : undefined,
      customerNote: note || undefined,
      paymentStatus: paymentMethod === 'cod' ? 'cod_pending' : 'pending',
      status: 'pending',
      statusHistory: [{ status: 'pending', note: 'Order placed', by: customer.email }],
    });
  } catch (e) {
    for (const l of priced.lines) await restoreStockLine(l, `Rollback ${orderNumber}`);
    throw e;
  }
  if (order.couponCode) await Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } });
  cart.items = cart.items.filter((i) => i.savedForLater);
  cart.couponCode = undefined;
  await cart.save();
  await trackEvent('order_complete', { userId: user?._id, guestId: guestIdOf(req), value: total, meta: { orderNumber } });
  if (user) await notify(user._id, 'Order confirmed', `Order ${orderNumber} (${fmtPKR(total)}) is being prepared by the atelier.`, `/account/orders/${order._id}`);
  await sendEmail({
    to: customer.email, template: 'orderConfirmation',
    subject: `Your AUREVÉ order ${orderNumber} is confirmed`,
    html: emailShell('Order Confirmed', `<p>Dear ${customer.name},</p><p>Order <b>${orderNumber}</b> totalling <b>${fmtPKR(total)}</b> is confirmed. Payment: ${paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online'}.</p><p>We will notify you as it moves through the atelier.</p>`),
  }).catch(() => {});
  return res.json({ order: { id: String(order._id), orderNumber, total, paymentMethod } });
});

export const trackOrder = asyncHandler(async (req, res) => {
  const { orderNumber, email } = req.query;
  if (!orderNumber || !email) throw httpError('Order number and email are required.', 400);
  await connectDB();
  const order = await Order.findOne({
    orderNumber: String(orderNumber).trim().toUpperCase(),
    'customer.email': String(email).toLowerCase().trim(),
  }).lean();
  if (!order) throw httpError('No order found with that number and email.', 404);
  const { internalNotes, ...safe } = order;
  res.json({ order: safe });
});

export const myOrders = asyncHandler(async (req, res) => {
  await connectDB();
  const orders = await Order.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ orders: orders.map(({ internalNotes, ...o }) => o) });
});

export const listReviews = asyncHandler(async (req, res) => {
  await connectDB();
  const filter = { status: 'approved' };
  if (req.query.slug) filter.productSlug = req.query.slug;
  const reviews = await Review.find(filter).sort({ createdAt: -1 })
    .limit(Math.min(100, parseInt(req.query.limit || '50', 10) || 50)).lean();
  res.json({ reviews });
});

export const createReview = asyncHandler(async (req, res) => {
  const { slug, rating, title, body } = req.body || {};
  if (!slug || !rating || !body?.trim()) throw httpError('Rating and review text are required.', 400);
  await connectDB();
  const p = await Product.findOne({ slug }).select('_id name');
  if (!p) throw httpError('Product not found.', 404);
  const bought = await Order.exists({ userId: req.user._id, 'items.slug': slug, status: { $nin: ['cancelled'] } });
  await Review.create({
    productId: p._id, productSlug: slug, userId: req.user._id, authorName: req.user.name,
    rating: Math.min(5, Math.max(1, rating)), title, body: body.trim(),
    status: 'pending', verifiedPurchase: !!bought,
  });
  res.json({ ok: true, message: 'Thank you — your review is awaiting moderation.' });
});

export const subscribeNewsletter = asyncHandler(async (req, res) => {
  const check = await validateEmailAddress(req.body?.email);
  if (!check.ok) {
    return res.status(400).json({
      error: check.error, code: check.code, field: 'email',
      ...(check.suggestion ? { suggestion: check.suggestion } : {}),
    });
  }
  await connectDB();
  await Newsletter.updateOne({ email: check.email },
    { $set: { status: 'subscribed' }, $setOnInsert: { unsubscribeToken: crypto.randomBytes(32).toString('hex') } },
    { upsert: true });
  return res.json({ ok: true });
});

export const unsubscribeNewsletter = asyncHandler(async (req, res) => {
  const token = req.query.unsubscribe;
  if (!token) throw httpError('Missing token', 400);
  await connectDB();
  await Newsletter.updateOne({ unsubscribeToken: token }, { $set: { status: 'unsubscribed' } });
  res.type('text/plain').send('You have been unsubscribed from the AUREVÉ list.');
});

export const contactSchema = z.object({
  name: z.string().trim().min(1, 'Name, email and message are required.'),
  email: z.string().trim().min(1, 'Name, email and message are required.'),
  phone: z.string().optional(), subject: z.string().optional(),
  message: z.string().trim().min(1, 'Name, email and message are required.'),
  orderNumber: z.string().optional(),
});

export const contact = asyncHandler(async (req, res) => {
  await connectDB();
  await ContactMessage.create({ ...req.body, userId: req.user?._id });
  res.json({ ok: true });
});
