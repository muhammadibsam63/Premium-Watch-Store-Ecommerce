import { connectDB } from '@/lib/db';
import { Product, Review, Order } from '@/lib/models';
import { requireUser, apiError } from '@/lib/auth';
export async function POST(req) {
  try {
    const user = await requireUser();
    const { slug, rating, title, body } = await req.json();
    if (!slug || !rating || !body?.trim()) return Response.json({ error: 'Rating and review text are required.' }, { status: 400 });
    await connectDB();
    const p = await Product.findOne({ slug }).select('_id name');
    if (!p) return Response.json({ error: 'Product not found.' }, { status: 404 });
    const bought = await Order.exists({ userId: user._id, 'items.slug': slug, status: { $nin: ['cancelled'] } });
    await Review.create({ productId: p._id, productSlug: slug, userId: user._id, authorName: user.name, rating: Math.min(5, Math.max(1, rating)), title, body: body.trim(), status: 'pending', verifiedPurchase: !!bought });
    return Response.json({ ok: true, message: 'Thank you — your review is awaiting moderation.' });
  } catch (e) { return apiError(e); }
}
