import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, ser, handle, bad } from '../../_helpers';
import { cleanProduct, validateProduct, assertUniqueProduct } from '../../_product';

export async function GET(req, { params }) {
  try {
    await requireAdmin('products'); await connectDB();
    const { id } = await params;
    const doc = await Product.findById(id).lean();
    if (!doc) throw bad('Product not found', 404);
    return json(ser(doc));
  } catch (e) { return handle(e); }
}
export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const { id } = await params;
    const existing = await Product.findById(id);
    if (!existing) throw bad('Product not found', 404);
    const data = cleanProduct(await body(req));
    const merged = { ...existing.toObject(), ...data };
    validateProduct(merged);
    await assertUniqueProduct(merged, id);
    Object.assign(existing, data);
    await existing.save();
    await logActivity(actor, 'update', 'Product', id, existing.name);
    return json(ser(existing));
  } catch (e) { return handle(e); }
}
export async function DELETE(req, { params }) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const { id } = await params;
    const doc = await Product.findByIdAndDelete(id);
    if (!doc) throw bad('Product not found', 404);
    await logActivity(actor, 'delete', 'Product', id, doc.name);
    return json({ deleted: true, id });
  } catch (e) { return handle(e); }
}
