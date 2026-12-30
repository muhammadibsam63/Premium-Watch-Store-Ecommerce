import { connectDB } from '@/lib/db';
import { Order } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { json, paging, ser, handle } from '../_helpers';

export async function GET(req) {
  try {
    await requireAdmin('orders'); await connectDB();
    const { page, limit, q, params } = paging(req);
    const filter = {};
    if (params.get('status')) filter.status = params.get('status');
    if (params.get('payment')) filter.paymentStatus = params.get('payment');
    if (q) {
      const rx = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      filter.$or = [{ orderNumber: rx }, { 'customer.name': rx }, { 'customer.email': rx }, { 'customer.phone': rx }, { trackingNumber: rx }];
    }
    const [rows, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Order.countDocuments(filter),
    ]);
    return json({ rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) { return handle(e); }
}
