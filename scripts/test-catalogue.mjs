// Catalogue integrity test — no DB, no Next runtime needed.
// Run: node scripts/test-catalogue.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCatalogueProducts, buildExtraProducts, buildOriginalProducts, CATALOGUE_CATEGORIES, CATALOGUE_COLLECTIONS } from '../lib/seed.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let failures = 0;
const check = (cond, msg) => { if (!cond) { failures++; console.error('FAIL:', msg); } };
const countBy = (arr, fn) => arr.reduce((m, x) => { const k = fn(x); m[k] = (m[k] || 0) + 1; return m; }, {});

const products = buildCatalogueProducts();
const original = buildOriginalProducts();
const extra = buildExtraProducts();

// ── size + uniqueness ──
check(products.length >= 70, `total >= 70 (got ${products.length})`);
for (const field of ['slug', 'sku', 'name']) {
  const seen = new Set(products.map((p) => p[field]));
  check(seen.size === products.length, `unique ${field} (${seen.size}/${products.length})`);
}
check(new Set(extra.map((p) => p.description)).size === extra.length, 'extra descriptions all unique');
check(new Set(products.map((p) => p.images[0].url)).size === products.length, 'one distinct image per product');
const variantSkus = products.flatMap((p) => p.variants.map((v) => v.sku));
check(new Set(variantSkus).size === variantSkus.length, 'unique variant SKUs');

// ── original 18 preserved exactly (slug / SKU / price) ──
const EXPECTED_ORIGINAL = [
  ['sovereign-chronograph-42', 'AUR-001', 485000], ['emerald-royal-automatic', 'AUR-002', 620000],
  ['atelier-cream-chronograph', 'AUR-003', 395000], ['rose-aurore-36', 'AUR-004', 285000],
  ['noir-minimalist-mesh', 'AUR-005', 165000], ['ivory-minimalist-38', 'AUR-006', 145000],
  ['skeleton-royale-limited', 'AUR-007', 890000], ['bronze-heritage-chronograph', 'AUR-008', 445000],
  ['abyss-diver-automatic', 'AUR-009', 540000], ['summit-field-watch', 'AUR-010', 195000],
  ['verdant-nato-classic', 'AUR-011', 175000], ['heritage-pocket-watch', 'AUR-012', 225000],
  ['solstice-automatic', 'AUR-013', 365000], ['velocity-white-chronograph', 'AUR-014', 425000],
  ['nocturne-leather-automatic', 'AUR-015', 465000], ['azure-dress-watch', 'AUR-016', 315000],
  ['petite-aurore-32', 'AUR-017', 155000], ['gold-sovereign-date', 'AUR-018', 745000],
];
check(original.length === 18, 'original count is 18');
EXPECTED_ORIGINAL.forEach(([slug, sku, price], i) => {
  const p = original[i];
  check(p.slug === slug && p.sku === sku && p.price === price, `original[${i}] preserved (${p.slug}/${p.sku}/${p.price})`);
});

// ── images exist, sized, extra are 800x920 ──
function jpegSize(buf) {
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}
for (const p of products) {
  const file = path.join(root, 'public', p.images[0].url);
  check(fs.existsSync(file), `image exists for ${p.slug}: ${p.images[0].url}`);
  if (fs.existsSync(file)) check(fs.statSync(file).size > 5000, `image >5KB for ${p.slug}`);
}
for (const p of extra) {
  const buf = fs.readFileSync(path.join(root, 'public', p.images[0].url));
  const dim = jpegSize(buf);
  check(dim && dim.w === 800 && dim.h === 920, `extra image 800x920 for ${p.slug} (got ${dim && dim.w}x${dim && dim.h})`);
  check(buf.length < 300000, `extra image <300KB for ${p.slug} (${buf.length})`);
}

// ── categories / collections coverage ──
const catCounts = {};
for (const p of products) for (const c of p.categorySlugs) catCounts[c] = (catCounts[c] || 0) + 1;
// Task list mapped to architecture: sports->sport, limited editions->limited-edition
const REQUIRED_CATS = ['mens-watches', 'womens-watches', 'automatic-watches', 'mechanical-watches',
  'chronograph', 'minimalist', 'sport', 'dress-watches', 'limited-edition', 'leather-strap',
  'stainless-steel', 'gold-tone'];
