import { connectDB } from '@/lib/db';
import { Product, Collection, Category, BlogPost } from '@/lib/models';

export const dynamic = 'force-dynamic';

/* Sitemap — static routes always present; dynamic routes (70+ products,
   collections, categories, journal) are read from the DB with a hard
   limit per collection and per-collection failure isolation, so a slow
   or unavailable database degrades to the static sitemap instead of
   failing the whole route. */
export default async function sitemap() {
  const base = (process.env.NEXT_PUBLIC_APP_URL || 'https://aureve-watches.vercel.app').replace(/\/$/, '');
  const staticPaths = [
    ['', 1, 'daily'],
    ['/shop', 0.9, 'daily'],
    ['/collections', 0.8, 'weekly'],
    ['/categories', 0.8, 'weekly'],
    ['/build-your-watch', 0.8, 'weekly'],
    ['/journal', 0.7, 'weekly'],
    ['/about', 0.6, 'monthly'],
    ['/our-story', 0.6, 'monthly'],
    ['/craftsmanship', 0.6, 'monthly'],
    ['/contact', 0.6, 'monthly'],
    ['/faq', 0.5, 'monthly'],
    ['/size-guide', 0.5, 'monthly'],
    ['/watch-care', 0.5, 'monthly'],
    ['/shipping-policy', 0.4, 'monthly'],
    ['/return-policy', 0.4, 'monthly'],
    ['/warranty', 0.4, 'monthly'],
    ['/privacy-policy', 0.3, 'yearly'],
    ['/terms', 0.3, 'yearly'],
  ];
  const entries = staticPaths.map(([path, priority, changeFrequency]) => ({
    url: base + path,
    changeFrequency,
    priority,
  }));

  const seen = new Set(entries.map((e) => e.url));
  const push = (path, lastModified, priority, changeFrequency) => {
    const url = base + path;
    if (!path || seen.has(url)) return;
    seen.add(url);
    entries.push({ url, lastModified: lastModified || undefined, changeFrequency, priority });
  };

  try {
    await connectDB();
    const [products, collections, categories, posts] = await Promise.allSettled([
      Product.find({ status: 'published' }).select('slug updatedAt').limit(5000).lean(),
      Collection.find({ active: true }).select('slug updatedAt').limit(1000).lean(),
      Category.find({ active: true }).select('slug updatedAt').limit(1000).lean(),
      BlogPost.find({ status: 'published' }).select('slug updatedAt').limit(2000).lean(),
    ]);
    const rows = (r) => (r.status === 'fulfilled' && Array.isArray(r.value) ? r.value : []);
    rows(products).forEach((p) => p.slug && push(`/product/${encodeURIComponent(p.slug)}`, p.updatedAt, 0.8, 'weekly'));
    rows(collections).forEach((c) => c.slug && push(`/collections/${encodeURIComponent(c.slug)}`, c.updatedAt, 0.7, 'weekly'));
    rows(categories).forEach((c) => c.slug && push(`/categories/${encodeURIComponent(c.slug)}`, c.updatedAt, 0.7, 'weekly'));
    rows(posts).forEach((p) => p.slug && push(`/journal/${encodeURIComponent(p.slug)}`, p.updatedAt, 0.6, 'monthly'));
  } catch {
    /* DB unavailable — static sitemap above is still valid. */
  }
  return entries;
}
