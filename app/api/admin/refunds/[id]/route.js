import { connectDB } from '@/lib/db';
import { Order, Refund } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, ser, handle, bad } from '../../_helpers';
import { transitionRefund, notifyRefundCustomer, REFUND_STATUS_LABELS } from '@/lib/refunds';

export const dynamic = 'force-dynamic';

/** PATCH { action: 'approve'|'reject'|'mark_refunded'|'cancel', note?, reference? }
 *  'mark_refunded' records a MANUAL payout (COD/bank/cash) — there is no
 *  gateway. A fully-refunded order gets paymentStatus 'refunded' (and
 *  status 'refunded' when it was 'returned'); partial refunds leave the
 *  order status alone and are visible in its history. */
const ACTIONS = { approve: 'approved', reject: 'rejected', mark_refunded: 'refunded', cancel: 'cancelled' };

export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('refunds'); await connectDB();
    const { id } = await params;
    const b = await body(req);
    const next = ACTIONS[b.action];
    if (!next) throw bad('Unknown refund action');
    const doc = await Refund.findById(id);
    if (!doc) throw bad('Refund not found', 404);
    await transitionRefund(doc, next, { by: actor.email, note: b.note, reference: b.reference });

    if (next === 'refunded') {
      const order = await Order.findById(doc.orderId);
      if (order) {
        const paidOut = (await Refund.find({ orderId: order._id, status: 'refunded' })
          .select('amount').lean()).reduce((s, r) => s + (r.amount || 0), 0);
        const full = paidOut >= Number(order.total || 0) && Number(order.total || 0) > 0;
        if (full) {
          order.paymentStatus = 'refunded';
          if (order.status === 'returned') order.status = 'refunded';
        }
        order.statusHistory.push({
          status: order.status,
          note: `Manual refund paid out: PKR ${doc.amount.toLocaleString('en-PK')} via ${doc.method}`
            + `${doc.reference ? ` (ref ${doc.reference})` : ''}${full ? ' — order fully refunded' : ' — partial refund'}`,
          by: actor.email, at: new Date(),
        });
        await order.save();
      }
    }
    await logActivity(actor, `refund-${next}`, 'Refund', doc._id,
      `${doc.orderNumber} · PKR ${doc.amount}${b.note ? ` · ${b.note}` : ''}`);
    await notifyRefundCustomer(doc);
    return json({ refund: ser(doc), message: `${REFUND_STATUS_LABELS[next]} — ${doc.orderNumber}` });
  } catch (e) { return handle(e); }
}
