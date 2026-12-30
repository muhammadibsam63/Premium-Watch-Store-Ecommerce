import { connectDB } from '@/lib/db';
import { Product, Collection, Category, BlogPost } from '@/lib/models';
export const dynamic = 'force-dynamic';
export default async function sitemap() {
  const base = process.env.NEXT_PUBLIC_APP_URL || 'https://aureve-watches.vercel.app';
  const staticPaths = ['', '/shop', '/collections', '/categories', '/build-your-watch', '/journal', '/about', '/our-story', '/craftsmanship', '/contact', '/faq', '/shipping-policy', '/return-policy', '/warranty', '/size-guide', '/watch-care'];
  let dynamicPaths = [];
  try {
    await connectDB();
    const [products, collections, categories, posts] = await Promise.all([
      Product.find({ status: 'published' }).select('slug updatedAt').lean(),
      Collection.find({ active: true }).select('slug').lean(),
      Category.find({ active: true }).select('slug').lean(),
      BlogPost.find({ status: 'published' }).select('slug updatedAt').lean(),
    ]);
    dynamicPaths = [
      ...products.map((p) => ({ url: `${base}/product/${p.slug}`, lastModified: p.updatedAt })),
      ...collections.map((c) => ({ url: `${base}/collections/${c.slug}` })),
      ...categories.map((c) => ({ url: `${base}/categories/${c.slug}` })),
      ...posts.map((p) => ({ url: `${base}/journal/${p.slug}`, lastModified: p.updatedAt })),
    ];
  } catch {}
  return [...staticPaths.map((p) => ({ url: base + p })), ...dynamicPaths];
}
