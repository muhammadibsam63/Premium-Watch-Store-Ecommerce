import { connectDB } from '@/lib/db';
import { Notification, User } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, paging, ser, handle, bad, str } from '../_helpers';

export async function GET(req) {
  try {
    await requireAdmin('notifications'); await connectDB();
    const { page, limit } = paging(req);
    const [rows, total] = await Promise.all([
      Notification.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('userId', 'name email').lean(),
      Notification.countDocuments(),
    ]);
    return json({ rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) { return handle(e); }
}
export async function POST(req) {
  try {
    const actor = await requireAdmin('notifications'); await connectDB();
    const b = await body(req);
    const title = str(b.title), text = str(b.body, 2000), href = str(b.href);
    if (!title || !text) throw bad('Title and message are required');
    let targets = [];
    if (b.audience === 'all') {
      targets = (await User.find({ role: 'customer', status: 'active' }).select('_id').lean()).map((u) => u._id);
      if (!targets.length) throw bad('No active customers to notify yet', 409);
    } else if (b.userId) {
      const u = await User.findById(b.userId).select('_id').lean();
      if (!u) throw bad('Customer not found', 404);
      targets = [u._id];
    } else throw bad('Choose a customer or “all customers”');
    await Notification.insertMany(targets.map((userId) => ({ userId, title, body: text, href })));
    await logActivity(actor, 'notify', 'Notification', '', `${title} → ${targets.length} recipient(s)`);
    return json({ sent: targets.length, message: `Notification sent to ${targets.length} customer(s)` }, 201);
  } catch (e) { return handle(e); }
}
