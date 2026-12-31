import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { CustomerActivity, User } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { CUSTOMER_ACTIVITY_EVENTS } from '@/lib/utils';
import { json, paging, ser, handle } from '../_helpers';

// Customer Activity timeline (admin-only): login/account events with
// filters by event type, user search (name/email) and date range.
// IP is a truncated hash, user-agent truncated — see lib/customerActivity.
const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export async function GET(req) {
  try {
    await requireAdmin('customer_activity'); await connectDB();
    const { page, limit, q, params } = paging(req);
    const filter = {};
    const event = params.get('event');
    if (event && CUSTOMER_ACTIVITY_EVENTS[event]) filter.event = event;
    const userId = params.get('userId');
    if (userId && mongoose.isValidObjectId(userId)) filter.userId = userId;
    const from = params.get('from'); const to = params.get('to');
    if (from || to) {
      filter.createdAt = {};
      if (from && !Number.isNaN(Date.parse(from))) filter.createdAt.$gte = new Date(from);
      if (to && !Number.isNaN(Date.parse(to))) {
        const end = new Date(to); end.setUTCHours(23, 59, 59, 999);
        filter.createdAt.$lte = end;
      }
      if (!Object.keys(filter.createdAt).length) delete filter.createdAt;
    }
    if (q) {
      const rx = { $regex: escRx(q), $options: 'i' };
      const named = await User.find({ $or: [{ name: rx }, { email: rx }] })
        .select('_id').limit(200).lean();
      filter.$or = [{ email: rx }, { userId: { $in: named.map((u) => u._id) } }];
    }
    const [rows, total] = await Promise.all([
      CustomerActivity.find(filter).sort({ createdAt: -1 })
        .skip((page - 1) * limit).limit(limit).lean(),
      CustomerActivity.countDocuments(filter),
    ]);
    // Attach current account name/status for rows that reference a user.
    const ids = [...new Set(rows.map((r) => r.userId && String(r.userId)).filter(Boolean))];
    const users = ids.length
      ? await User.find({ _id: { $in: ids } }).select('name email status role').lean()
      : [];
    const byId = new Map(users.map((u) => [String(u._id), u]));
    const enriched = rows.map((r) => ({
      ...r,
      user: r.userId ? (byId.get(String(r.userId)) || null) : null,
    }));
    return json({
      rows: ser(enriched), total, page,
      pages: Math.max(1, Math.ceil(total / limit)),
      events: CUSTOMER_ACTIVITY_EVENTS,
    });
  } catch (e) { return handle(e); }
}
