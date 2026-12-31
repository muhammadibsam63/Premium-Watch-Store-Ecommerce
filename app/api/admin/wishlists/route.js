import { connectDB } from '@/lib/db';
import { Wishlist, Product, User } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { json, paging, ser, handle } from '../_helpers';

export const dynamic = 'force-dynamic';

/** GET /api/admin/wishlists?q=&page=&limit=
 *  Real wishlist records flattened to one row per wishlisted product:
 *  product, owner (account or guest), wishlist created/updated dates.
 *  Note: wishlist items have no per-item timestamp in the schema, so
 *  dates shown are the wishlist's own created/updated dates.
 *  Plus analytics: totals, account vs guest, most-wishlisted products. */
export async function GET(req) {
  try {
    await requireAdmin('wishlists'); await connectDB();
    const { page, limit, q } = paging(req);
    const [total, withItems, accountLists, guestLists, top, itemAgg] = await Promise.all([
      Wishlist.countDocuments(),
      Wishlist.countDocuments({ 'productIds.0': { $exists: true } }),
      Wishlist.countDocuments({ userId: { $exists: true, $ne: null } }),
      Wishlist.countDocuments({ guestId: { $exists: true, $ne: null }, $or: [{ userId: null }, { userId: { $exists: false } }] }),
      Wishlist.aggregate([
        { $unwind: '$productIds' },
        { $group: { _id: '$productIds', wishlists: { $sum: 1 } } },
        { $sort: { wishlists: -1 } }, { $limit: 20 },
      ]),
      Wishlist.aggregate([{ $unwind: '$productIds' }, { $count: 'n' }]),
    ]);
    const totalItems = itemAgg[0]?.n || 0;

    // Flatten records (bounded scan; wishlists are small documents).
    const lists = await Wishlist.find({ 'productIds.0': { $exists: true } })
      .sort({ updatedAt: -1 }).limit(500).lean();
    const productIds = [...new Set(lists.flatMap((l) => (l.productIds || []).map(String)))];
    const userIds = [...new Set(lists.map((l) => l.userId && String(l.userId)).filter(Boolean))];
    const [products, users] = await Promise.all([
      Product.find({ _id: { $in: productIds } })
        .select('name slug sku price salePrice stock status images').lean(),
      User.find({ _id: { $in: userIds } }).select('name email status').lean(),
    ]);
    const pById = Object.fromEntries(products.map((p) => [String(p._id), p]));
    const uById = Object.fromEntries(users.map((u) => [String(u._id), u]));
    const countByProduct = Object.fromEntries(top.map((t) => [String(t._id), t.wishlists]));

    let records = lists.flatMap((l) => (l.productIds || []).map((pid) => {
      const p = pById[String(pid)] || null;
      const u = l.userId ? uById[String(l.userId)] || null : null;
      return {
        id: `${l._id}:${pid}`,
        wishlistId: String(l._id),
        product: p ? {
          id: String(p._id), name: p.name, slug: p.slug, sku: p.sku,
          price: p.salePrice && p.salePrice < p.price ? p.salePrice : p.price,
          stock: p.stock, status: p.status, image: p.images?.[0]?.url || '',
          wishlists: countByProduct[String(pid)] || 1,
        } : null,
        owner: u
          ? { type: 'account', id: String(u._id), name: u.name, email: u.email, status: u.status }
          : { type: 'guest', name: 'Guest', email: '' },
        itemCount: (l.productIds || []).length,
        createdAt: l.createdAt, updatedAt: l.updatedAt,
      };
    })).filter((r) => r.product);

    if (q) {
      const needle = q.toLowerCase();
      records = records.filter((r) => [r.product.name, r.product.sku, r.product.slug,
        r.owner.name, r.owner.email].join(' ').toLowerCase().includes(needle));
    }
    const totalRecords = records.length;
    const rows = records.slice((page - 1) * limit, page * limit);
    const topProducts = top.map((t) => {
      const p = pById[String(t._id)];
      return p ? {
        wishlists: t.wishlists,
        product: {
          id: String(p._id), name: p.name, slug: p.slug, sku: p.sku,
          price: p.salePrice && p.salePrice < p.price ? p.salePrice : p.price,
          stock: p.stock, status: p.status, image: p.images?.[0]?.url || '',
        },
      } : null;
    }).filter(Boolean);

    return json({
      rows: ser(rows), total: totalRecords, page,
      pages: Math.max(1, Math.ceil(totalRecords / limit)),
      stats: {
        total, withItems, accountLists, guestLists, totalItems,
        avgItems: withItems ? Math.round((totalItems / withItems) * 10) / 10 : 0,
        distinctProducts: top.length,
      },
      top: ser(topProducts),
    });
  } catch (e) { return handle(e); }
}
