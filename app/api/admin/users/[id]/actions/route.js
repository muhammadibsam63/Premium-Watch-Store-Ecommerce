import { connectDB } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import {
  suspendUser, reactivateUser, deleteUser, markEmailVerified, addAdminNote, bad,
} from '@/lib/userAdmin';
import { json, body, ser, handle } from '../../../_helpers';

// Single-user actions. Each delegates to lib/userAdmin.js, which enforces
// the role tier, staff/self safeguards, session revocation, audit log and
// customer-activity event. Delete requires explicit confirmation payload.
export async function POST(req, { params }) {
  try {
    const actor = await requireAdmin('users'); await connectDB();
    const { id } = await params;
    const b = await body(req);
    let result;
    switch (b.action) {
      case 'suspend':
        result = await suspendUser(actor, id, { reason: b.reason, req });
        break;
      case 'reactivate':
        result = await reactivateUser(actor, id, { req });
        break;
      case 'delete':
        if (b.confirm !== true) throw bad('Deletion requires confirmation — orders are preserved, personal data is anonymized');
        result = await deleteUser(actor, id, { req });
        break;
      case 'mark_verified':
        result = await markEmailVerified(actor, id, { req });
        break;
      case 'add_note':
        result = await addAdminNote(actor, id, { note: b.note, req });
        break;
      default:
        throw bad('Unknown action');
    }
    return json({ ...result, user: ser(result.user) });
  } catch (e) { return handle(e); }
}