for (const c of REQUIRED_CATS) check((catCounts[c] || 0) >= 3, `category ${c} has >=3 products (got ${catCounts[c] || 0})`);
const catSlugs = new Set(CATALOGUE_CATEGORIES.map(([, slug]) => slug));
for (const c of Object.keys(catCounts)) check(catSlugs.has(c), `category record exists for ${c}`);

const colCounts = countBy(products, (p) => p.collectionSlug);
const REQUIRED_COLS = ['emerald-royal', 'chronograph-atelier', 'heritage', 'minimalist',
  'limited-editions', 'nocturne', 'sovereign-series'];
for (const c of REQUIRED_COLS) check((colCounts[c] || 0) >= 4, `collection ${c} has >=4 products (got ${colCounts[c] || 0})`);
const colSlugs = new Set(CATALOGUE_COLLECTIONS.map((c) => c.slug));
for (const c of Object.keys(colCounts)) check(colSlugs.has(c), `collection record exists for ${c}`);
for (const c of CATALOGUE_COLLECTIONS) {
  check(fs.existsSync(path.join(root, 'public', c.image)), `collection image exists: ${c.slug} ${c.image}`);
}

// ── price / stock / specs / flags ──
for (const p of products) {
  check(p.price >= 100000 && p.price <= 1000000, `plausible PKR price ${p.slug}: ${p.price}`);
  if (p.salePrice) check(p.salePrice < p.price, `sale < price ${p.slug}`);
  check(p.stock > 0, `stock > 0 ${p.slug}`);
  for (const f of ['movement', 'caseMaterial', 'caseSize', 'dialColor', 'strapMaterial', 'strapColor', 'waterResistance', 'glass', 'description', 'story']) {
    check(!!p[f], `spec ${f} present ${p.slug}`);
  }
  check(p.variants.length >= 1 && p.variants[0].stock >= 0, `variants present ${p.slug}`);
  check(p.status === 'published', `published ${p.slug}`);
}
for (const flag of ['featured', 'bestseller', 'newArrival', 'limited']) {
  const n = products.filter((p) => p[flag]).length;
  check(n >= 5 && n <= products.length / 2, `flag ${flag} distributed sensibly (${n})`);
}

// ── description/spec consistency + no invented certifications ──
for (const p of extra) {
  const d = p.description.toLowerCase();
  check(d.includes(p.dialColor.toLowerCase()), `description mentions dial ${p.slug}`);
  check(d.includes(p.caseSize.toLowerCase()), `description mentions size ${p.slug}`);
  check(d.includes(p.movement.toLowerCase()), `description mentions movement ${p.slug}`);
  check(d.includes(p.strapColor.toLowerCase()), `description mentions strap colour ${p.slug}`);
  check(!/cosc|swiss made|chronometer certified|iso \d/i.test(p.description), `no invented certification ${p.slug}`);
  check(!!p.seoTitle && !!p.seoDescription && p.seoDescription.includes('Tags:'), `search metadata ${p.slug}`);
}

// ── seed idempotency: builder determinism + $setOnInsert simulation ──
const again = buildCatalogueProducts();
check(JSON.stringify(products.map((p) => [p.slug, p.sku])) === JSON.stringify(again.map((p) => [p.slug, p.sku])),
  'builder deterministic across runs');
const store = new Map(); // slug -> doc, simulating updateOne({slug},{$setOnInsert:doc},{upsert:true})
const applySeed = (docs) => {
  let inserted = 0;
  for (const doc of docs) if (!store.has(doc.slug)) { store.set(doc.slug, { ...doc }); inserted++; }
  return inserted;
};
check(applySeed(extra) === extra.length, 'first seed inserts all extra products');
store.get(extra[0].slug).price = 1; // simulate admin edit
check(applySeed(buildExtraProducts()) === 0, 're-seed inserts nothing (no duplicates)');
check(store.get(extra[0].slug).price === 1, 're-seed preserves admin edit ($setOnInsert)');
check(store.size === extra.length, 'store size stable after re-seed');

console.log(`\nCatalogue: ${products.length} products (${original.length} original + ${extra.length} expansion)`);
console.log('Collections:', colCounts);
console.log('Categories:', catCounts);
console.log('Flags:', Object.fromEntries(['featured', 'bestseller', 'newArrival', 'limited'].map((f) => [f, products.filter((p) => p[f]).length])));
if (failures) { console.error(`\n${failures} FAILURE(S)`); process.exit(1); }
console.log('\nALL CATALOGUE TESTS PASSED');
