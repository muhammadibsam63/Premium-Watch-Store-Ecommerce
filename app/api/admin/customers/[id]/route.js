import { connectDB } from '@/lib/db';
import { User, Order, Address } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, ser, handle, bad, str, bool, compact } from '../../_helpers';

export async function GET(req, { params }) {
  try {
    await requireAdmin('customers'); await connectDB();
    const { id } = await params;
    const user = await User.findById(id).select('-passwordHash -verifyTokenHash -verifyCodeHash -resetTokenHash').lean();
    if (!user) throw bad('Customer not found', 404);
    const [orders, addresses] = await Promise.all([
      Order.find({ userId: id }).sort({ createdAt: -1 }).lean(),
      Address.find({ userId: id }).lean(),
    ]);
    const spent = orders.filter((o) => !['cancelled','refunded'].includes(o.status)).reduce((s, o) => s + (o.total || 0), 0);
    return json({ user: ser(user), orders: ser(orders), addresses: ser(addresses), totalSpent: spent, orderCount: orders.length });
  } catch (e) { return handle(e); }
}
export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('customers'); await connectDB();
    const { id } = await params;
    const user = await User.findById(id);
    if (!user) throw bad('Customer not found', 404);
    if (user.role !== 'customer') throw bad('Staff accounts are managed under Staff Management', 409);
    const b = await body(req);
    const data = compact({ notes: str(b.notes, 5000), status: str(b.status), marketingConsent: bool(b.marketingConsent), name: str(b.name), phone: str(b.phone) });
    if (data.status && !['active','suspended'].includes(data.status)) throw bad('Invalid status');
    Object.assign(user, data);
    await user.save();
    await logActivity(actor, 'customer-update', 'User', id, Object.keys(data).join(', '));
    const { passwordHash, verifyTokenHash, verifyCodeHash, resetTokenHash, ...safe } = user.toObject();
    return json({ user: ser(safe), message: data.status === 'suspended' ? 'Customer suspended' : data.status === 'active' ? 'Customer activated' : 'Customer saved' });
  } catch (e) { return handle(e); }
}
