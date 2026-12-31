import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import {
  suspendUser, reactivateUser, deleteUser, requireUserAction, safeUser, bad,
} from '@/lib/userAdmin';
import { json, body, ser, handle } from '../../_helpers';

// Bulk user operations with per-item results: protected/ineligible rows
// (staff, self, already-suspended, already-deleted…) are skipped with a
// reason, never silently dropped and never aborting the whole batch.
const MAX_IDS = 200;

export async function POST(req) {
  try {
    const actor = await requireAdmin('users'); await connectDB();
    const b = await body(req);
    const action = b.action;
    if (!['suspend', 'reactivate', 'delete', 'export'].includes(action)) throw bad('Unknown bulk action');
    const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String))];
    if (!ids.length) throw bad('Select at least one user');
    if (ids.length > MAX_IDS) throw bad(`Select at most ${MAX_IDS} users at a time`);
    requireUserAction(actor, action === 'export' ? 'export' : action);
    if (action === 'delete' && b.confirm !== true) {
      throw bad('Bulk deletion requires confirmation — orders are preserved, personal data is anonymized');
    }

    if (action === 'export') {
      const users = await User.find({ _id: { $in: ids }, role: 'customer' }).lean();
      const found = new Map(users.map((u) => [String(u._id), u]));
      const results = ids.map((id) => (found.has(id)
        ? { id, ok: true, message: 'exported' }
        : { id, ok: false, message: 'not a customer account (skipped)' }));
      await logActivity(actor, 'user-bulk-export', 'User', '', `${users.length} user(s) exported to CSV`);
      return json({
        action, results,
        rows: ser(users.map((u) => safeUser(u))),
        message: `Exported ${users.length} user(s)`,
      });
    }

    const fn = { suspend: suspendUser, reactivate: reactivateUser, delete: deleteUser }[action];
    const results = [];
    for (const id of ids) {
      try {
        const r = await fn(actor, id, { reason: b.reason, req });
        results.push({ id, ok: true, message: r.message });
      } catch (e) {
        results.push({ id, ok: false, message: e.message || 'Failed' });
      }
    }
    const okCount = results.filter((r) => r.ok).length;
    await logActivity(actor, `user-bulk-${action}`, 'User', '',
      `${okCount}/${ids.length} succeeded`);
    return json({
      action, results, succeeded: okCount, failed: ids.length - okCount,
      message: `${okCount} of ${ids.length} user(s) ${action === 'delete' ? 'deleted' : `${action}d`}`
        + (okCount < ids.length ? ` — ${ids.length - okCount} skipped (see details)` : ''),
    });
  } catch (e) { return handle(e); }
}
