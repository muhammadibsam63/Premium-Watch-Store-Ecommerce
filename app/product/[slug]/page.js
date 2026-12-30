import { notFound } from 'next/navigation';
import ProductDetail from '@/components/ProductDetail';
import { getProductBySlug, getProducts, ratingMap, serialize } from '@/lib/data';
import { connectDB } from '@/lib/db';
import { Review, Question, Product, Order, Collection } from '@/lib/models';
import { productPrice } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }) {
  const { slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) return {};
  return {
    title: p.seoTitle || p.name,
    description: p.seoDescription || p.description,
    openGraph: { title: `${p.name} | AUREVÉ`, description: p.description, images: [p.images?.[0]?.url].filter(Boolean) },
  };
}
export default async function ProductPage({ params }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  await connectDB();
  Product.updateOne({ slug }, { $inc: { views: 1 } }).catch(() => {});
  const [related, reviews, questions, collection, coPurchased] = await Promise.all([
    getProducts({ collectionSlug: product.collectionSlug, slug: { $ne: slug } }, { featured: -1 }, 4),
    Review.find({ productSlug: slug, status: 'approved' }).sort({ createdAt: -1 }).lean(),
    Question.find({ productSlug: slug, status: 'answered' }).sort({ createdAt: -1 }).lean(),
    product.collectionSlug ? Collection.findOne({ slug: product.collectionSlug }).lean() : null,
    // Frequently bought together: genuine co-purchase counts from real
    // orders only. No order history -> empty -> section omitted honestly.
    Order.aggregate([
      { $match: { 'items.slug': slug, status: { $nin: ['cancelled', 'returned', 'refunded'] } } },
      { $unwind: '$items' },
      { $match: { 'items.slug': { $ne: slug, $exists: true, $nin: [null, ''] } } },
      { $group: { _id: '$items.slug', orders: { $sum: 1 } } },
      { $sort: { orders: -1 } },
      { $limit: 4 },
    ]).catch(() => []),
  ]);
  const fbtSlugs = coPurchased.map((r) => r._id);
  const frequentlyBought = fbtSlugs.length
    ? (await getProducts({ slug: { $in: fbtSlugs } }, {}, 4))
        .sort((a, b) => fbtSlugs.indexOf(a.slug) - fbtSlugs.indexOf(b.slug))
    : [];
  // Recommendations: featured / best-selling pieces from other collections.
  const recommended = await getProducts(
    { slug: { $nin: [slug, ...related.map((r) => r.slug), ...fbtSlugs] },
      collectionSlug: { $ne: product.collectionSlug },
      $or: [{ featured: true }, { bestseller: true }] },
    { featured: -1, soldCount: -1 }, 4,
  );
  const ratings = await ratingMap([slug, ...related.map((r) => r.slug),
    ...frequentlyBought.map((r) => r.slug), ...recommended.map((r) => r.slug)]);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://aureve-watches.vercel.app';
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'Product', name: product.name, sku: product.sku,
    description: product.description, image: product.images?.map((i) => i.url),
    brand: { '@type': 'Brand', name: 'AUREVÉ' },
    offers: { '@type': 'Offer', url: `${appUrl}/product/${slug}`, priceCurrency: 'PKR', price: productPrice(product), availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
    ...(ratings[slug] ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: ratings[slug].avg, reviewCount: ratings[slug].count } } : {}),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <ProductDetail product={product} related={related} reviews={serialize(reviews)} questions={serialize(questions)} rating={ratings[slug]} relatedRatings={ratings} frequentlyBought={frequentlyBought} recommended={recommended} collection={collection ? serialize(collection) : null} />
    </>
  );
}
