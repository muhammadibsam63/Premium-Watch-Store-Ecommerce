import { connectDB } from '@/lib/db';
import { User, Order } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { SAFE_USER_FIELDS } from '@/lib/userAdmin';
import { json, paging, ser, handle } from '../_helpers';

// Legacy customers list — kept working for existing links/clients; the
// primary UI is now /admin/users (same data, richer query API). Projection
// is an allow-list so credential hashes can never leak.
export async function GET(req) {
  try {
    await requireAdmin('customers'); await connectDB();
    const { page, limit, q, params } = paging(req);
    const filter = { role: 'customer' };
    if (params.get('status')) filter.status = params.get('status');
    else filter.status = { $ne: 'deleted' };
    if (q) { const rx = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' }; filter.$or = [{ name: rx }, { email: rx }, { phone: rx }]; }
    const users = await User.find(filter).select(SAFE_USER_FIELDS.join(' ')).sort({ createdAt: -1 }).lean();
    const stats = await Order.aggregate([
      { $match: { status: { $nin: ['cancelled', 'refunded'] } } },
      { $group: { _id: '$userId', orders: { $sum: 1 }, spent: { $sum: '$total' }, lastOrderAt: { $max: '$createdAt' } } },
    ]);
    const map = new Map(stats.map((s) => [String(s._id), s]));
    let rows = users.map((u) => {
      const s = map.get(String(u._id)) || { orders: 0, spent: 0 };
      return { ...u, status: u.status || 'active', orderCount: s.orders, totalSpent: s.spent, ltv: s.spent, lastOrderAt: s.lastOrderAt || null };
    });
    const seg = params.get('segment');
    if (seg === 'repeat') rows = rows.filter((r) => r.orderCount >= 2);
    if (seg === 'no_orders') rows = rows.filter((r) => r.orderCount === 0);
    if (seg === 'high_value') rows = rows.filter((r) => r.totalSpent >= 500000);
    const total = rows.length;
    rows = rows.slice((page - 1) * limit, page * limit);
    return json({ rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) { return handle(e); }
}
