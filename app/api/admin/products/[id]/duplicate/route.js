import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, ser, handle, bad } from '../../../_helpers';

export const dynamic = 'force-dynamic';

export async function POST(req, { params }) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const { id } = await params;
    const src = await Product.findById(id).lean();
    if (!src) throw bad('Product not found', 404);
    let n = 2; let sku; let slug;
    do { sku = `${src.sku}-COPY${n > 2 ? n : ''}`; slug = `${src.slug}-copy${n > 2 ? '-' + n : ''}`; n++; }
    while (await Product.exists({ $or: [{ sku }, { slug }] }));
    const copyNo = n - 1;
    const { _id, createdAt, updatedAt, views, soldCount, ...rest } = src;
    const doc = await Product.create({
      ...rest, name: `${src.name} (Copy)`, sku, slug, status: 'draft', featured: false, views: 0, soldCount: 0,
      variants: (src.variants || []).map((v) => ({ ...v, _id: undefined, sku: `${v.sku}-C${copyNo}` })),
    });
    await logActivity(actor, 'duplicate', 'Product', doc._id, `${src.name} (${src.sku}) → ${doc.sku} (draft)`);
    return json({ ...ser(doc), message: `Duplicated as draft “${doc.name}” (${doc.sku})` }, 201);
  } catch (e) { return handle(e); }
}
