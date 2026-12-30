import { getSessionUser } from '@/lib/auth.js';
import { connectDB } from '@/lib/db.js';
import { Review, Product } from '@/lib/models.js';
import { serialize } from '@/lib/data.js';
import ReviewsList from '@/components/account/ReviewsList.js';
import { ownOrders } from '@/components/account/accountLib.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My Reviews — AUREVÉ' };

export default async function ReviewsPage() {
  const user = await getSessionUser();
  if (!user) return null;
  await connectDB();
  const [reviewsRaw, orders] = await Promise.all([
    Review.find({ userId: user._id }).sort({ createdAt: -1 }).lean(),
    ownOrders(user._id),
  ]);
  const slugs = [...new Set(reviewsRaw.map((r) => r.productSlug).filter(Boolean))];
  const products = slugs.length
    ? serialize(await Product.find({ slug: { $in: slugs } }).select('name slug images').lean())
    : [];
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const reviews = serialize(reviewsRaw).map((r) => ({
    ...r,
    productName: bySlug.get(r.productSlug)?.name || '',
    productImage: bySlug.get(r.productSlug)?.images?.[0]?.url || '',
  }));
  // Delivered pieces not yet reviewed → honest review prompts.
  const reviewed = new Set(slugs);
  const prompts = [];
  const seenPrompt = new Set();
  for (const o of orders.filter((x) => x.status === 'delivered')) {
    for (const item of o.items || []) {
      if (!item.slug || reviewed.has(item.slug) || seenPrompt.has(item.slug)) continue;
      seenPrompt.add(item.slug);
      prompts.push({
        slug: item.slug, name: item.name, image: item.image || '',
        orderNumber: o.orderNumber, deliveredAt: o.updatedAt || o.createdAt,
      });
    }
  }
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>My <em>Reviews</em></h1>
        <p>Your words on the timepieces you own, and their moderation status.</p>
      </div>
      <ReviewsList initial={reviews} prompts={prompts.slice(0, 4)} />
    </div>
  );
}
