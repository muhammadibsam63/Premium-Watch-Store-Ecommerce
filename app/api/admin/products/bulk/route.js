import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, handle, bad } from '../../_helpers';

const ACTIONS = { publish: 'published', unpublish: 'draft', archive: 'archived' };
export async function POST(req) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const { ids, action } = await body(req);
    if (!Array.isArray(ids) || !ids.length) throw bad('Select at least one product');
    let affected = 0;
    if (action === 'delete') {
      affected = (await Product.deleteMany({ _id: { $in: ids } })).deletedCount;
    } else if (ACTIONS[action]) {
      affected = (await Product.updateMany({ _id: { $in: ids } }, { status: ACTIONS[action] })).modifiedCount;
    } else throw bad('Unknown bulk action');
    await logActivity(actor, `bulk-${action}`, 'Product', '', `${affected} products`);
    return json({ affected, message: `${affected} product(s) ${action === 'delete' ? 'deleted' : action + 'ed'}` });
  } catch (e) { return handle(e); }
}
