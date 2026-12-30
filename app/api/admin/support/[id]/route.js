import { connectDB } from '@/lib/db';
import { ContactMessage } from '@/lib/models';
import { requireAdmin, logActivity, sendEmail, emailShell } from '@/lib/auth';
import { esc } from '@/lib/utils';
import { json, body, ser, handle, bad, str } from '../../_helpers';

export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('support'); await connectDB();
    const { id } = await params;
    const msg = await ContactMessage.findById(id);
    if (!msg) throw bad('Message not found', 404);
    const b = await body(req);
    let message = 'Message updated';
    if (b.assignedTo != null) { msg.assignedTo = str(b.assignedTo); if (msg.status === 'new') msg.status = 'assigned'; message = `Assigned to ${msg.assignedTo}`; }
    if (b.reply != null) {
      if (!String(b.reply).trim()) throw bad('Reply cannot be empty');
      msg.reply = str(b.reply, 10000); msg.status = 'replied';
      let emailNote = ' No email address on the message.';
      if (msg.email) {
        const r = await sendEmail({ to: msg.email, template: 'support_reply', subject: `Re: ${msg.subject || 'Your message to AUREVÉ'}`,
          html: emailShell('A reply from AUREVÉ', `<p>${esc(msg.reply).replace(/\n/g, '<br/>')}</p>`) });
        emailNote = r.sent ? ' Reply emailed to the customer.' : ' Reply saved, but email was not sent (email service not configured or failed — see email log).';
      }
      message = 'Reply saved.' + emailNote;
    }
    if (b.status && ['new','assigned','replied','resolved','archived'].includes(b.status)) { msg.status = b.status; message = `Message ${b.status}`; }
    await msg.save();
    await logActivity(actor, 'support-update', 'ContactMessage', id, msg.status);
    return json({ row: ser(msg), message });
  } catch (e) { return handle(e); }
}
export async function DELETE(req, { params }) {
  try {
    const actor = await requireAdmin('support'); await connectDB();
    const { id } = await params;
    const doc = await ContactMessage.findByIdAndDelete(id);
    if (!doc) throw bad('Message not found', 404);
    await logActivity(actor, 'delete', 'ContactMessage', id, doc.subject || '');
    return json({ deleted: true, message: 'Message deleted' });
  } catch (e) { return handle(e); }
}
