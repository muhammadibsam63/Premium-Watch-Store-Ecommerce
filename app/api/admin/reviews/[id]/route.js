import { connectDB } from '@/lib/db';
import { Review } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, ser, handle, bad } from '../../_helpers';

export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('reviews'); await connectDB();
    const { id } = await params;
    const { status } = await body(req);
    if (!['pending','approved','rejected'].includes(status)) throw bad('Invalid review status');
    const doc = await Review.findByIdAndUpdate(id, { status }, { new: true });
    if (!doc) throw bad('Review not found', 404);
    await logActivity(actor, `review-${status}`, 'Review', id, doc.productSlug || '');
    return json({ review: ser(doc), message: `Review ${status}` });
  } catch (e) { return handle(e); }
}
export async function DELETE(req, { params }) {
  try {
    const actor = await requireAdmin('reviews'); await connectDB();
    const { id } = await params;
    const doc = await Review.findByIdAndDelete(id);
    if (!doc) throw bad('Review not found', 404);
    await logActivity(actor, 'delete', 'Review', id, '');
    return json({ deleted: true, message: 'Review deleted' });
  } catch (e) { return handle(e); }
}
