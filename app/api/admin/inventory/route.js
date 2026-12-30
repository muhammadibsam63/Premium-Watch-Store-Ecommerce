import { connectDB } from '@/lib/db';
import { Product, InventoryTx } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, paging, ser, handle, bad } from '../_helpers';

export async function GET(req) {
  try {
    await requireAdmin('inventory'); await connectDB();
    const { page, limit, q, params } = paging(req);
    const filter = {};
    if (q) filter.$or = ['name','sku'].map((f) => ({ [f]: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }));
    if (params.get('level') === 'out') filter.stock = 0;
    if (params.get('level') === 'low') filter.$expr = { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', '$lowStockThreshold'] }] };
    const [rows, total, history] = await Promise.all([
      Product.find(filter).select('name sku slug stock lowStockThreshold status variants images').sort({ stock: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      Product.countDocuments(filter),
      InventoryTx.find().sort({ createdAt: -1 }).limit(40).lean(),
    ]);
    return json({ rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)), history: ser(history) });
  } catch (e) { return handle(e); }
}

/** Adjust stock: { productId, variantSku?, change, reason } or { productId, variantSku?, setTo, reason } */
export async function POST(req) {
  try {
    const actor = await requireAdmin('inventory'); await connectDB();
    const b = await body(req);
    if (!b.productId) throw bad('productId is required');
    if (!b.reason?.trim()) throw bad('A reason is required for stock adjustments');
    const product = await Product.findById(b.productId);
    if (!product) throw bad('Product not found', 404);
    const variant = b.variantSku ? product.variants.find((v) => v.sku === b.variantSku) : null;
    if (b.variantSku && !variant) throw bad('Variant not found on this product', 404);
    const current = variant ? variant.stock : product.stock;
    const target = b.setTo != null ? Number(b.setTo) : current + Number(b.change || 0);
    if (!Number.isFinite(target) || target < 0) throw bad('Resulting stock cannot be negative');
    const change = target - current;
    if (change === 0) throw bad('No change to apply');
    if (variant) { variant.stock = target; product.stock = Math.max(0, product.stock + change); }
    else product.stock = target;
    await product.save();
    await InventoryTx.create({ productId: product._id, productName: product.name, sku: b.variantSku || product.sku, change, stockAfter: product.stock, reason: b.reason.trim(), by: actor.email });
    await logActivity(actor, 'stock-adjust', 'Product', product._id, `${change > 0 ? '+' : ''}${change} ${b.variantSku || ''} — ${b.reason}`);
    return json({ product: ser(product), message: `Stock ${change > 0 ? 'increased' : 'decreased'} by ${Math.abs(change)}` });
  } catch (e) { return handle(e); }
}
