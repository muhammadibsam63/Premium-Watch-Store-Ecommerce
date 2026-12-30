import { connectDB } from '@/lib/db';
import { ActivityLog, EmailLog } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { json, paging, ser, handle } from '../_helpers';

export async function GET(req) {
  try {
    await requireAdmin('logs'); await connectDB();
    const { page, limit, q, params } = paging(req);
    const which = params.get('type') === 'email' ? EmailLog : ActivityLog;
    const filter = {};
    if (q) { const rx = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      filter.$or = params.get('type') === 'email' ? [{ to: rx }, { subject: rx }, { template: rx }] : [{ actor: rx }, { action: rx }, { entity: rx }, { details: rx }]; }
    const [rows, total] = await Promise.all([
      which.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      which.countDocuments(filter),
    ]);
    return json({ rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) { return handle(e); }
}
