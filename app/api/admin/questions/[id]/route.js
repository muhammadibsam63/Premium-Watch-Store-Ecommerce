import { connectDB } from '@/lib/db';
import { Question } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { notify } from '@/lib/commerce';
import { json, body, ser, handle, bad, str } from '../../_helpers';

export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('reviews'); await connectDB();
    const { id } = await params;
    const b = await body(req);
    const q = await Question.findById(id);
    if (!q) throw bad('Question not found', 404);
    if (b.answer != null) {
      if (!String(b.answer).trim()) throw bad('Answer cannot be empty');
      q.answer = str(b.answer, 5000); q.answeredBy = actor.name; q.status = 'answered';
    }
    if (b.status && ['pending','answered','hidden'].includes(b.status)) q.status = b.status;
    await q.save();
    if (q.userId && b.answer) await notify(q.userId, 'Your question was answered', q.question, q.productSlug ? `/products/${q.productSlug}` : '/account');
    await logActivity(actor, 'question-update', 'Question', id, q.status);
    return json({ question: ser(q), message: b.answer ? 'Answer published' : 'Question updated' });
  } catch (e) { return handle(e); }
}
export async function DELETE(req, { params }) {
  try {
    const actor = await requireAdmin('reviews'); await connectDB();
    const { id } = await params;
    const doc = await Question.findByIdAndDelete(id);
    if (!doc) throw bad('Question not found', 404);
    await logActivity(actor, 'delete', 'Question', id, '');
    return json({ deleted: true, message: 'Question deleted' });
  } catch (e) { return handle(e); }
}
