import { requireUser, apiError } from '@/lib/auth';
import { ownOrder, paymentState } from '@/components/account/accountLib.js';

// One own order by id or order number. Another customer's order answers 404,
// identical to a non-existent one, so order existence is never leaked.
export async function GET(req, { params }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const order = await ownOrder(user._id, id);
    if (!order) return Response.json({ error: 'Order not found.' }, { status: 404 });
    const { internalNotes, ...safe } = order;
    return Response.json({ order: { ...safe, payment: paymentState(order) } });
  } catch (e) { return apiError(e); }
}
