import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { handle, bad } from '../../_helpers';
import { productFilterFromParams, soldQtyBySlug, productToCsvRow, toCSV, PRODUCT_SORTS } from '../../_bi';

export const dynamic = 'force-dynamic';

const MAX_EXPORT = 5000;

/** GET /api/admin/products/export?<same filters as the catalogue list>
 *  Streams every matching product as CSV (not just the visible page),
 *  including soldQty from real order lines. Columns round-trip through
 *  the import endpoint. */
export async function GET(req) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const params = new URL(req.url).searchParams;
    const filter = productFilterFromParams(params);
    const sortKey = params.get('sort') || 'updated_desc';
    const sort = PRODUCT_SORTS[sortKey] && !sortKey.startsWith('sold') ? PRODUCT_SORTS[sortKey] : { updatedAt: -1 };
    const total = await Product.countDocuments(filter);
    if (total > MAX_EXPORT) throw bad(`Export is limited to ${MAX_EXPORT} products — narrow the filters (currently ${total} match).`);
    const rows = await Product.find(filter).sort(sort).limit(MAX_EXPORT).lean();
    const sold = await soldQtyBySlug(rows.map((r) => r.slug));
    const csv = toCSV(rows.map((p) => productToCsvRow({ ...p, soldQty: sold[p.slug]?.soldQty || 0 })));
    await logActivity(actor, 'export', 'Product', '', `${rows.length} product(s) exported to CSV`);
    const stamp = new Date().toISOString().slice(0, 10);
    return new Response(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="aureve-products-${stamp}.csv"`,
        'X-Export-Count': String(rows.length),
      },
    });
  } catch (e) { return handle(e); }
}
