import { connectDB } from '@/lib/db';
import { User, Order, Address } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { safeUser, editUser, suspendUser, reactivateUser, bad } from '@/lib/userAdmin';
import { json, body, ser, handle } from '../../_helpers';

// Legacy customer detail/update — kept working, but now delegates to
// lib/userAdmin.js so role tiers, session revocation, audit + activity
// logging and the pending-verification gate apply identically here.
// (Previously any 'customers' role could suspend, suspending did not bump
// tokenVersion, and PATCH status:'active' could activate a pending,
// unverified registration past email verification.)
export async function GET(req, { params }) {
  try {
    await requireAdmin('customers'); await connectDB();
    const { id } = await params;
    const user = await User.findById(id).lean();
    if (!user) throw bad('Customer not found', 404);
    const [orders, addresses] = await Promise.all([
      Order.find({ userId: id }).sort({ createdAt: -1 }).lean(),
      Address.find({ userId: id }).lean(),
    ]);
    const spent = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status)).reduce((s, o) => s + (o.total || 0), 0);
    return json({ user: ser(safeUser(user)), orders: ser(orders), addresses: ser(addresses), totalSpent: spent, orderCount: orders.length });
  } catch (e) { return handle(e); }
}

export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('customers'); await connectDB();
    const { id } = await params;
    const b = await body(req);
    let result;
    if (b.status === 'suspended') {
      result = await suspendUser(actor, id, { reason: b.reason, req });
    } else if (b.status === 'active') {
      // Reactivation only — a pending registration can no longer be
      // flipped to active here (reactivateUser rejects non-suspended).
      result = await reactivateUser(actor, id, { req });
    } else if (b.status) {
      throw bad('Invalid status');
    } else {
      result = await editUser(actor, id, {
        fields: {
          name: b.name, phone: b.phone, notes: b.notes,
          marketingConsent: b.marketingConsent,
        },
        req,
      });
    }
    return json({ user: ser(result.user), message: result.message });
  } catch (e) { return handle(e); }
}
