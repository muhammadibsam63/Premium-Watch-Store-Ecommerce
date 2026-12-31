import { connectDB } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { Order, User } from '@/lib/models';
import { json, handle } from '../_helpers';
import { parseRange, getDashboardData } from '../_bi';

export const dynamic = 'force-dynamic';

/** GET /api/admin/dashboard?range=today|7|30|90|custom&from=YYYY-MM-DD&to=YYYY-MM-DD
 *  All analytics are aggregated server-side from live orders/users/products
 *  for the selected Asia/Karachi date range. Stream C adds two additive,
 *  backwards-compatible enrichments for the Command Center dashboard:
 *   · stats.previous — the equal-length period immediately before the
 *     selected range (real revenue / orders / new customers), so trend
 *     percentages are computed from live records, never estimated.
 *   · recentOrders[].product / productImage — first order line, so the
 *     recent-orders rows can name what was actually bought. */
export async function GET(req) {
  try {
    await requireAdmin('dashboard'); await connectDB();
    const range = parseRange(new URL(req.url).searchParams);
    const data = await getDashboardData(range);

    const spanMs = range.end.getTime() - range.start.getTime();
    const prevEnd = range.start;
    const prevStart = new Date(prevEnd.getTime() - spanMs);
    const prevRange = { createdAt: { $gte: prevStart, $lt: prevEnd } };

    const [prevOrders, prevNewCustomers, orderLines] = await Promise.all([
      Order.aggregate([
        { $match: prevRange },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            validOrders: {
              $sum: { $cond: [{ $in: ['$status', ['cancelled', 'refunded']] }, 0, 1] },
            },
            revenue: {
              $sum: {
                $cond: [
                  { $in: ['$status', ['cancelled', 'refunded']] }, 0,
                  { $ifNull: ['$total', 0] },
                ],
              },
            },
          },
        },
      ]),
      User.countDocuments({ role: 'customer', status: { $ne: 'pending' }, ...prevRange }),
      data.recentOrders.length
        ? Order.find({ _id: { $in: data.recentOrders.map((o) => o.id) } })
          .select('items.name items.qty items.image').lean()
        : Promise.resolve([]),
    ]);

    const prev = prevOrders[0] || { totalOrders: 0, validOrders: 0, revenue: 0 };
    data.stats.previous = {
      revenue: prev.revenue,
      totalOrders: prev.totalOrders,
      validOrders: prev.validOrders,
      aov: prev.validOrders ? Math.round(prev.revenue / prev.validOrders) : 0,
      newCustomers: prevNewCustomers,
      from: prevStart.toISOString(),
      to: prevEnd.toISOString(),
    };

    const lineById = Object.fromEntries(orderLines.map((o) => [String(o._id), o.items || []]));
    data.recentOrders = data.recentOrders.map((o) => {
      const items = lineById[o.id] || [];
      const first = items[0];
      return {
        ...o,
        product: first
          ? `${first.name || 'Timepiece'}${items.length > 1 ? ` +${items.length - 1} more` : ''}`
          : '—',
        productImage: first?.image || '',
      };
    });

    return json(data);
  } catch (e) { return handle(e); }
}
