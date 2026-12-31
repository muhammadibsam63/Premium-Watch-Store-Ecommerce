import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { Order, Refund } from '@/lib/models';
import { requireUser, apiError, logActivity, rateLimit } from '@/lib/auth';
import { createRefund, publicRefund } from '@/lib/refunds';

export const dynamic = 'force-dynamic';

/* Customer refund requests — own orders only, enforced server-side.
   Status is customer-visible here and via account notifications.
   Payouts are manual (COD/bank transfer); no gateway is involved. */

export async function GET() {
  try {
    const user = await requireUser(); await connectDB();
    const rows = await Refund.find({ userId: user._id }).sort({ createdAt: -1 }).limit(50).lean();
    return Response.json({ refunds: rows.map(publicRefund) });
  } catch (e) { return apiError(e); }
}

/** POST { orderId, amount, reason, method? } */
export async function POST(req) {
  try {
    const user = await requireUser(); await connectDB();
    if (!rateLimit(`refund:${user._id}`, 5, 3600000)) {
      throw Object.assign(new Error('Too many refund requests. Please try again later or contact support.'), { status: 429 });
    }
    const b = await req.json().catch(() => ({}));
    if (!b.orderId || !mongoose.isValidObjectId(b.orderId)) {
      throw Object.assign(new Error('Please choose one of your orders'), { status: 400 });
    }
    // Ownership: another customer's order is indistinguishable from missing.
    const order = await Order.findOne({ _id: b.orderId, userId: user._id }).lean();
    if (!order) throw Object.assign(new Error('Order not found'), { status: 404 });
    if (['pending', 'confirmed', 'processing', 'packed'].includes(order.status)) {
      throw Object.assign(new Error('This order has not been delivered yet. Please contact support to cancel it instead of requesting a refund.'), { status: 409 });
    }
    const open = await Refund.countDocuments({ orderId: order._id, status: { $in: ['requested', 'approved'] } });
    if (open) {
      throw Object.assign(new Error('A refund for this order is already being processed. We will notify you when its status changes.'), { status: 409 });
    }
    const doc = await createRefund({
      order, amount: b.amount ?? order.total, reason: b.reason, method: b.method,
      requestedBy: 'customer', actorEmail: user.email,
    });
    await logActivity(user, 'refund-request', 'Refund', doc._id, `${order.orderNumber} · PKR ${doc.amount}`);
    return Response.json({
      refund: publicRefund(doc.toObject()),
      message: 'Refund request received. Our team will review it and notify you — approved refunds are paid out manually (bank transfer or cash).',
    }, { status: 201 });
  } catch (e) { return apiError(e); }
}
