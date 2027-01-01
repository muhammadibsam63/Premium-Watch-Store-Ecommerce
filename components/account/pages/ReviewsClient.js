'use client';
import ReviewsList from '@/components/account/ReviewsList.js';
import { api, useAccountData, AccountState, asList, optional } from '@/components/account/clientAccount.js';

export default function ReviewsClient() {
  const { loading, error, data, retry } = useAccountData(async () => {
    const [reviewsD, ordersD, productsD] = await Promise.all([
      api('/api/account/reviews'),
      optional(api('/api/account/orders'), { orders: [] }),
      optional(api('/api/public/products?limit=500'), { products: [] }),
    ]);
    const bySlug = new Map(asList(productsD, 'products').map((p) => [p.slug, p]));
    const reviews = asList(reviewsD, 'reviews').map((r) => ({
      ...r,
      productName: bySlug.get(r.productSlug)?.name || '',
      productImage: bySlug.get(r.productSlug)?.images?.[0]?.url || '',
    }));
    // Delivered pieces not yet reviewed → honest review prompts.
    const reviewed = new Set(reviews.map((r) => r.productSlug).filter(Boolean));
    const prompts = [];
    const seenPrompt = new Set();
    for (const o of asList(ordersD, 'orders').filter((x) => x.status === 'delivered')) {
      for (const item of o.items || []) {
        if (!item.slug || reviewed.has(item.slug) || seenPrompt.has(item.slug)) continue;
        seenPrompt.add(item.slug);
        prompts.push({
          slug: item.slug, name: item.name, image: item.image || '',
          orderNumber: o.orderNumber, deliveredAt: o.updatedAt || o.createdAt,
        });
      }
    }
    return { reviews, prompts: prompts.slice(0, 4) };
  });
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>My <em>Reviews</em></h1>
        <p>Your words on the timepieces you own, and their moderation status.</p>
      </div>
      {loading || error || !data
        ? <AccountState loading={loading} error={error} retry={retry} />
        : <ReviewsList initial={data.reviews} prompts={data.prompts} />}
    </div>
  );
}
