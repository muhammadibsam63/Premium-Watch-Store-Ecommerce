import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { Order, Refund } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, paging, ser, handle, bad } from '../_helpers';
import {
  createRefund, notifyRefundCustomer, orderPaidState, refundableForOrder,
} from '@/lib/refunds';

export const dynamic = 'force-dynamic';

/** GET /api/admin/refunds?q=&status=&page=&limit=
 *  Queue + honest totals. Also ?orderId= returns that order's refunds
 *  and refundable balance (used by the create form). */
export async function GET(req) {
  try {
    await requireAdmin('refunds'); await connectDB();
    const { page, limit, q, params } = paging(req);
    const orderId = params.get('orderId');
    if (orderId) {
      if (!mongoose.isValidObjectId(orderId)) throw bad('Invalid order id');
      const order = await Order.findById(orderId).lean();
      if (!order) throw bad('Order not found', 404);
      const [rows, snap] = await Promise.all([
        Refund.find({ orderId }).sort({ createdAt: -1 }).lean(),
        refundableForOrder(order),
      ]);
      return json({
        rows: ser(rows), ...snap, paidState: orderPaidState(order),
        order: {
          id: String(order._id), orderNumber: order.orderNumber, total: order.total,
          status: order.status, paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus, customer: order.customer,
        },
      });
    }
    const filter = {};
    const status = params.get('status');
    if (status && status !== 'all') filter.status = status;
    if (q) {
      const rx = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      filter.$or = [{ orderNumber: rx }, { 'customer.name': rx }, { 'customer.email': rx }, { reason: rx }];
    }
    const [rows, total, agg] = await Promise.all([
      Refund.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Refund.countDocuments(filter),
      Refund.aggregate([{ $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } }]),
    ]);
    const stats = Object.fromEntries(agg.map((r) => [r._id, { count: r.count, amount: r.amount }]));
    return json({ rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)), stats });
  } catch (e) { return handle(e); }
}

/** POST { orderId|orderNumber, amount, reason, method }
 *  Creates a refund in 'requested' state tied to a real order. Amount
 *  is validated against the order total minus approved/refunded sums. */
export async function POST(req) {
  try {
    const actor = await requireAdmin('refunds'); await connectDB();
    const b = await body(req);
    let order = null;
    if (b.orderId && mongoose.isValidObjectId(b.orderId)) order = await Order.findById(b.orderId).lean();
    else if (b.orderNumber) order = await Order.findOne({ orderNumber: String(b.orderNumber).trim() }).lean();
    if (!order) throw bad('Order not found — pick a real order for this refund', 404);
    const doc = await createRefund({
      order, amount: b.amount, reason: b.reason, method: b.method,
      requestedBy: 'admin', actorEmail: actor.email,
    });
    await logActivity(actor, 'refund-create', 'Refund', doc._id,
      `${order.orderNumber} · PKR ${doc.amount} · ${doc.method} · ${doc.reason}`);
    await notifyRefundCustomer(doc);
    return json({ refund: ser(doc), message: `Refund request created for ${order.orderNumber}` }, 201);
  } catch (e) { return handle(e); }
}
