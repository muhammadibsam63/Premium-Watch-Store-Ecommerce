import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, handle, bad } from '../../_helpers';
import { assertCanDeleteProducts } from '../../_bi';

export const dynamic = 'force-dynamic';

const ACTIONS = {
  publish: { status: 'published' }, unpublish: { status: 'draft' }, archive: { status: 'archived' },
  // Unarchive restores to draft — never silently back to the live store;
  // publish explicitly when the product is ready.
  unarchive: { status: 'draft' },
  feature: { featured: true }, unfeature: { featured: false },
};
const LABELS = {
  publish: 'published', unpublish: 'moved to draft', archive: 'archived',
  unarchive: 'unarchived (now draft — publish to relist)',
  feature: 'featured', unfeature: 'unfeatured', delete: 'deleted',
};

export async function POST(req) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const { ids, action } = await body(req);
    if (!Array.isArray(ids) || !ids.length) throw bad('Select at least one product');
    if (ids.length > 500) throw bad('Bulk actions are limited to 500 products at a time');
    const validIds = ids.filter((id) => mongoose.isValidObjectId(id));
    if (!validIds.length) throw bad('No valid product ids were provided');
    if (action !== 'delete' && !ACTIONS[action]) throw bad('Unknown bulk action');
    if (action === 'delete') assertCanDeleteProducts(actor);

    const targets = await Product.find({ _id: { $in: validIds } }).select('name sku').lean();
    if (!targets.length) throw bad('None of the selected products exist any more', 404);
    let affected = 0;
    if (action === 'delete') {
      affected = (await Product.deleteMany({ _id: { $in: validIds } })).deletedCount;
    } else {
      affected = (await Product.updateMany({ _id: { $in: validIds } }, { $set: ACTIONS[action] })).matchedCount;
    }
    await logActivity(actor, `bulk-${action}`, 'Product', '',
      `${affected} product(s): ${targets.slice(0, 12).map((t) => t.sku).join(', ')}${targets.length > 12 ? '…' : ''}`);
    return json({ affected, message: `${affected} product(s) ${LABELS[action]}` });
  } catch (e) { return handle(e); }
}
