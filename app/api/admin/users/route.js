import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { karachiDayStart, canUserAction } from '@/lib/utils';
import { SAFE_USER_FIELDS } from '@/lib/userAdmin';
import { json, paging, ser, handle } from '../_helpers';

// Users list (Workstream A): server-side search/filter/sort/pagination with
// order count + spending from ONE aggregation ($lookup into orders) — no
// N+1. Deleted (anonymized) accounts are excluded unless status=deleted.
// Response also carries real overview stats computed over all customers.
const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  orders: { orderCount: -1, createdAt: -1 },
  spending: { totalSpent: -1, createdAt: -1 },
  last_login: { lastLoginAt: -1, createdAt: -1 },
};
const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function overviewStats() {
  const now = Date.now();
  const weekAgo = new Date(now - 7 * 86400000);
  const todayStart = karachiDayStart(new Date(now));
  const base = { role: 'customer', status: { $ne: 'deleted' } };
  const [total, active, suspended, pending, verified, new7d, recentlyActive, today, deleted] =
    await Promise.all([
      User.countDocuments(base),
      User.countDocuments({ ...base, status: 'active' }),
      User.countDocuments({ ...base, status: 'suspended' }),
      User.countDocuments({ ...base, status: 'pending' }),
      User.countDocuments({ ...base, emailVerified: true }),
      User.countDocuments({ ...base, createdAt: { $gte: weekAgo } }),
      User.countDocuments({ ...base, lastLoginAt: { $gte: weekAgo } }),
      User.countDocuments({ ...base, createdAt: { $gte: todayStart } }),
      User.countDocuments({ role: 'customer', status: 'deleted' }),
    ]);
  return {
    total, active, suspended, pending, deleted,
    verified, unverified: total - verified,
    newRegistrations7d: new7d, recentlyActive7d: recentlyActive,
    registeredToday: today, // Asia/Karachi calendar day
  };
}

export async function GET(req) {
  try {
    const actor = await requireAdmin('users'); await connectDB();
    const { page, limit, q, params } = paging(req);
    const match = { role: 'customer' };
    const status = params.get('status');
    if (status && ['pending', 'active', 'suspended', 'deleted'].includes(status)) match.status = status;
    else match.status = { $ne: 'deleted' };
    const verified = params.get('verified');
    if (verified === 'true') match.emailVerified = true;
    if (verified === 'false') match.emailVerified = { $ne: true };
    const from = params.get('from'); const to = params.get('to');
    if (from || to) {
      match.createdAt = {};
      if (from && !Number.isNaN(Date.parse(from))) match.createdAt.$gte = new Date(from);
      if (to && !Number.isNaN(Date.parse(to))) {
        const end = new Date(to); end.setUTCHours(23, 59, 59, 999);
        match.createdAt.$lte = end;
      }
      if (!Object.keys(match.createdAt).length) delete match.createdAt;
    }
    if (q) {
      const rx = { $regex: escRx(q), $options: 'i' };
      match.$or = [{ name: rx }, { email: rx }, { phone: rx }];
    }
    const segment = params.get('segment');
    const sort = SORTS[params.get('sort')] || SORTS.newest;
    const project = Object.fromEntries(SAFE_USER_FIELDS.map((f) => [f, 1]));
    const pipeline = [
      { $match: match },
      {
        $lookup: {
          from: 'orders', localField: '_id', foreignField: 'userId', as: '_ord',
          pipeline: [{
            $group: {
              _id: null,
              orderCount: { $sum: 1 },
              totalSpent: {
                $sum: { $cond: [{ $in: ['$status', ['cancelled', 'refunded']] }, 0, { $ifNull: ['$total', 0] }] },
              },
              lastOrderAt: { $max: '$createdAt' },
            },
          }],
        },
      },
      {
        $addFields: {
          orderCount: { $ifNull: [{ $arrayElemAt: ['$_ord.orderCount', 0] }, 0] },
          totalSpent: { $ifNull: [{ $arrayElemAt: ['$_ord.totalSpent', 0] }, 0] },
          lastOrderAt: { $ifNull: [{ $arrayElemAt: ['$_ord.lastOrderAt', 0] }, null] },
        },
      },
    ];
    if (segment === 'repeat') pipeline.push({ $match: { orderCount: { $gte: 2 } } });
    if (segment === 'no_orders') pipeline.push({ $match: { orderCount: 0 } });
    if (segment === 'high_value') pipeline.push({ $match: { totalSpent: { $gte: 500000 } } });
    pipeline.push(
      { $sort: sort },
      {
        $facet: {
          rows: [
            { $skip: (page - 1) * limit }, { $limit: limit },
            { $project: { ...project, orderCount: 1, totalSpent: 1, lastOrderAt: 1 } },
          ],
          total: [{ $count: 'n' }],
        },
      },
    );
    const [agg, stats] = await Promise.all([User.aggregate(pipeline), overviewStats()]);
    const rows = agg[0]?.rows || [];
    const total = agg[0]?.total?.[0]?.n || 0;
    return json({
      rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)), stats,
      capabilities: {
        edit: canUserAction(actor.role, 'edit'), suspend: canUserAction(actor.role, 'suspend'),
        delete: canUserAction(actor.role, 'delete'), export: canUserAction(actor.role, 'export'),
        markVerified: canUserAction(actor.role, 'mark_verified'),
      },
    });
  } catch (e) { return handle(e); }
}
