import { connectDB } from '@/lib/db';
import { InventoryTx, Product } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, ser, handle, bad } from '../../_helpers';
import { cleanProduct, validateProduct, assertUniqueProduct } from '../../_product';
import { assertCanDeleteProducts, soldQtyBySlug } from '../../_bi';

export const dynamic = 'force-dynamic';

export async function GET(req, { params }) {
  try {
    await requireAdmin('products'); await connectDB();
    const { id } = await params;
    const doc = await Product.findById(id).lean();
    if (!doc) throw bad('Product not found', 404);
    const sold = await soldQtyBySlug([doc.slug]);
    return json({ ...ser(doc), soldQty: sold[doc.slug]?.soldQty || 0 });
  } catch (e) { return handle(e); }
}

/** PATCH — full editor saves and quick actions (publish/unpublish, feature
 *  toggle, inline stock) all land here. Stock changes write an inventory
 *  transaction; every change is audit-logged with the fields touched. */
export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const { id } = await params;
    const existing = await Product.findById(id);
    if (!existing) throw bad('Product not found', 404);
    const raw = await body(req);
    const data = cleanProduct(raw);
    if (!Object.keys(data).length) throw bad('Nothing to update');
    const merged = { ...existing.toObject(), ...data };
    validateProduct(merged);
    await assertUniqueProduct(merged, id);
    const stockBefore = existing.stock ?? 0;
    Object.assign(existing, data);
    await existing.save();
    if (data.stock != null && data.stock !== stockBefore) {
      await InventoryTx.create({
        productId: existing._id, productName: existing.name, sku: existing.sku,
        change: data.stock - stockBefore, stockAfter: data.stock,
        reason: raw.stockReason ? String(raw.stockReason).slice(0, 200) : 'Admin stock update',
        by: actor.email,
      }).catch(() => {});
    }
    const action = data.status && Object.keys(data).length === 1 ? (data.status === 'published' ? 'publish' : 'unpublish')
      : data.featured != null && Object.keys(data).length === 1 ? (data.featured ? 'feature' : 'unfeature')
      : data.stock != null && Object.keys(data).length === 1 ? 'stock-update' : 'update';
    await logActivity(actor, action, 'Product', id,
      `${existing.name} (${existing.sku}) · ${Object.keys(data).join(', ')}${data.stock != null ? ` · stock ${stockBefore} → ${data.stock}` : ''}`);
    const sold = await soldQtyBySlug([existing.slug]);
    return json({ ...ser(existing), soldQty: sold[existing.slug]?.soldQty || 0 });
  } catch (e) { return handle(e); }
}

/** DELETE — restricted to super_admin/admin (see _bi.js role matrix). */
export async function DELETE(req, { params }) {
  try {
    const actor = await requireAdmin('products');
    assertCanDeleteProducts(actor);
    await connectDB();
    const { id } = await params;
    const doc = await Product.findByIdAndDelete(id);
    if (!doc) throw bad('Product not found', 404);
    await logActivity(actor, 'delete', 'Product', id, `${doc.name} (${doc.sku})`);
    return json({ deleted: true, id, message: `“${doc.name}” deleted` });
  } catch (e) { return handle(e); }
}
