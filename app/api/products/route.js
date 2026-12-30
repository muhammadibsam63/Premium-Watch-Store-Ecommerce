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
    // Catalogue is expanding past 70 pieces; default stays light, callers
    // that need the full range (recently viewed) may ask up to 500.
    const limit = Math.min(500, Math.max(1, parseInt(sp.get('limit') || '60', 10) || 60));
    const products = await Product.find(filter).sort({ featured: -1, createdAt: -1 }).limit(limit).lean();
    return Response.json({ products: JSON.parse(JSON.stringify(products)) });
  } catch (e) { return apiError(e); }
}
