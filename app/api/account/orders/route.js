import { requireUser, apiError } from '@/lib/auth';
import { ownOrders, paymentState } from '@/components/account/accountLib.js';

// Own orders only — scoped to the session user, never to a client-supplied id.
export async function GET() {
  try {
    const user = await requireUser();
    const orders = await ownOrders(user._id);
    return Response.json({
      orders: orders.map((o) => ({ ...o, payment: paymentState(o) })),
    });
  } catch (e) { return apiError(e); }
}
