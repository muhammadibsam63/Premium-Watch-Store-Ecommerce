import { connectDB } from '@/lib/db';
import { WatchConfig, User } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { json, paging, ser, handle } from '../../_helpers';

export const dynamic = 'force-dynamic';

/** GET /api/admin/customizer/configs?q=&page=&limit=
 *  Saved Build-Your-Watch configurations (account + guest), newest
 *  first, with owner and total price. Read-only in admin. */
export async function GET(req) {
  try {
    await requireAdmin('customizer'); await connectDB();
    const { page, limit, q } = paging(req);
    const filter = {};
    if (q) {
      const rx = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      filter.$or = [{ name: rx }];
    }
    const [rows, total, agg] = await Promise.all([
      WatchConfig.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      WatchConfig.countDocuments(filter),
      WatchConfig.aggregate([{
        $group: {
          _id: null, total: { $sum: 1 },
          account: { $sum: { $cond: [{ $ne: [{ $ifNull: ['$userId', null] }, null] }, 1, 0] } },
          avgPrice: { $avg: '$totalPrice' },
        },
      }]),
    ]);
    const userIds = [...new Set(rows.map((r) => r.userId && String(r.userId)).filter(Boolean))];
    const users = userIds.length
      ? await User.find({ _id: { $in: userIds } }).select('name email').lean() : [];
    const uById = Object.fromEntries(users.map((u) => [String(u._id), u]));
    const s = agg[0] || { total: 0, account: 0, avgPrice: 0 };
    return json({
      rows: ser(rows.map((r) => ({
        ...r,
        owner: r.userId && uById[String(r.userId)]
          ? { type: 'account', name: uById[String(r.userId)].name, email: uById[String(r.userId)].email }
          : { type: 'guest', name: 'Guest', email: '' },
      }))),
      total, page, pages: Math.max(1, Math.ceil(total / limit)),
      stats: { total: s.total, account: s.account, guest: s.total - s.account, avgPrice: Math.round(s.avgPrice || 0) },
    });
  } catch (e) { return handle(e); }
}
