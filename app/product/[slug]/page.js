import { notFound } from 'next/navigation';
import ProductDetail from '@/components/ProductDetail';
import { getProductBySlug, getProducts, ratingMap, serialize } from '@/lib/data';
import { connectDB } from '@/lib/db';
import { Review, Question, Product } from '@/lib/models';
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
  const [related, reviews, questions] = await Promise.all([
    getProducts({ collectionSlug: product.collectionSlug, slug: { $ne: slug } }, { featured: -1 }, 4),
    Review.find({ productSlug: slug, status: 'approved' }).sort({ createdAt: -1 }).lean(),
    Question.find({ productSlug: slug, status: 'answered' }).sort({ createdAt: -1 }).lean(),
  ]);
  const ratings = await ratingMap([slug, ...related.map((r) => r.slug)]);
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
      <ProductDetail product={product} related={related} reviews={serialize(reviews)} questions={serialize(questions)} rating={ratings[slug]} relatedRatings={ratings} />
    </>
  );
}
