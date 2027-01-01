import { connectDB } from '../config/db.js';
import { Cart, Product, Coupon, Order, StoreSettings, CustomizerOption, AnalyticsEvent, InventoryTx, Notification, User } from '../models/index.js';
import { productPrice } from '../utils/utils.js';
import crypto from 'crypto';

export async function getOrCreateCart(user, guestId) {
  await connectDB();
  const query = user ? { userId: user._id } : { guestId };
  let cart = await Cart.findOne(query);
  if (!cart) cart = await Cart.create(user ? { userId: user._id, items: [] } : { guestId, items: [] });
  return cart;
}
export async function mergeGuestCart(user, guestId) {
  if (!guestId) return;
  await connectDB();
  const guest = await Cart.findOne({ guestId });
  if (!guest || !guest.items.length) return;
  const cart = await getOrCreateCart(user, null);
  for (const item of guest.items) {
    const key = (i) => `${i.slug}|${i.variantSku || ''}|${JSON.stringify(i.customConfig || {})}`;
    const existing = cart.items.find((i) => key(i) === key(item));
    if (existing) existing.qty += item.qty; else cart.items.push(item.toObject());
  }
  await cart.save();
  await Cart.deleteOne({ _id: guest._id });
}
export async function priceCart(cart, user) {
  // Re-price every line from the database; never trust stored/client prices.
  const lines = [];
  let subtotal = 0;
  for (const item of cart.items.filter((i) => !i.savedForLater)) {
    let unitPrice = item.unitPrice; let available = true; let stock = null;
    if (item.customConfig) {
      unitPrice = await customPrice(item.customConfig);
    } else if (item.slug) {
      const p = await Product.findOne({ slug: item.slug, status: 'published' }).lean();
      if (!p) { available = false; }
      else {
        const variant = item.variantSku ? p.variants.find((v) => v.sku === item.variantSku) : null;
        unitPrice = productPrice(p) + (variant?.priceDelta || 0);
        stock = variant ? variant.stock : p.stock;
        if (stock < item.qty) available = false;
      }
    }
    const lineTotal = unitPrice * item.qty;
    subtotal += lineTotal;
    lines.push({ ...JSON.parse(JSON.stringify(item)), unitPrice, lineTotal, available, stock });
  }
  const settings = await StoreSettings.findOne({ key: 'shipping' }).lean();
  const ship = settings?.value || { standardFee: 2500, expressFee: 6000, freeAbove: 300000 };
  let discount = 0; let couponInfo = null; let freeShipping = false;
  if (cart.couponCode) {
    const res = await validateCoupon(cart.couponCode, subtotal, lines, user);
    if (res.ok) { discount = res.discount; freeShipping = !!res.freeShipping; couponInfo = { code: cart.couponCode, discount, freeShipping }; }
    else couponInfo = { code: cart.couponCode, error: res.error };
  }
  const shippingFee = subtotal === 0 || freeShipping || subtotal - discount >= (ship.freeAbove ?? Infinity) ? 0 : (ship.standardFee || 0);
  return { lines, subtotal, discount, shippingFee, total: Math.max(0, subtotal - discount + shippingFee), coupon: couponInfo, freeAbove: ship.freeAbove, standardFee: ship.standardFee, expressFee: ship.expressFee };
}
export async function validateCoupon(code, subtotal, lines = [], user = null) {
  await connectDB();
  const c = await Coupon.findOne({ code: String(code).toUpperCase().trim(), active: true }).lean();
  if (!c) return { ok: false, error: 'This coupon code is not valid.' };
  const now = new Date();
  if (c.startsAt && now < c.startsAt) return { ok: false, error: 'This coupon is not active yet.' };
  if (c.expiresAt && now > c.expiresAt) return { ok: false, error: 'This coupon has expired.' };
  if (c.usageLimit && c.usedCount >= c.usageLimit) return { ok: false, error: 'This coupon has reached its usage limit.' };
  if (subtotal < (c.minSubtotal || 0)) return { ok: false, error: `Minimum order of PKR ${(c.minSubtotal).toLocaleString()} required for this coupon.` };
  if (c.firstOrderOnly) {
    if (!user) return { ok: false, error: 'Sign in to use this first-order coupon.' };
    const prior = await Order.countDocuments({ userId: user._id, status: { $nin: ['cancelled'] } });
    if (prior > 0) return { ok: false, error: 'This coupon is for first orders only.' };
  }
  let eligible = subtotal;
  if (c.productSlugs?.length) eligible = lines.filter((l) => c.productSlugs.includes(l.slug)).reduce((s, l) => s + l.lineTotal, 0);
  if (c.collectionSlugs?.length) {
    const prods = await Product.find({ slug: { $in: lines.map((l) => l.slug) } }).select('slug collectionSlug').lean();
    const okSlugs = new Set(prods.filter((p) => c.collectionSlugs.includes(p.collectionSlug)).map((p) => p.slug));
    eligible = lines.filter((l) => okSlugs.has(l.slug)).reduce((s, l) => s + l.lineTotal, 0);
  }
  if (eligible <= 0) return { ok: false, error: 'This coupon does not apply to items in your cart.' };
  let discount = 0; let freeShipping = false;
  if (c.type === 'percent') discount = Math.round(eligible * c.value / 100);
  else if (c.type === 'fixed') discount = Math.min(c.value, eligible);
  else if (c.type === 'free_shipping') freeShipping = true;
  if (c.maxDiscount) discount = Math.min(discount, c.maxDiscount);
  return { ok: true, discount, freeShipping, coupon: c };
}
export async function customPrice(selections) {
  await connectDB();
  const s = await StoreSettings.findOne({ key: 'customizer' }).lean();
  let total = s?.value?.basePrice || 240000;
  const options = await CustomizerOption.find({ active: true }).lean();
  for (const [group, value] of Object.entries(selections || {})) {
    const opt = options.find((o) => o.group === group && o.value === value);
    if (opt) total += opt.priceDelta || 0;
  }
  return total;
}
export function newOrderNumber() {
  return 'AUR-' + new Date().getFullYear() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();
}
export async function decrementStock(lines, orderNumber) {
  // Atomic decrement; throws if any line cannot be fulfilled (prevents oversell).
  const done = [];
  try {
    for (const line of lines) {
      if (line.customConfig || !line.slug) continue;
      let updated;
      if (line.variantSku) {
        updated = await Product.findOneAndUpdate(
          { slug: line.slug, variants: { $elemMatch: { sku: line.variantSku, stock: { $gte: line.qty } } } },
          { $inc: { 'variants.$.stock': -line.qty, stock: -line.qty, soldCount: line.qty } },
          { new: true }
        );
      } else {
        updated = await Product.findOneAndUpdate(
          { slug: line.slug, stock: { $gte: line.qty } },
          { $inc: { stock: -line.qty, soldCount: line.qty } },
          { new: true }
        );
      }
      if (!updated) throw Object.assign(new Error(`"${line.name}" no longer has enough stock. Please adjust your cart.`), { status: 409 });
      done.push(line);
      await InventoryTx.create({ productId: updated._id, productName: updated.name, sku: line.variantSku || updated.sku, change: -line.qty, stockAfter: updated.stock, reason: `Order ${orderNumber}`, by: 'checkout' });
    }
  } catch (e) {
    for (const line of done) await restoreStockLine(line, `Rollback ${orderNumber}`);
    throw e;
  }
}
export async function restoreStockLine(line, reason) {
  if (line.customConfig || !line.slug) return;
  let updated;
  if (line.variantSku) {
    updated = await Product.findOneAndUpdate({ slug: line.slug, 'variants.sku': line.variantSku },
      { $inc: { 'variants.$.stock': line.qty, stock: line.qty, soldCount: -line.qty } }, { new: true });
  } else {
    updated = await Product.findOneAndUpdate({ slug: line.slug }, { $inc: { stock: line.qty, soldCount: -line.qty } }, { new: true });
  }
  if (updated) await InventoryTx.create({ productId: updated._id, productName: updated.name, sku: line.variantSku || updated.sku, change: line.qty, stockAfter: updated.stock, reason, by: 'system' });
}
export async function trackEvent(type, { productSlug, userId, guestId, value, meta } = {}) {
  try { await connectDB(); await AnalyticsEvent.create({ type, productSlug, userId, guestId, value, meta }); } catch {}
}
export async function notify(userId, title, body, href, category) {
  try {
    if (!userId) return;
    // Respect the customer's notification preferences (Settings page).
    // Category inferred from title/href when not passed explicitly.
    const cat = category || (/ship|deliver|tracking|dispatched|out for/i.test(`${title} ${body}`) ? 'shippingUpdates'
      : /payment|paid|refund|cod|cash on/i.test(`${title} ${body}`) ? 'paymentAlerts'
      : /order/i.test(`${title} ${href || ''}`) ? 'orderUpdates' : 'accountAlerts');
    const u = await User.findById(userId).select('preferences.notifications').lean();
    if (u?.preferences?.notifications?.[cat] === false) return;
    await Notification.create({ userId, title, body, href });
  } catch {}
}
