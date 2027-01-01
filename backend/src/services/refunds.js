import { Refund, Notification } from '../models/index.js';

/* ── Refund domain logic (shared by admin + customer endpoints) ─────────
   AUREVÉ has no payment gateway: orders are COD / manual. A refund is a
   manual payout record — "refunded" means an admin confirms the money
   was handed back (bank transfer / cash / store credit) and notes the
   reference. Nothing here ever claims a gateway processed anything. */

export const REFUND_METHODS = {
  bank_transfer: 'Bank transfer (manual)',
  cash: 'Cash (manual)',
  store_credit: 'Store credit',
  cod_manual: 'COD cash returned (manual)',
};
export const REFUND_STATUSES = ['requested', 'approved', 'rejected', 'refunded', 'cancelled'];
export const REFUND_STATUS_LABELS = {
  requested: 'Refund requested',
  approved: 'Refund approved — payout pending',
  rejected: 'Refund request declined',
  refunded: 'Refunded (manual payout)',
  cancelled: 'Refund cancelled',
};
/* Legal transitions. Terminal: rejected, refunded, cancelled. */
export const REFUND_TRANSITIONS = {
  requested: ['approved', 'rejected', 'cancelled'],
  approved: ['refunded', 'cancelled'],
  rejected: [], refunded: [], cancelled: [],
};

const bad = (message, status = 400) => Object.assign(new Error(message), { status });

/** How much of an order can still be refunded: order total minus refunds
 *  already approved or paid out (requested ones do not reserve money,
 *  but are reported so duplicates are visible). */
export async function refundableForOrder(order, excludeRefundId = null) {
  const rows = await Refund.find({ orderId: order._id }).select('amount status').lean();
  let committed = 0; let requested = 0;
  for (const r of rows) {
    if (excludeRefundId && String(r._id) === String(excludeRefundId)) continue;
    if (r.status === 'approved' || r.status === 'refunded') committed += r.amount || 0;
    if (r.status === 'requested') requested += r.amount || 0;
  }
  const total = Number(order.total || 0);
  return { orderTotal: total, committed, requested, refundable: Math.max(0, total - committed) };
}

/** Validate a new refund amount against the order. Throws with a clear
 *  reason; returns the refundable snapshot on success. */
export async function assertRefundAmount(order, amount, excludeRefundId = null) {
  const amt = Number(amount);
  if (!Number.isFinite(amt) || amt <= 0) throw bad('Refund amount must be more than PKR 0');
  if (!Number.isInteger(amt)) throw bad('Refund amount must be a whole number of rupees');
  const snap = await refundableForOrder(order, excludeRefundId);
  if (snap.orderTotal <= 0) throw bad('This order has no payable total to refund against', 409);
  if (amt > snap.refundable) {
    throw bad(
      `Refund of PKR ${amt.toLocaleString('en-PK')} exceeds the refundable balance of `
      + `PKR ${snap.refundable.toLocaleString('en-PK')} (order total PKR ${snap.orderTotal.toLocaleString('en-PK')}`
      + `${snap.committed ? `, PKR ${snap.committed.toLocaleString('en-PK')} already approved/refunded` : ''}).`,
      409,
    );
  }
  return snap;
}

/** Was any money actually taken for this order? COD orders only hold
 *  cash once collected/delivered; online orders once paid. Used for
 *  honest admin wording, not as a hard block (an admin may refund a
 *  deposit taken outside the system, and must say so in the note). */
export function orderPaidState(order) {
  if (order.paymentStatus === 'paid' || order.paymentStatus === 'cod_collected') return 'paid';
  if (order.status === 'delivered' && order.paymentMethod === 'cod') return 'cod_delivered';
  return 'unpaid';
}

export async function createRefund({ order, amount, reason, method, requestedBy, actorEmail }) {
  const cleanReason = String(reason || '').trim().slice(0, 600);
  if (cleanReason.length < 4) throw bad('Please give a reason for the refund (at least a few words)');
  const cleanMethod = REFUND_METHODS[method] ? method : 'bank_transfer';
  await assertRefundAmount(order, amount);
  const doc = await Refund.create({
    orderId: order._id,
    orderNumber: order.orderNumber,
    userId: order.userId || undefined,
    customer: {
      name: order.customer?.name || '', email: order.customer?.email || '',
      phone: order.customer?.phone || '',
    },
    amount: Number(amount), currency: 'PKR', reason: cleanReason,
    method: cleanMethod, status: 'requested',
    requestedBy, requestedByEmail: actorEmail || order.customer?.email || '',
    history: [{ status: 'requested', note: cleanReason, by: actorEmail || 'customer', at: new Date() }],
  });
  return doc;
}

/** Apply a status transition with audit fields. Throws on illegal moves. */
export async function transitionRefund(doc, next, { by, note, reference } = {}) {
  const allowed = REFUND_TRANSITIONS[doc.status] || [];
  if (!allowed.includes(next)) {
    throw bad(`A refund that is “${REFUND_STATUS_LABELS[doc.status] || doc.status}” cannot move to “${REFUND_STATUS_LABELS[next] || next}”.`, 409);
  }
  if (next === 'approved') {
    // Re-check the balance at approval time: another refund may have
    // been approved since this one was requested.
    const { Order } = await import('../models/index.js');
    const order = await Order.findById(doc.orderId).lean();
    if (!order) throw bad('The order for this refund no longer exists', 404);
    await assertRefundAmount(order, doc.amount, doc._id);
  }
  doc.status = next;
  if (next === 'approved' || next === 'rejected') { doc.reviewedBy = by; doc.reviewedAt = new Date(); }
  if (next === 'refunded') {
    doc.refundedBy = by; doc.refundedAt = new Date();
    if (reference) doc.reference = String(reference).trim().slice(0, 200);
  }
  if (note) doc.adminNote = String(note).trim().slice(0, 600);
  doc.history.push({ status: next, note: note || '', by: by || 'admin', at: new Date() });
  await doc.save();
  return doc;
}

/** Customer-visible status: an in-account notification on every change
 *  (plus the /api/account/refunds list). Fire-and-forget safe. */
export async function notifyRefundCustomer(doc) {
  if (!doc.userId) return;
  try {
    await Notification.create({
      userId: doc.userId,
      title: `Refund update — order ${doc.orderNumber}`,
      body: `${REFUND_STATUS_LABELS[doc.status]}: PKR ${Number(doc.amount).toLocaleString('en-PK')} `
        + `via ${REFUND_METHODS[doc.method] || doc.method}.`
        + (doc.status === 'refunded' && doc.reference ? ` Reference: ${doc.reference}.` : '')
        + (doc.adminNote ? ` Note: ${doc.adminNote}` : ''),
      href: `/account/orders/${doc.orderId}`,
      audience: 'system',
    });
  } catch { /* notification must never break the refund action */ }
}

export const publicRefund = (r) => ({
  id: String(r._id), orderId: String(r.orderId), orderNumber: r.orderNumber,
  amount: r.amount, currency: r.currency || 'PKR', reason: r.reason,
  method: r.method, methodLabel: REFUND_METHODS[r.method] || r.method,
  status: r.status, statusLabel: REFUND_STATUS_LABELS[r.status] || r.status,
  reference: r.reference || '', adminNote: r.adminNote || '',
  requestedBy: r.requestedBy, createdAt: r.createdAt, updatedAt: r.updatedAt,
  reviewedAt: r.reviewedAt || null, refundedAt: r.refundedAt || null,
});
