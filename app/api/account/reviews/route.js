import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { Review } from '@/lib/models';
import { requireUser, apiError } from '@/lib/auth';

// The customer's own reviews. DELETE removes one of their own reviews only.
export async function GET() {
  try {
    const user = await requireUser();
    await connectDB();
    const reviews = await Review.find({ userId: user._id }).sort({ createdAt: -1 }).lean();
    return Response.json({ reviews: JSON.parse(JSON.stringify(reviews)) });
  } catch (e) { return apiError(e); }
}

export async function DELETE(req) {
  try {
    const user = await requireUser();
    const { id } = await req.json().catch(() => ({}));
    if (!mongoose.isValidObjectId(id)) return Response.json({ error: 'Review not found.' }, { status: 404 });
    await connectDB();
    const r = await Review.deleteOne({ _id: id, userId: user._id });
    if (!r.deletedCount) return Response.json({ error: 'Review not found.' }, { status: 404 });
    return Response.json({ ok: true });
  } catch (e) { return apiError(e); }
}
