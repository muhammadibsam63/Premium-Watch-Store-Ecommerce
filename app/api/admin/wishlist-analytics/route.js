import { connectDB } from '@/lib/db';
import { Wishlist, Product } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { json, ser, handle } from '../_helpers';

/* Real Wishlist records only: counts, most-wishlisted products, and how
   many wishlists belong to accounts vs guests. */
export async function GET() {
  try {
    await requireAdmin('marketing'); await connectDB();
    const [total, withItems, accountLists, guestLists, top] = await Promise.all([
      Wishlist.countDocuments(),
      Wishlist.countDocuments({ 'productIds.0': { $exists: true } }),
      Wishlist.countDocuments({ userId: { $exists: true, $ne: null } }),
      Wishlist.countDocuments({ guestId: { $exists: true, $ne: null } }),
      Wishlist.aggregate([
        { $unwind: '$productIds' },
        { $group: { _id: '$productIds', wishlists: { $sum: 1 } } },
        { $sort: { wishlists: -1 } }, { $limit: 20 },
      ]),
    ]);
    const totalItems = top.length
      ? (await Wishlist.aggregate([{ $unwind: '$productIds' }, { $count: 'n' }]))[0]?.n || 0
      : 0;
    const products = await Product.find({ _id: { $in: top.map((t) => t._id) } })
      .select('name slug sku price salePrice stock status images soldCount').lean();
    const byId = Object.fromEntries(products.map((p) => [String(p._id), p]));
    return json({
      total, withItems, accountLists, guestLists, totalItems,
      avgItems: withItems ? Math.round((totalItems / withItems) * 10) / 10 : 0,
      top: ser(top.map((t) => ({ wishlists: t.wishlists, product: byId[String(t._id)] || null }))
        .filter((t) => t.product)),
    });
  } catch (e) { return handle(e); }
}
