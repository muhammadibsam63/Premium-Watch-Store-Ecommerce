import { connectDB } from '@/lib/db';
import { Review } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { json, paging, ser, handle } from '../_helpers';

export const dynamic = 'force-dynamic';

/** GET /api/admin/testimonials?q=&filter=all|featured|approved|pending|hidden|rejected
 *  Moderation queue over genuine customer reviews. Featuring/hiding is
 *  PATCH /api/admin/reviews/[id] { featured } / { status }. The homepage
 *  reads lib/data.js getFeaturedTestimonials() (approved + featured). */
export async function GET(req) {
  try {
    await requireAdmin('reviews'); await connectDB();
    const { page, limit, q, params } = paging(req);
    const filter = {};
    const f = params.get('filter') || 'all';
    if (f === 'featured') { filter.featured = true; filter.status = 'approved'; }
    else if (['approved', 'pending', 'hidden', 'rejected'].includes(f)) filter.status = f;
    if (q) {
      const rx = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      filter.$or = [{ authorName: rx }, { title: rx }, { body: rx }, { productSlug: rx }];
    }
    const [rows, total, counts] = await Promise.all([
      Review.find(filter).sort({ featured: -1, featuredAt: -1, createdAt: -1 })
        .skip((page - 1) * limit).limit(limit).lean(),
      Review.countDocuments(filter),
      Review.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ]);
    const featured = await Review.countDocuments({ status: 'approved', featured: true });
    return json({
      rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)),
      counts: { ...Object.fromEntries(counts.map((c) => [c._id, c.count])), featured },
    });
  } catch (e) { return handle(e); }
}
