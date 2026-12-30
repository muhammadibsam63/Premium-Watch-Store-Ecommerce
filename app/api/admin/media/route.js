import { connectDB } from '@/lib/db';
import { Media } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, paging, ser, handle, bad, str } from '../_helpers';

export async function GET(req) {
  try {
    await requireAdmin('media'); await connectDB();
    const { page, limit, q } = paging(req);
    const filter = q ? { $or: [{ url: { $regex: q, $options: 'i' } }, { alt: { $regex: q, $options: 'i' } }] } : {};
    const [rows, total] = await Promise.all([
      Media.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Media.countDocuments(filter),
    ]);
    return json({ rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)),
      cloudinaryConfigured: !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) });
  } catch (e) { return handle(e); }
}
export async function POST(req) {
  try {
    const actor = await requireAdmin('media'); await connectDB();
    const b = await body(req);
    const url = str(b.url);
    if (!url || !/^https?:\/\//i.test(url)) throw bad('A valid http(s) image URL is required');
    const doc = await Media.create({ url, alt: str(b.alt) || '', source: 'url', uploadedBy: actor.email });
    await logActivity(actor, 'create', 'Media', doc._id, url);
    return json({ media: ser(doc), message: 'Media added' }, 201);
  } catch (e) { return handle(e); }
}
