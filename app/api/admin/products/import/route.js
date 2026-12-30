import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, handle, bad } from '../../_helpers';
import { cleanProduct, validateProduct } from '../../_product';

export async function POST(req) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const { rows } = await body(req);
    if (!Array.isArray(rows) || !rows.length) throw bad('No rows to import');
    if (rows.length > 500) throw bad('Import is limited to 500 rows at a time');
    let created = 0, updated = 0; const errors = [];
    for (let i = 0; i < rows.length; i++) {
      try {
        const r = rows[i];
        const data = cleanProduct({
          ...r,
          images: r.image ? [{ url: r.image, alt: r.name || '' }] : (r.images || []),
          categorySlugs: String(r.categorySlugs || r.categories || '').replace(/\|/g, ','),
          featured: r.featured === 'true' || r.featured === true,
        });
        validateProduct(data);
        const existing = await Product.findOne({ sku: data.sku });
        if (existing) { Object.assign(existing, data); await existing.save(); updated++; }
        else { await Product.create(data); created++; }
      } catch (e) { errors.push(`Row ${i + 2}: ${e.code === 11000 ? 'duplicate SKU or slug' : e.message}`); }
    }
    await logActivity(actor, 'import', 'Product', '', `${created} created, ${updated} updated, ${errors.length} errors`);
    return json({ created, updated, errors, message: `Imported: ${created} created, ${updated} updated${errors.length ? `, ${errors.length} row(s) failed` : ''}` });
  } catch (e) { return handle(e); }
}
