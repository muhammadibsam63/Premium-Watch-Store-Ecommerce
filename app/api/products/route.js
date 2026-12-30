import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { apiError } from '@/lib/auth';
export async function GET(req) {
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const filter = { status: 'published' };
    if (sp.get('category')) filter.categorySlugs = sp.get('category');
    if (sp.get('collection')) filter.collectionSlug = sp.get('collection');
    const products = await Product.find(filter).sort({ featured: -1, createdAt: -1 }).limit(60).lean();
    return Response.json({ products: JSON.parse(JSON.stringify(products)) });
  } catch (e) { return apiError(e); }
}
