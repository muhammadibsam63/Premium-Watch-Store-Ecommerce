import { notFound } from 'next/navigation';
import ProductDetail from '@/components/ProductDetail';
import { getProductBySlug, getProducts, getCollections, getProductReviews, getProductQuestions, getFrequentlyBought, ratingMap } from '@/lib/data';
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
  /* Public SSR reads via the Express API (lib/data). View counting is
     client-side analytics (ProductDetail posts product_view). Reviews
     use GET /api/reviews?slug=; questions / frequently-bought degrade
     to empty until the backend exposes those public endpoints. */
  const [related, reviews, questions, collections, frequentlyBought] = await Promise.all([
    getProducts({ collectionSlug: product.collectionSlug, slug: { $ne: slug } }, { featured: -1 }, 4),
    getProductReviews(slug),
    getProductQuestions(slug),
    product.collectionSlug ? getCollections() : Promise.resolve([]),
    getFrequentlyBought(slug, 4),
  ]);
  const collection = collections.find((c) => c.slug === product.collectionSlug) || null;
  const fbtSlugs = frequentlyBought.map((r) => r.slug);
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
      <ProductDetail product={product} related={related} reviews={reviews} questions={questions} rating={ratings[slug]} relatedRatings={ratings} frequentlyBought={frequentlyBought} recommended={recommended} collection={collection} />
    </>
  );
}
