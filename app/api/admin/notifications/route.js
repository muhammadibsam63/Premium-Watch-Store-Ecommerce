import crypto from 'crypto';
import { connectDB } from '@/lib/db';
import { Notification, User } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, paging, ser, handle, bad, str } from '../_helpers';

export const dynamic = 'force-dynamic';

/* Admin notifications: broadcast to all active customers or one customer.
   Delivery = one persisted Notification row per recipient (each with
   their own read state), read by the customer in Account →
   Notifications (/api/account/notifications). Rows from one send share
   a broadcastId; every send is audit-logged. */

export async function GET(req) {
  try {
    await requireAdmin('notifications'); await connectDB();
    const { page, limit } = paging(req);
    const [rows, total, broadcasts, unread] = await Promise.all([
      Notification.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
        .populate('userId', 'name email').lean(),
      Notification.countDocuments(),
      Notification.aggregate([
        { $match: { broadcastId: { $exists: true, $ne: null } } },
        {
          $group: {
            _id: '$broadcastId', title: { $first: '$title' }, audience: { $first: '$audience' },
            sentByEmail: { $first: '$sentByEmail' }, recipients: { $sum: 1 },
            readCount: { $sum: { $cond: ['$read', 1, 0] } }, at: { $max: '$createdAt' },
          },
        },
        { $sort: { at: -1 } }, { $limit: 10 },
      ]),
      Notification.countDocuments({ read: false }),
    ]);
    return json({
      rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)),
      broadcasts: ser(broadcasts), stats: { total, unread, broadcasts: broadcasts.length },
    });
  } catch (e) { return handle(e); }
}

export async function POST(req) {
  try {
    const actor = await requireAdmin('notifications'); await connectDB();
    const b = await body(req);
    const title = str(b.title, 160), text = str(b.body, 2000), href = str(b.href, 300);
    if (!title || !text) throw bad('Title and message are required');
    if (href && !href.startsWith('/') && !/^https:\/\//i.test(href)) {
      throw bad('Link must start with “/” (site page) or “https://”');
    }
    let targets = [];
    let audience = 'one';
    if (b.audience === 'all') {
      audience = 'all';
      targets = (await User.find({ role: 'customer', status: 'active' }).select('_id').lean())
        .map((u) => u._id);
      if (!targets.length) throw bad('No active customers to notify yet', 409);
    } else if (b.userId) {
      const u = await User.findOne({ _id: b.userId, role: 'customer' }).select('_id').lean();
      if (!u) throw bad('Customer not found', 404);
      targets = [u._id];
    } else throw bad('Choose a customer or “all customers”');
    const broadcastId = crypto.randomUUID();
    await Notification.insertMany(targets.map((userId) => ({
      userId, title, body: text, href, audience, broadcastId, sentByEmail: actor.email,
    })));
    await logActivity(actor, audience === 'all' ? 'notify-broadcast' : 'notify', 'Notification',
      broadcastId, `${title} → ${targets.length} recipient(s)`);
    return json({
      sent: targets.length, broadcastId,
      message: audience === 'all'
        ? `Broadcast sent to ${targets.length} active customer(s) — it now appears in their account notifications`
        : 'Notification sent — it now appears in the customer’s account notifications',
    }, 201);
  } catch (e) { return handle(e); }
}
