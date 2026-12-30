import { getSessionUser } from '@/lib/auth.js';
import { connectDB } from '@/lib/db.js';
import { Wishlist, Product } from '@/lib/models.js';
import { serialize } from '@/lib/data.js';
import WishlistGrid from '@/components/account/WishlistGrid.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My Wishlist — AUREVÉ' };

export default async function WishlistPage() {
  const user = await getSessionUser();
  if (!user) return null;
  await connectDB();
  const wish = await Wishlist.findOne({ userId: user._id }).lean();
  const products = wish?.productIds?.length
    ? serialize(await Product.find({ _id: { $in: wish.productIds }, status: 'published' }).lean())
    : [];
  // Preserve wishlist order
  const order = new Map((wish?.productIds || []).map((id, i) => [String(id), i]));
  products.sort((a, b) => (order.get(String(a._id)) ?? 0) - (order.get(String(b._id)) ?? 0));
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>My <em>Wishlist</em></h1>
        <p>The pieces you are saving for — with live price and availability, ready for your bag.</p>
      </div>
      <WishlistGrid initial={products} />
    </div>
  );
}
