import { connectDB } from '@/lib/db';
import { ContactMessage, User } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { json, paging, ser, handle } from '../_helpers';

export async function GET(req) {
  try {
    await requireAdmin('support'); await connectDB();
    const { page, limit, q, params } = paging(req);
    const filter = {};
    if (params.get('status')) filter.status = params.get('status');
    if (q) { const rx = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' }; filter.$or = [{ name: rx }, { email: rx }, { subject: rx }, { orderNumber: rx }]; }
    const [rows, total, staff] = await Promise.all([
      ContactMessage.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      ContactMessage.countDocuments(filter),
      User.find({ role: { $ne: 'customer' }, status: 'active' }).select('name email role').lean(),
    ]);
    return json({ rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)), staff: ser(staff) });
  } catch (e) { return handle(e); }
}
