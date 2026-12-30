import { connectDB } from '@/lib/db';
import { Media } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, ser, handle, bad, str } from '../../_helpers';

export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('media'); await connectDB();
    const { id } = await params;
    const b = await body(req);
    const doc = await Media.findByIdAndUpdate(id, { alt: str(b.alt) ?? '' }, { new: true });
    if (!doc) throw bad('Media not found', 404);
    await logActivity(actor, 'update', 'Media', id, 'alt text');
    return json({ media: ser(doc), message: 'Alt text saved' });
  } catch (e) { return handle(e); }
}
export async function DELETE(req, { params }) {
  try {
    const actor = await requireAdmin('media'); await connectDB();
    const { id } = await params;
    const doc = await Media.findByIdAndDelete(id);
    if (!doc) throw bad('Media not found', 404);
    await logActivity(actor, 'delete', 'Media', id, doc.url);
    return json({ deleted: true, message: 'Media deleted (hosted file, if any, is not removed)' });
  } catch (e) { return handle(e); }
}
