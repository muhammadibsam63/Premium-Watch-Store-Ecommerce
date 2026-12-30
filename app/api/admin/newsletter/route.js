import { connectDB } from '@/lib/db';
import { Newsletter } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, paging, ser, handle, bad } from '../_helpers';

export async function GET(req) {
  try {
    await requireAdmin('newsletter'); await connectDB();
    const { page, limit, q, params } = paging(req);
    const filter = {};
    if (params.get('status')) filter.status = params.get('status');
    if (q) filter.email = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    const [rows, total, subscribed] = await Promise.all([
      Newsletter.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Newsletter.countDocuments(filter),
      Newsletter.countDocuments({ status: 'subscribed' }),
    ]);
    return json({ rows: ser(rows), total, subscribed, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) { return handle(e); }
}
export async function POST(req) {
  try {
    const actor = await requireAdmin('newsletter'); await connectDB();
    const email = String((await body(req)).email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email address');
    const doc = await Newsletter.findOneAndUpdate({ email }, { status: 'subscribed' }, { upsert: true, new: true });
    await logActivity(actor, 'subscribe', 'Newsletter', doc._id, email);
    return json({ row: ser(doc), message: `${email} subscribed` }, 201);
  } catch (e) { return handle(e); }
}
