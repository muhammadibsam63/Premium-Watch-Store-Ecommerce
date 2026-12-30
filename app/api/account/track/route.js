import { requireUser, apiError, rateLimit } from '@/lib/auth';
import { ownOrder, ownOrders, ACTIVE_ORDER_STATUSES, paymentState } from '@/components/account/accountLib.js';

// Account tracking: with ?orderNumber=, look up one of the signed-in user's
// own orders; without it, list their active (in-flight) orders.
// Guest orders stay on the public /api/orders/track (order number + email).
export async function GET(req) {
  try {
    const user = await requireUser();
    if (!rateLimit(`acct-track:${user._id}`, 30, 60000)) {
      return Response.json({ error: 'Too many attempts. Please wait a minute.' }, { status: 429 });
    }
    const orderNumber = new URL(req.url).searchParams.get('orderNumber');
    if (orderNumber) {
      const order = await ownOrder(user._id, orderNumber);
      if (!order) {
        return Response.json(
          { error: 'No order with that number on your account. If you checked out as a guest, use the public Track Order page with your checkout email.' },
          { status: 404 },
        );
      }
      const { internalNotes, ...safe } = order;
      return Response.json({ order: { ...safe, payment: paymentState(order) } });
    }
    const orders = await ownOrders(user._id);
    const active = orders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status));
    return Response.json({ orders: active.map((o) => ({ ...o, payment: paymentState(o) })) });
  } catch (e) { return apiError(e); }
}
