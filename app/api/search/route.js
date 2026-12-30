import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { apiError } from '@/lib/auth';
export async function GET(req) {
  try {
    await connectDB();
    const q = new URL(req.url).searchParams.get('q') || '';
    if (q.trim().length < 2) return Response.json({ products: [] });
    const rx = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const products = await Product.find({ status: 'published', $or: [{ name: rx }, { description: rx }, { sku: rx }, { movement: rx }, { collectionSlug: rx }, { categorySlugs: rx }] })
      .limit(8).lean();
    return Response.json({ products: JSON.parse(JSON.stringify(products)) });
  } catch (e) { return apiError(e); }
}
