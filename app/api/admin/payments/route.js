import { connectDB } from '@/lib/db';
import { PaymentTx, Order } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { json, paging, ser, handle } from '../_helpers';

export async function GET(req) {
  try {
    await requireAdmin('orders'); await connectDB();
    const { page, limit, params } = paging(req);
    const filter = params.get('status') ? { status: params.get('status') } : {};
    const [rows, total, cod] = await Promise.all([
      PaymentTx.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      PaymentTx.countDocuments(filter),
      Order.aggregate([
        { $match: { paymentMethod: 'cod' } },
        { $group: { _id: '$paymentStatus', count: { $sum: 1 }, amount: { $sum: '$total' } } },
      ]),
    ]);
    return json({ rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)), cod });
  } catch (e) { return handle(e); }
}
