import { connectDB } from '@/lib/db';
import { Review } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, ser, handle, bad } from '../../_helpers';

/** PATCH { status?: 'pending'|'approved'|'rejected'|'hidden', featured?: boolean }
 *  Reviews + Testimonials moderation. Featuring requires an approved
 *  review (the homepage only ever shows approved + featured); hiding or
 *  rejecting automatically un-features. */
export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('reviews'); await connectDB();
    const { id } = await params;
    const b = await body(req);
    const doc = await Review.findById(id);
    if (!doc) throw bad('Review not found', 404);
    const changes = [];
    if (b.status !== undefined) {
      if (!['pending', 'approved', 'rejected', 'hidden'].includes(b.status)) throw bad('Invalid review status');
      doc.status = b.status;
      changes.push(`status=${b.status}`);
      if (b.status !== 'approved' && doc.featured) {
        doc.featured = false; doc.featuredAt = undefined;
        changes.push('unfeatured (not approved)');
      }
    }
    if (b.featured !== undefined) {
      if (b.featured && doc.status !== 'approved') {
        throw bad('Only an approved review can be featured as a testimonial — approve it first', 409);
      }
      doc.featured = !!b.featured;
      doc.featuredAt = b.featured ? new Date() : undefined;
      changes.push(b.featured ? 'featured' : 'unfeatured');
    }
    if (!changes.length) throw bad('Nothing to change');
    doc.moderatedBy = actor.email; doc.moderatedAt = new Date();
    await doc.save();
    await logActivity(actor, 'review-moderate', 'Review', id, `${doc.productSlug || ''} · ${changes.join(', ')}`);
    const message = doc.featured ? 'Featured as a homepage testimonial'
      : doc.status === 'hidden' ? 'Review hidden from the storefront'
      : `Review ${doc.status}`;
    return json({ review: ser(doc), message });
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
