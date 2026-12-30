import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, paging, ser, handle } from '../_helpers';
import { cleanProduct, validateProduct, assertUniqueProduct } from '../_product';

export async function GET(req) {
  try {
    await requireAdmin('products'); await connectDB();
    const { page, limit, q, params } = paging(req);
    const filter = {};
    if (params.get('status')) filter.status = params.get('status');
    if (params.get('collection')) filter.collectionSlug = params.get('collection');
    if (params.get('category')) filter.categorySlugs = params.get('category');
    if (q) filter.$or = ['name','sku','slug'].map((f) => ({ [f]: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }));
    const [rows, total] = await Promise.all([
      Product.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);
    return json({ rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) { return handle(e); }
}
export async function POST(req) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const data = cleanProduct(await body(req));
    validateProduct(data);
    await assertUniqueProduct(data);
    const doc = await Product.create(data);
    await logActivity(actor, 'create', 'Product', doc._id, doc.name);
    return json(ser(doc), 201);
  } catch (e) { return handle(e); }
}
