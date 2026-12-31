import { connectDB } from '@/lib/db';
import { InventoryTx, Product } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, handle, bad } from '../../_helpers';
import { cleanProduct, validateProduct } from '../../_product';
import { parseCSV } from '../../_bi';

export const dynamic = 'force-dynamic';

const MAX_ROWS = 500;
const truthy = (v) => v === true || /^(true|1|yes)$/i.test(String(v ?? '').trim());
const splitList = (v) => String(v ?? '').split(/[|,]/).map((x) => x.trim()).filter(Boolean);

function rowToProduct(r) {
  const imageUrls = splitList(r.images).length ? splitList(r.images) : splitList(r.image);
  return cleanProduct({
    name: r.name, sku: r.sku, slug: r.slug || undefined,
    description: r.description, story: r.story,
    price: r.price, salePrice: r.salePrice === '' || r.salePrice == null ? null : r.salePrice,
    stock: r.stock === '' || r.stock == null ? 0 : r.stock,
    lowStockThreshold: r.lowStockThreshold === '' || r.lowStockThreshold == null ? 3 : r.lowStockThreshold,
    status: r.status || 'draft',
    collectionSlug: r.collectionSlug || r.collection || '',
    categorySlugs: splitList(r.categories || r.categorySlugs),
    gender: r.gender || 'unisex', movement: r.movement, caseMaterial: r.caseMaterial,
    caseSize: r.caseSize, dialColor: r.dialColor, strapMaterial: r.strapMaterial,
    strapColor: r.strapColor, waterResistance: r.waterResistance, glass: r.glass,
    warranty: r.warranty, caseFinish: r.caseFinish, tags: splitList(r.tags),
    featured: truthy(r.featured), bestseller: truthy(r.bestseller),
    newArrival: truthy(r.newArrival), limited: truthy(r.limited),
    seoTitle: r.seoTitle, seoDescription: r.seoDescription,
    images: imageUrls.map((url) => ({ url, alt: r.name || '' })),
  });
}

/** POST /api/admin/products/import
 *  Body: { csv: "<text>", dryRun?: boolean } or legacy { rows: [...] }.
 *  Dry-run validates every row and reports per-row outcomes without
 *  writing. Commit re-validates server-side, then creates new SKUs and
 *  updates existing SKUs in place (never a duplicate). A slug owned by a
 *  different SKU, or a SKU/slug repeated inside the file, is a row error. */
export async function POST(req) {
  try {
    const actor = await requireAdmin('products'); await connectDB();
    const payload = await body(req);
    const dryRun = payload.dryRun === true;
    let records;
    if (typeof payload.csv === 'string') {
      if (payload.csv.length > 2_000_000) throw bad('CSV file is too large (2 MB limit)');
      const parsed = parseCSV(payload.csv);
      if (!parsed.headers.length) throw bad('That file has no header row. Expected columns like name, sku, price…');
      const missing = ['name', 'sku', 'price'].filter((c) => !parsed.headers.includes(c));
      if (missing.length) throw bad(`CSV is missing required column(s): ${missing.join(', ')}`);
      records = parsed.records;
    } else if (Array.isArray(payload.rows)) {
      records = payload.rows.map((data, i) => ({ line: i + 2, data }));
    } else throw bad('Send the CSV text as { csv } (optionally with dryRun: true)');
    if (!records.length) throw bad('No data rows found in that CSV');
    if (records.length > MAX_ROWS) throw bad(`Import is limited to ${MAX_ROWS} rows at a time (got ${records.length})`);

    const report = [];
    const seenSku = new Map(); const seenSlug = new Map();
    let created = 0; let updated = 0; let failed = 0;

    for (const { line, data: r } of records) {
      try {
        const data = rowToProduct(r || {});
        validateProduct(data);
        if (seenSku.has(data.sku)) throw bad(`SKU “${data.sku}” is repeated in this file (first on row ${seenSku.get(data.sku)})`);
        if (seenSlug.has(data.slug)) throw bad(`Slug “${data.slug}” is repeated in this file (first on row ${seenSlug.get(data.slug)})`);
        seenSku.set(data.sku, line); seenSlug.set(data.slug, line);

        const [bySku, bySlug] = await Promise.all([
          Product.findOne({ sku: data.sku }),
          Product.findOne({ slug: data.slug }).select('sku name').lean(),
        ]);
        if (bySlug && bySlug.sku !== data.sku) {
          throw bad(`Slug “${data.slug}” already belongs to “${bySlug.name}” (${bySlug.sku})`);
        }
        if (bySku) {
          if (!dryRun) {
            const stockBefore = bySku.stock ?? 0;
            Object.assign(bySku, data);
            await bySku.save();
            if (data.stock !== stockBefore) {
              await InventoryTx.create({
                productId: bySku._id, productName: bySku.name, sku: bySku.sku,
                change: data.stock - stockBefore, stockAfter: data.stock,
                reason: 'CSV import', by: actor.email,
              }).catch(() => {});
            }
          }
          updated++;
          report.push({ line, sku: data.sku, name: data.name, action: dryRun ? 'would-update' : 'updated' });
        } else {
          if (!dryRun) await Product.create(data);
          created++;
          report.push({ line, sku: data.sku, name: data.name, action: dryRun ? 'would-create' : 'created' });
        }
      } catch (e) {
        failed++;
        report.push({
          line, sku: String(r?.sku || '').trim().toUpperCase(), name: String(r?.name || ''),
          action: 'error',
          error: e.code === 11000 ? 'Duplicate SKU or slug in the catalogue' : e.message,
        });
      }
    }

    if (!dryRun) {
      await logActivity(actor, 'import', 'Product', '',
        `${created} created, ${updated} updated, ${failed} failed of ${records.length} rows`);
    }
    const errors = report.filter((x) => x.action === 'error').map((x) => `Row ${x.line}: ${x.error}`);
    return json({
      dryRun, total: records.length, created, updated, failed, report, errors,
      message: dryRun
        ? `Checked ${records.length} row(s): ${created} new, ${updated} update(s)${failed ? `, ${failed} with errors` : ''}. Nothing was saved yet.`
        : `Imported: ${created} created, ${updated} updated${failed ? `, ${failed} row(s) failed` : ''}`,
    });
  } catch (e) { return handle(e); }
}
