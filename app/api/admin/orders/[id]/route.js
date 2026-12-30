import { connectDB } from '@/lib/db';
import { Order } from '@/lib/models';
import { requireAdmin, logActivity, sendEmail, emailShell } from '@/lib/auth';
import { restoreStockLine, notify } from '@/lib/commerce';
import { VALID_TRANSITIONS, esc, fmtPKR } from '@/lib/utils';
import { json, body, ser, handle, bad, str, compact } from '../../_helpers';

export async function GET(req, { params }) {
  try {
    await requireAdmin('orders'); await connectDB();
    const { id } = await params;
    const doc = await Order.findById(id).lean();
    if (!doc) throw bad('Order not found', 404);
    return json(ser(doc));
  } catch (e) { return handle(e); }
}

export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('orders'); await connectDB();
    const { id } = await params;
    const order = await Order.findById(id);
    if (!order) throw bad('Order not found', 404);
    const b = await body(req);
    const meta = compact({ internalNotes: str(b.internalNotes, 5000), trackingNumber: str(b.trackingNumber), courier: str(b.courier) });
    Object.assign(order, meta);

    let statusMsg = '';
    if (b.status && b.status !== order.status) {
      const allowed = VALID_TRANSITIONS[order.status] || [];
      if (!allowed.includes(b.status)) {
        throw bad(`Cannot move an order from “${order.status.replace(/_/g,' ')}” to “${String(b.status).replace(/_/g,' ')}”. Allowed: ${allowed.join(', ') || 'none'}`, 409);
      }
      const prev = order.status;
      order.status = b.status;
      order.statusHistory.push({ status: b.status, note: str(b.note) || '', by: actor.email, at: new Date() });
      // Restock exactly once: only when entering cancelled/returned from a stocked state.
      if (['cancelled', 'returned'].includes(b.status) && !['cancelled', 'returned', 'refunded'].includes(prev)) {
        for (const line of order.items) await restoreStockLine(line.toObject ? line.toObject() : line, `Order ${order.orderNumber} ${b.status}`);
      }
      if (b.status === 'delivered' && order.paymentMethod === 'cod') order.paymentStatus = 'cod_collected';
      if (b.status === 'refunded') order.paymentStatus = 'refunded';
      statusMsg = `Order ${order.orderNumber} is now ${b.status.replace(/_/g, ' ')}`;
      await order.save();
      // Notify + email customer (honest: sendEmail logs not_configured when no key).
      if (order.userId) await notify(order.userId, `Order ${order.orderNumber} update`, `Your order is now ${b.status.replace(/_/g, ' ')}.${order.trackingNumber ? ` Tracking: ${order.trackingNumber} (${order.courier || 'courier'})` : ''}`, `/account/orders/${order.orderNumber}`);
      let emailNote = '';
      if (order.customer?.email) {
        const r = await sendEmail({
          to: order.customer.email, template: 'order_status',
          subject: `AUREVÉ — Order ${order.orderNumber} ${b.status.replace(/_/g, ' ')}`,
          html: emailShell(`Order ${esc(order.orderNumber)}`, `<p>Your order status is now <strong>${esc(b.status.replace(/_/g, ' '))}</strong>.</p><p>Total: ${fmtPKR(order.total)}</p>${order.trackingNumber ? `<p>Tracking: ${esc(order.trackingNumber)} via ${esc(order.courier || 'courier')}</p>` : ''}`),
        });
        emailNote = r.sent ? ' Customer emailed.' : ' Email not sent (email service not configured or failed — see email log).';
      }
      await logActivity(actor, 'order-status', 'Order', id, `${prev} → ${b.status}`);
      return json({ order: ser(order), message: statusMsg + emailNote });
    }
    await order.save();
    await logActivity(actor, 'order-update', 'Order', id, Object.keys(meta).join(', '));
    return json({ order: ser(order), message: 'Order saved' });
  } catch (e) { return handle(e); }
}
