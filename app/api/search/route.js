import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { apiError } from '@/lib/auth';
export async function GET(req) {
  try {
    await connectDB();
    const sp = new URL(req.url).searchParams;
    const q = sp.get('q') || '';
    if (q.trim().length < 2) return Response.json({ products: [] });
    const limit = Math.min(24, Math.max(1, parseInt(sp.get('limit') || '8', 10) || 8));
    const rx = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const products = await Product.find({
      status: 'published',
      $or: [
        { name: rx }, { description: rx }, { sku: rx }, { movement: rx },
        { collectionSlug: rx }, { categorySlugs: rx }, { caseMaterial: rx },
        { dialColor: rx }, { strapMaterial: rx }, { strapColor: rx }, { caseSize: rx },
      ],
    })
      .select('name slug sku price salePrice images collectionSlug categorySlugs movement caseMaterial caseSize dialColor strapMaterial strapColor stock featured bestseller newArrival limited')
      .sort({ featured: -1, soldCount: -1 })
      .limit(limit).lean();
    return Response.json({ products: JSON.parse(JSON.stringify(products)) });
  } catch (e) { return apiError(e); }
}
