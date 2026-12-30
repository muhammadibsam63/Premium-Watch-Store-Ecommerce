import { connectDB } from '@/lib/db';
import { Product, Question } from '@/lib/models';
import { requireUser, apiError } from '@/lib/auth';
export async function POST(req) {
  try {
    const user = await requireUser();
    const { slug, question } = await req.json();
    if (!slug || !question?.trim()) return Response.json({ error: 'Please write your question.' }, { status: 400 });
    await connectDB();
    const p = await Product.findOne({ slug }).select('_id');
    if (!p) return Response.json({ error: 'Product not found.' }, { status: 404 });
    await Question.create({ productId: p._id, productSlug: slug, userId: user._id, authorName: user.name, question: question.trim(), status: 'pending' });
    return Response.json({ ok: true, message: 'Question received — the atelier will answer shortly.' });
  } catch (e) { return apiError(e); }
}
