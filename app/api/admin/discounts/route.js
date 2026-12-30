import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, ser, handle, bad, paging } from '../_helpers';

/* Product-sale discounts. There is no separate Discount model: a sale is
   Product.salePrice below Product.price (the compare-at price), which is
   exactly what productPrice()/discountPct() and checkout already charge.
   Coupons (codes) stay in /admin/coupons. */
const onSale = (p) => p.salePrice != null && p.salePrice < p.price;
const view = (p) => ({
  ...p,
  onSale: onSale(p),
  discountPct: onSale(p) ? Math.round((1 - p.salePrice / p.price) * 100) : 0,
  saving: onSale(p) ? p.price - p.salePrice : 0,
});

export async function GET(req) {
  try {
    await requireAdmin('discounts'); await connectDB();
    const { q, params } = paging(req);
    const filter = {};
    if (params.get('collection')) filter.collectionSlug = params.get('collection');
    if (params.get('category')) filter.categorySlugs = params.get('category');
    if (q) filter.$or = ['name', 'sku', 'slug'].map((f) => ({ [f]: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }));
    const rows = await Product.find(filter).sort({ name: 1 })
      .select('name slug sku price salePrice stock status collectionSlug categorySlugs images soldCount').lean();
    const all = rows.map(view);
    const saleOnly = params.get('sale') === '1';
    return json({
      rows: ser(saleOnly ? all.filter((p) => p.onSale) : all),
      total: all.length,
      onSaleCount: all.filter((p) => p.onSale).length,
      avgDiscountPct: all.some((p) => p.onSale)
        ? Math.round(all.filter((p) => p.onSale).reduce((s, p) => s + p.discountPct, 0) / all.filter((p) => p.onSale).length)
        : 0,
    });
  } catch (e) { return handle(e); }
}

/**
 * PATCH one product: { id, salePrice } (null clears) or { id, percent }.
 * POST bulk: { ids: [...], percent } or { ids: [...], clear: true }.
 */
async function applyDiscount(actor, ids, { percent, salePrice, clear }) {
  const products = await Product.find({ _id: { $in: ids } });
  if (!products.length) throw bad('No matching products', 404);
  let changed = 0;
  for (const p of products) {
    if (clear) {
      if (p.salePrice != null) { p.salePrice = null; changed++; await p.save(); }
      continue;
    }
    let next;
    if (percent != null) {
      const pct = Number(percent);
      if (Number.isNaN(pct) || pct <= 0 || pct >= 100) throw bad('Discount percent must be between 1 and 99');
      next = Math.round(p.price * (1 - pct / 100));
    } else {
      next = Number(salePrice);
      if (Number.isNaN(next) || next < 0) throw bad('Sale price must be 0 or more');
      if (next >= p.price) throw bad(`Sale price must be lower than the regular price (${p.name}: PKR ${p.price.toLocaleString()})`);
    }
    if (next !== p.salePrice) { p.salePrice = next; changed++; await p.save(); }
  }
  await logActivity(actor, clear ? 'discount-clear' : 'discount-apply', 'Product', ids.join(','),
    `${changed} product(s)${percent != null ? ` at ${percent}% off` : ''}`);
  return changed;
}

export async function PATCH(req) {
  try {
    const actor = await requireAdmin('discounts'); await connectDB();
    const b = await body(req);
    if (!b.id) throw bad('Product id is required');
    const clear = b.salePrice === null || b.clear === true;
    const changed = await applyDiscount(actor, [b.id], { percent: b.percent, salePrice: b.salePrice, clear });
    const p = await Product.findById(b.id).select('name slug sku price salePrice stock status collectionSlug images').lean();
    return json({ product: ser(view(p)), changed, message: clear ? 'Sale price removed' : 'Sale price saved' });
  } catch (e) { return handle(e); }
}

export async function POST(req) {
  try {
    const actor = await requireAdmin('discounts'); await connectDB();
    const b = await body(req);
    const ids = Array.isArray(b.ids) ? b.ids.filter(Boolean) : [];
    if (!ids.length) throw bad('Select at least one product');
    if (ids.length > 200) throw bad('Too many products in one request (max 200)');
    const changed = await applyDiscount(actor, ids, { percent: b.percent, clear: b.clear === true });
    return json({ changed, message: b.clear ? `Sale removed from ${changed} product(s)` : `${b.percent}% sale applied to ${changed} product(s)` });
  } catch (e) { return handle(e); }
}
