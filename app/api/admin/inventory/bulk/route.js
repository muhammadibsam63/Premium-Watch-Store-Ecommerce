import { connectDB } from '@/lib/db';
import { Product, InventoryTx } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, handle, bad } from '../../_helpers';

/** Bulk set stock: { updates: [{productId, stock}], reason } */
export async function POST(req) {
  try {
    const actor = await requireAdmin('inventory'); await connectDB();
    const { updates, reason } = await body(req);
    if (!Array.isArray(updates) || !updates.length) throw bad('No stock updates supplied');
    let changed = 0; const errors = [];
    for (const u of updates) {
      try {
        const p = await Product.findById(u.productId);
        if (!p) { errors.push('Product not found'); continue; }
        const target = Number(u.stock);
        if (!Number.isFinite(target) || target < 0) { errors.push(`${p.name}: invalid stock`); continue; }
        const change = target - p.stock;
        if (!change) continue;
        p.stock = target; await p.save();
        await InventoryTx.create({ productId: p._id, productName: p.name, sku: p.sku, change, stockAfter: target, reason: reason || 'Bulk stock update', by: actor.email });
        changed++;
      } catch (e) { errors.push(e.message); }
    }
    await logActivity(actor, 'bulk-stock', 'Product', '', `${changed} updated`);
    return json({ changed, errors, message: `${changed} product(s) updated${errors.length ? `, ${errors.length} failed` : ''}` });
  } catch (e) { return handle(e); }
}
