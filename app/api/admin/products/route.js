import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, paging, ser, handle } from '../_helpers';
import { cleanProduct, validateProduct, assertUniqueProduct } from '../_product';
import { productFilterFromParams, listProducts, catalogueMeta, canDeleteProducts } from '../_bi';

export const dynamic = 'force-dynamic';

/** GET /api/admin/products — server-side search/filter/sort/pagination.
 *  q (name/SKU/slug), status, collection, category, stock=in|low|out,
 *  featured=true|false, minPrice, maxPrice, sort, page, limit.
 *  Rows carry soldQty counted from real order lines; meta carries the
 *  catalogue overview stats + category/collection lists for the filters. */
export async function GET(req) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const { page, limit, params } = paging(req);
    const filter = productFilterFromParams(params);
    const sort = params.get('sort') || 'updated_desc';
    const [{ rows, total }, meta] = await Promise.all([
      listProducts({ filter, sortKey: sort, page, limit }),
      catalogueMeta(),
    ]);
    return json({
      rows: ser(rows), total, page, limit,
      pages: Math.max(1, Math.ceil(total / limit)),
      stats: meta.stats, categories: meta.categories, collections: meta.collections,
      canDelete: canDeleteProducts(actor.role), role: actor.role,
    });
  } catch (e) { return handle(e); }
}

export async function POST(req) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const data = cleanProduct(await body(req));
    validateProduct(data);
    await assertUniqueProduct(data);
    const doc = await Product.create(data);
    await logActivity(actor, 'create', 'Product', doc._id, `${doc.name} (${doc.sku}) · ${doc.status}`);
    return json(ser(doc), 201);
  } catch (e) { return handle(e); }
}
