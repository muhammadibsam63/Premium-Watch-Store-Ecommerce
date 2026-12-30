import { connectDB } from '@/lib/db';
import { Order, Coupon, StoreSettings, User } from '@/lib/models';
import { getSessionUser, apiError, sendEmail, emailShell, rateLimit } from '@/lib/auth';
import { getOrCreateCart, priceCart, decrementStock, newOrderNumber, trackEvent, notify } from '@/lib/commerce';
import { fmtPKR } from '@/lib/utils';

export async function POST(req) {
  try {
    const body = await req.json();
    const { customer, shippingAddress, shippingMethod = 'standard', paymentMethod = 'cod' } = body;
    if (!customer?.name || !customer?.email || !customer?.phone) return Response.json({ error: 'Name, email and phone are required.' }, { status: 400 });
    if (!shippingAddress?.line1 || !shippingAddress?.city) return Response.json({ error: 'Shipping address and city are required.' }, { status: 400 });
    if (paymentMethod === 'online' && !process.env.PAYMENT_PROVIDER_KEY) {
      return Response.json({ error: 'Online payment is not configured yet. Please choose Cash on Delivery.' }, { status: 400 });
    }
    if (!rateLimit(`checkout:${customer.email}`, 8, 60000)) return Response.json({ error: 'Too many attempts. Please wait a minute.' }, { status: 429 });
    await connectDB();
    const user = await getSessionUser();
    if (user && user.role === 'customer' && !user.emailVerified) {
      return Response.json({
        error: 'Please verify your email before placing an order. We sent a 6-digit code to your inbox — enter it to unlock checkout.',
        code: 'EMAIL_NOT_VERIFIED', verifyUrl: '/verify-email?next=/checkout',
      }, { status: 403 });
    }
    // A pending (unverified) registration must not bypass verification by
    // checking out as a guest with the same email.
    if (!user) {
      const pending = await User.findOne({ email: String(customer.email).trim().toLowerCase(), status: 'pending' }).select('_id').lean();
      if (pending) {
        return Response.json({
          error: 'This email has a pending AUREVÉ account. Please verify your email with the 6-digit code we sent, then sign in to complete your order.',
          code: 'EMAIL_NOT_VERIFIED', verifyUrl: '/verify-email?next=/checkout',
        }, { status: 403 });
      }
    }
    const cart = await getOrCreateCart(user, req.headers.get('x-guest-id') || 'guest-anon');
    const priced = await priceCart(cart, user);
    if (!priced.lines.length) return Response.json({ error: 'Your bag is empty.' }, { status: 400 });
    const unavailable = priced.lines.find((l) => !l.available);
    if (unavailable) return Response.json({ error: `"${unavailable.name}" no longer has enough stock. Please adjust your bag.` }, { status: 409 });

    const settings = await StoreSettings.findOne({ key: 'shipping' }).lean();
    const ship = settings?.value || { standardFee: 2500, expressFee: 6000, freeAbove: 300000 };
    let shippingFee = priced.shippingFee;
    if (shippingMethod === 'express') shippingFee = priced.subtotal - priced.discount >= (ship.freeAbove ?? Infinity) ? Math.round((ship.expressFee || 6000) / 2) : (ship.expressFee || 6000);
    const total = Math.max(0, priced.subtotal - priced.discount + shippingFee);
    const orderNumber = newOrderNumber();

    // Reserve stock first (atomic, prevents oversell); rollback inside on failure.
    await decrementStock(priced.lines, orderNumber);

    let order;
    try {
      order = await Order.create({
        orderNumber, userId: user?._id,
        customer, shippingAddress, shippingMethod, paymentMethod,
        items: priced.lines.map((l) => ({
          productId: l.productId, slug: l.slug, name: l.name, image: l.image,
          variantSku: l.variantSku, variantLabel: l.variantLabel,
          unitPrice: l.unitPrice, qty: l.qty, customConfig: l.customConfig,
        })),
        subtotal: priced.subtotal, discount: priced.discount, shippingFee, total,
        couponCode: priced.coupon && !priced.coupon.error ? priced.coupon.code : undefined,
        customerNote: body.note || undefined,
        paymentStatus: paymentMethod === 'cod' ? 'cod_pending' : 'pending',
        status: 'pending',
        statusHistory: [{ status: 'pending', note: 'Order placed', by: customer.email }],
      });
    } catch (e) {
      const { restoreStockLine } = await import('@/lib/commerce');
      for (const l of priced.lines) await restoreStockLine(l, `Rollback ${orderNumber}`);
      throw e;
    }

    if (order.couponCode) await Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } });
    cart.items = cart.items.filter((i) => i.savedForLater);
    cart.couponCode = undefined;
    await cart.save();

    await trackEvent('order_complete', { userId: user?._id, guestId: req.headers.get('x-guest-id'), value: total, meta: { orderNumber } });
    if (user) await notify(user._id, 'Order confirmed', `Order ${orderNumber} (${fmtPKR(total)}) is being prepared by the atelier.`, `/account/orders/${order._id}`);
    await sendEmail({
      to: customer.email, template: 'orderConfirmation', subject: `Your AUREVÉ order ${orderNumber} is confirmed`,
      html: emailShell('Order Confirmed', `<p>Dear ${customer.name},</p><p>Order <b>${orderNumber}</b> totalling <b>${fmtPKR(total)}</b> is confirmed. Payment: ${paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online'}.</p><p>We will notify you as it moves through the atelier.</p>`),
    }).catch(() => {});

    return Response.json({ order: { id: String(order._id), orderNumber, total, paymentMethod } });
  } catch (e) { return apiError(e); }
}
