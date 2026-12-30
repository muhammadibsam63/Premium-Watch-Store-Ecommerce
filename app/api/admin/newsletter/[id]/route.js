import { connectDB } from '@/lib/db';
import { Newsletter } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, ser, handle, bad } from '../../_helpers';

export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('newsletter'); await connectDB();
    const { id } = await params;
    const { status } = await body(req);
    if (!['subscribed','unsubscribed'].includes(status)) throw bad('Invalid status');
    const doc = await Newsletter.findByIdAndUpdate(id, { status }, { new: true });
    if (!doc) throw bad('Subscriber not found', 404);
    await logActivity(actor, `newsletter-${status}`, 'Newsletter', id, doc.email);
    return json({ row: ser(doc), message: `${doc.email} ${status}` });
  } catch (e) { return handle(e); }
}
export async function DELETE(req, { params }) {
  try {
    const actor = await requireAdmin('newsletter'); await connectDB();
    const { id } = await params;
    const doc = await Newsletter.findByIdAndDelete(id);
    if (!doc) throw bad('Subscriber not found', 404);
    await logActivity(actor, 'delete', 'Newsletter', id, doc.email);
    return json({ deleted: true, message: 'Subscriber removed' });
  } catch (e) { return handle(e); }
}
