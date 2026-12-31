// AUREVÉ Admin Dashboard BI + Products catalogue verification.
// Self-contained: boots an ephemeral MongoDB (mongodb-memory-server) and a
// production Next server against it, seeds deterministic fixtures, then
// exercises the real HTTP APIs as super_admin / manager / product_manager /
// support. Requires a build first (npm run build), or pass BUILD=1.
//
//   node scripts/test-admin-products.mjs
//   BUILD=1 node scripts/test-admin-products.mjs
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 20000 + Math.floor(Math.random() * 20000);
const BASE = `http://127.0.0.1:${PORT}`;
let pass = 0; let fail = 0;
function check(name, ok, extra = '') {
  if (ok) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${extra}`); }
}
const eq = (name, got, want) => check(name, got === want, `(got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`);

/* Asia/Karachi fixture dates (UTC+5, no DST): noon PKT, N days ago. */
const PKT = 5 * 3600000;
const pktTodayKey = new Date(Date.now() + PKT).toISOString().slice(0, 10);
const pktNoonDaysAgo = (n) => new Date(Date.parse(`${pktTodayKey}T00:00:00Z`) - PKT + 12 * 3600000 - n * 86400000);
const keyDaysAgo = (n) => new Date(Date.parse(`${pktTodayKey}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);

function jar() {
  let cookie = '';
  return {
    async call(p, opts = {}) {
      const res = await fetch(BASE + p, {
        ...opts,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(opts.headers || {}) },
        redirect: 'manual',
      });
      const set = res.headers.get('set-cookie');
      if (set && set.includes('aureve_session=')) cookie = set.split(';')[0];
      const text = await res.text().catch(() => '');
      let body = null;
      try { body = JSON.parse(text); } catch { /* csv etc */ }
      return { status: res.status, body, text, headers: res.headers };
    },
  };
}
const data = (r) => r.body?.data;

async function main() {
  if (!fs.existsSync(path.join(root, '.next/BUILD_ID'))) {
    if (process.env.BUILD === '1') {
      console.log('Building…');
      const b = spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
      if (b.status !== 0) throw new Error('build failed');
    } else throw new Error('No build found — run `npm run build` first, or BUILD=1 node scripts/test-admin-products.mjs');
  }

  const mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri('aureve-test-admin');
  const env = {
    ...process.env, NODE_ENV: 'production', MONGODB_URI: uri,
    SESSION_SECRET: 'test-admin-products-secret-0123456789',
    ADMIN_EMAIL: 'root@aureve.test', ADMIN_PASSWORD: 'RootPass123',
  };
  delete env.CLOUDINARY_CLOUD_NAME; delete env.CLOUDINARY_API_KEY; delete env.CLOUDINARY_API_SECRET;
  const server = spawn(path.join(root, 'node_modules/.bin/next'), ['start', '-p', String(PORT), '-H', '127.0.0.1'],
    { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let serverLog = '';
  server.stdout.on('data', (d) => { serverLog += d; });
  server.stderr.on('data', (d) => { serverLog += d; });

  try {
    // Wait for the server + seed.
    let up = false;
    for (let i = 0; i < 120 && !up; i++) {
      try { const r = await fetch(`${BASE}/api/health`); up = r.ok; } catch { /* not yet */ }
      if (!up) await new Promise((r) => setTimeout(r, 500));
    }
    if (!up) throw new Error(`server did not start\n${serverLog.slice(-2000)}`);
    check('server boots on ephemeral DB', true);

    /* ── Deterministic fixtures (seed catalogue replaced) ── */
    await mongoose.connect(uri);
    const db = mongoose.connection.db;
    const hash = await bcrypt.hash('TestPass123', 4);
    const now = new Date();
    await Promise.all(['products', 'orders', 'users', 'activitylogs', 'inventorytxes']
      .map((c) => db.collection(c).deleteMany({})));
    const oid = () => new mongoose.Types.ObjectId();
    const user = (name, email, role, createdAt, status = 'active') => ({
      _id: oid(), name, email, passwordHash: hash, role, status,
      emailVerified: status === 'active', tokenVersion: 0, createdAt, updatedAt: now,
    });
    await db.collection('users').insertMany([
      user('Root Admin', 'root@aureve.test', 'super_admin', pktNoonDaysAgo(90)),
      user('Mina Manager', 'manager@aureve.test', 'manager', pktNoonDaysAgo(90)),
      user('Pia Product', 'pm@aureve.test', 'product_manager', pktNoonDaysAgo(90)),
      user('Sue Support', 'support@aureve.test', 'support', pktNoonDaysAgo(90)),
      user('Cust One', 'cust1@example.com', 'customer', pktNoonDaysAgo(0)),
      user('Cust Two', 'cust2@example.com', 'customer', pktNoonDaysAgo(10)),
      user('Cust Three', 'cust3@example.com', 'customer', pktNoonDaysAgo(40)),
      user('Cust Pending', 'pending@example.com', 'customer', pktNoonDaysAgo(0), 'pending'),
    ]);
    const product = (name, sku, slug, price, salePrice, stock, status, collectionSlug, categorySlugs, featured) => ({
      _id: oid(), name, sku, slug, price, salePrice, stock, lowStockThreshold: 3, status,
      collectionSlug, categorySlugs, featured, bestseller: false, newArrival: false, limited: false,
      gender: 'unisex', movement: 'Automatic', caseMaterial: 'Stainless steel', caseSize: '40mm',
      dialColor: 'Emerald green', strapMaterial: 'Leather', strapColor: 'Brown', waterResistance: '100m',
      description: `${name} description`, images: [{ url: '/images/hero-emerald.webp', alt: name }],
      variants: [], views: 0, soldCount: 999, // deliberately wrong: soldQty must come from orders
      createdAt: pktNoonDaysAgo(60), updatedAt: pktNoonDaysAgo(1),
    });
    const [pA, pB, pC, pD] = [
      product('Alpha Emerald', 'TEST-A', 'alpha-emerald', 100000, 80000, 10, 'published', 'emerald-royal', ['mens-watches', 'automatic-watches'], true),
      product('Beta Heritage', 'TEST-B', 'beta-heritage', 200000, null, 2, 'published', 'heritage', ['womens-watches'], false),
      product('Gamma Draft', 'TEST-C', 'gamma-draft', 300000, null, 0, 'draft', 'emerald-royal', ['mens-watches'], false),
      product('Delta Archive', 'TEST-D', 'delta-archive', 50000, null, 5, 'archived', 'heritage', ['classic'], false),
    ];
    await db.collection('products').insertMany([pA, pB, pC, pD]);
    const order = (n, daysAgo, status, total, items) => ({
      _id: oid(), orderNumber: `AUR-T${n}`, customer: { name: `Buyer ${n}`, email: `b${n}@example.com` },
      items, subtotal: total, discount: 0, shippingFee: 0, total, status,
      paymentMethod: 'cod', paymentStatus: status === 'delivered' ? 'cod_collected' : 'cod_pending',
      createdAt: pktNoonDaysAgo(daysAgo), updatedAt: pktNoonDaysAgo(daysAgo),
    });
    const line = (p, qty, unitPrice) => ({ productId: p._id, slug: p.slug, name: p.name, qty, unitPrice });
    await db.collection('orders').insertMany([
      order(1, 0, 'delivered', 160000, [line(pA, 2, 80000)]),
      order(2, 0, 'pending', 200000, [line(pB, 1, 200000)]),
      order(3, 10, 'delivered', 280000, [line(pA, 1, 80000), line(pB, 1, 200000)]),
      order(4, 40, 'delivered', 400000, [line(pB, 2, 200000)]),
      order(5, 0, 'cancelled', 999999, [line(pA, 9, 80000)]),
      order(6, 2, 'refunded', 888888, [line(pA, 8, 80000)]),
    ]);

    const login = async (email) => {
      const j = jar();
      const r = await j.call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'TestPass123' }) });
      if (r.status !== 200) throw new Error(`login ${email} failed: ${r.status} ${JSON.stringify(r.body)}`);
      return j;
    };
    const rootJ = await login('root@aureve.test');
    const pmJ = await login('pm@aureve.test');
    const mgrJ = await login('manager@aureve.test');
    const supJ = await login('support@aureve.test');
    check('staff logins (super/manager/product_manager/support)', true);

    /* ── Dashboard BI vs seeded data ── */
    const anon = await jar().call('/api/admin/dashboard?range=30');
    eq('dashboard: anonymous rejected 401', anon.status, 401);

    const dash = async (qs) => data(await rootJ.call(`/api/admin/dashboard?${qs}`));
    const today = await dash('range=today');
    eq('dashboard today: revenue', today.stats.revenue, 360000);
    eq('dashboard today: totalOrders incl. cancelled', today.stats.totalOrders, 3);
    eq('dashboard today: validOrders', today.stats.validOrders, 2);
    eq('dashboard today: newCustomers', today.stats.newCustomers, 1);
    eq('dashboard today: totalCustomers (pending excluded)', today.stats.totalCustomers, 3);
    eq('dashboard today: pendingCustomers', today.stats.pendingCustomers, 1);
    eq('dashboard: pendingOrders snapshot', today.stats.pendingOrders, 1);
    eq('dashboard: totalProducts', today.stats.totalProducts, 4);
    eq('dashboard: published', today.stats.published, 2);
    eq('dashboard: lowStock', today.stats.lowStock, 1);
    eq('dashboard: outOfStock', today.stats.outOfStock, 1);
    eq('dashboard today: best seller units (Alpha)', today.bestSellers.find((b) => b.slug === 'alpha-emerald')?.units, 2);
    eq('dashboard today: sales by collection (Emerald Royal)',
      today.salesByCollection.find((c) => c.slug === 'emerald-royal')?.revenue, 160000);
    eq('dashboard today: hourly series sums to revenue',
      today.series.reduce((s, p) => s + p.revenue, 0), 360000);
    check('dashboard today: recent orders in range', today.recentOrders.length === 3);
    check('dashboard today: recent registrations in range', today.recentRegistrations.length === 2);

    const d7 = await dash('range=7');
    eq('dashboard 7d: revenue (refunded excluded)', d7.stats.revenue, 360000);
    eq('dashboard 7d: totalOrders', d7.stats.totalOrders, 4);
    const d30 = await dash('range=30');
    eq('dashboard 30d: revenue', d30.stats.revenue, 640000);
    eq('dashboard 30d: newCustomers', d30.stats.newCustomers, 2);
    eq('dashboard 30d: series sums to revenue', d30.series.reduce((s, p) => s + p.revenue, 0), 640000);
    eq('dashboard 30d: series orders sum to valid', d30.series.reduce((s, p) => s + p.orders, 0), 3);
    eq('dashboard 30d: customer growth ends at total',
      d30.series.at(-1).cumulativeCustomers, 3);
    eq('dashboard 30d: best seller Alpha units', d30.bestSellers.find((b) => b.slug === 'alpha-emerald')?.units, 3);
    const d90 = await dash('range=90');
    eq('dashboard 90d: revenue', d90.stats.revenue, 1040000);
    eq('dashboard 90d: newCustomers', d90.stats.newCustomers, 3);
    check('dashboard: date filter changes results', today.stats.revenue !== d30.stats.revenue && d30.stats.revenue !== d90.stats.revenue);

    const custom = await dash(`range=custom&from=${keyDaysAgo(11)}&to=${keyDaysAgo(9)}`);
    eq('dashboard custom: revenue', custom.stats.revenue, 280000);
    eq('dashboard custom: orders', custom.stats.totalOrders, 1);
    const badCustom = await rootJ.call(`/api/admin/dashboard?range=custom&from=${keyDaysAgo(1)}&to=${keyDaysAgo(5)}`);
    eq('dashboard custom: from>to rejected 400', badCustom.status, 400);
    eq('dashboard: inventory units', d30.inventory.units, 17);
    eq('dashboard: inventory healthy', d30.inventory.healthy, 2);
    check('dashboard: inventory attention lists low+out', d30.inventory.attention.length === 2);
    const supDash = await supJ.call('/api/admin/dashboard?range=30');
    eq('dashboard: support role (has dashboard perm) allowed', supDash.status, 200);

    /* ── Products list: stats, filters, search, sort, pagination, sold ── */
    const list = async (qs, j = rootJ) => data(await j.call(`/api/admin/products?${qs}`));
    const all = await list('limit=24');
    eq('products: total', all.total, 4);
    eq('products stats: published', all.stats.published, 2);
    eq('products stats: draft', all.stats.draft, 1);
    eq('products stats: outOfStock', all.stats.outOfStock, 1);
    eq('products stats: lowStock', all.stats.lowStock, 1);
    eq('products stats: featured', all.stats.featured, 1);
    check('products: categories+collections meta present', all.categories.length > 0 && all.collections.length > 0,
      `categories=${all.categories?.length} collections=${all.collections?.length}`);
    eq('products: canDelete true for super_admin', all.canDelete, true);
    const soldA = all.rows.find((r) => r.sku === 'TEST-A')?.soldQty;
    const soldB = all.rows.find((r) => r.sku === 'TEST-B')?.soldQty;
    eq('soldQty Alpha from orders (cancelled/refunded excluded, counter ignored)', soldA, 3);
    eq('soldQty Beta from orders', soldB, 4);

    eq('filter search name', (await list('q=alpha')).total, 1);
    eq('filter search SKU', (await list('q=TEST-B')).rows[0]?.slug, 'beta-heritage');
    eq('filter search slug', (await list('q=gamma-draft')).total, 1);
    eq('filter category', (await list('category=womens-watches')).total, 1);
    eq('filter collection', (await list('collection=emerald-royal')).total, 2);
    eq('filter stock=low', (await list('stock=low')).rows[0]?.sku, 'TEST-B');
    eq('filter stock=out', (await list('stock=out')).rows[0]?.sku, 'TEST-C');
    eq('filter status=draft', (await list('status=draft')).total, 1);
    eq('filter featured=true', (await list('featured=true')).rows[0]?.sku, 'TEST-A');
    eq('filter price range', (await list('minPrice=150000&maxPrice=250000')).rows[0]?.sku, 'TEST-B');
    eq('sort price_asc first', (await list('sort=price_asc')).rows[0]?.sku, 'TEST-D');
    eq('sort sold_desc first', (await list('sort=sold_desc')).rows[0]?.sku, 'TEST-B');
    eq('sort updated_desc returns all', (await list('sort=updated_desc')).total, 4);
    const page2 = await list('limit=2&page=2&sort=price_asc');
    check('pagination server-side', page2.rows.length === 2 && page2.pages === 2 && page2.page === 2 && page2.total === 4);

    /* ── Create / edit / publish / feature / stock / duplicate / delete ── */
    const created = await rootJ.call('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Epsilon Test', sku: 'TEST-E', slug: 'epsilon-test', price: 120000, salePrice: 99000,
        stock: 7, status: 'draft', collectionSlug: 'heritage', categorySlugs: ['classic'],
        gender: 'men', movement: 'Quartz', caseMaterial: 'Steel', caseSize: '38mm', dialColor: 'Ivory',
        strapMaterial: 'Leather', waterResistance: '50m', images: [{ url: '/images/hero-emerald.webp', alt: 'Epsilon' }],
      }),
    });
    eq('create product 201', created.status, 201);
    const eId = data(created)._id;
    const dupSku = await rootJ.call('/api/admin/products', {
      method: 'POST', body: JSON.stringify({ name: 'Clone', sku: 'TEST-E', price: 1000 }),
    });
    eq('create duplicate SKU rejected 409', dupSku.status, 409);
    const badSale = await rootJ.call('/api/admin/products', {
      method: 'POST', body: JSON.stringify({ name: 'Bad', sku: 'TEST-BAD', price: 1000, salePrice: 2000 }),
    });
    eq('create sale>=price rejected 400', badSale.status, 400);

    let r = await rootJ.call(`/api/admin/products/${eId}`, { method: 'PATCH', body: JSON.stringify({ price: 130000 }) });
    eq('edit price', data(r).price, 130000);
    r = await rootJ.call(`/api/admin/products/${eId}`, { method: 'PATCH', body: JSON.stringify({ status: 'published' }) });
    eq('publish toggle', data(r).status, 'published');
    r = await rootJ.call(`/api/admin/products/${eId}`, { method: 'PATCH', body: JSON.stringify({ status: 'draft' }) });
    eq('unpublish toggle', data(r).status, 'draft');
    r = await rootJ.call(`/api/admin/products/${eId}`, { method: 'PATCH', body: JSON.stringify({ featured: true }) });
    eq('feature toggle on', data(r).featured, true);
    r = await rootJ.call(`/api/admin/products/${eId}`, { method: 'PATCH', body: JSON.stringify({ featured: false }) });
    eq('feature toggle off', data(r).featured, false);
    r = await rootJ.call(`/api/admin/products/${eId}`, { method: 'PATCH', body: JSON.stringify({ stock: 42 }) });
    eq('inline stock update', data(r).stock, 42);
    const tx = await db.collection('inventorytxes').findOne({ sku: 'TEST-E' });
    check('stock update writes inventory transaction', tx && tx.change === 35 && tx.stockAfter === 42);
    r = await rootJ.call(`/api/admin/products/${eId}`, { method: 'PATCH', body: JSON.stringify({ stock: -1 }) });
    eq('negative stock rejected 400', r.status, 400);

    const dup = await rootJ.call(`/api/admin/products/${eId}/duplicate`, { method: 'POST', body: '{}' });
    eq('duplicate 201', dup.status, 201);
    check('duplicate is draft with new SKU/slug',
      data(dup).status === 'draft' && data(dup).sku !== 'TEST-E' && data(dup).slug !== 'epsilon-test');
    const dupId = data(dup)._id;

    /* ── Role restriction on deletion ── */
    const pmList = await list('limit=5', pmJ);
    eq('product_manager can list, canDelete false', pmList.canDelete, false);
    r = await pmJ.call(`/api/admin/products/${dupId}`, { method: 'DELETE' });
    eq('product_manager delete restricted 403', r.status, 403);
    check('delete restriction explains reason', /restricted to Super Admin and Admin/i.test(r.body?.error || ''));
    r = await mgrJ.call(`/api/admin/products/${dupId}`, { method: 'DELETE' });
    eq('manager delete restricted 403', r.status, 403);
    r = await pmJ.call('/api/admin/products/bulk', { method: 'POST', body: JSON.stringify({ ids: [dupId], action: 'delete' }) });
    eq('product_manager bulk delete restricted 403', r.status, 403);
    r = await supJ.call('/api/admin/products');
    eq('support cannot access products 403', r.status, 403);
    r = await rootJ.call(`/api/admin/products/${dupId}`, { method: 'DELETE' });
    eq('super_admin delete works', r.status, 200);
    eq('deleted product gone', (await list('q=epsilon-test-copy')).total, 0);

    /* ── Bulk publish / feature / unpublish / delete ── */
    const mk = async (sku) => data(await rootJ.call('/api/admin/products', {
      method: 'POST', body: JSON.stringify({ name: `Bulk ${sku}`, sku, price: 60000, stock: 3, status: 'draft' }),
    }))._id;
    const fId = await mk('TEST-F'); const gId = await mk('TEST-G');
    r = await rootJ.call('/api/admin/products/bulk', { method: 'POST', body: JSON.stringify({ ids: [fId, gId], action: 'publish' }) });
    eq('bulk publish affected', data(r).affected, 2);
    eq('bulk publish applied', (await list('q=TEST-F')).rows[0]?.status, 'published');
    r = await rootJ.call('/api/admin/products/bulk', { method: 'POST', body: JSON.stringify({ ids: [fId, gId], action: 'feature' }) });
    eq('bulk feature affected', data(r).affected, 2);
    r = await rootJ.call('/api/admin/products/bulk', { method: 'POST', body: JSON.stringify({ ids: [fId, gId], action: 'unpublish' }) });
    eq('bulk unpublish affected', data(r).affected, 2);
    eq('bulk unpublish applied', (await list('q=TEST-G')).rows[0]?.status, 'draft');
    r = await rootJ.call('/api/admin/products/bulk', { method: 'POST', body: JSON.stringify({ ids: [fId, gId], action: 'delete' }) });
    eq('bulk delete (super) affected', data(r).affected, 2);
    r = await rootJ.call('/api/admin/products/bulk', { method: 'POST', body: JSON.stringify({ ids: [], action: 'publish' }) });
    eq('bulk empty selection rejected 400', r.status, 400);

    /* ── CSV export ── */
    const exp = await rootJ.call('/api/admin/products/export?collection=emerald-royal');
    eq('export 200', exp.status, 200);
    check('export is CSV attachment', /text\/csv/.test(exp.headers.get('content-type') || '')
      && /attachment/.test(exp.headers.get('content-disposition') || ''));
    check('export header has sku/soldQty', exp.text.includes('"sku"') && exp.text.includes('"soldQty"'));
    check('export filtered: Alpha+Gamma present, Beta absent',
      exp.text.includes('TEST-A') && exp.text.includes('TEST-C') && !exp.text.includes('TEST-B'));
    const alphaLine = exp.text.split('\r\n').find((l) => l.includes('TEST-A')) || '';
    check('export soldQty for Alpha = 3', /,"3",/.test(alphaLine), alphaLine.slice(0, 200));
    eq('export count header', exp.headers.get('x-export-count'), '2');

    /* ── CSV import: dry-run report, commit, no duplicates ── */
    const csv = [
      'name,sku,slug,price,salePrice,stock,status,collectionSlug,categories,gender,movement,featured,images',
      'Hotel Import,TEST-H,hotel-import,150000,,9,published,heritage,classic,unisex,Automatic,true,/images/hero-emerald.webp',
      'Alpha Emerald,TEST-A,alpha-emerald,111000,80000,10,published,emerald-royal,mens-watches,men,Automatic,true,/images/hero-emerald.webp',
      'Broken Row,TEST-X,broken-row,1000,2000,1,draft,heritage,classic,unisex,Quartz,false,',
      'Hotel Again,TEST-H,hotel-again,150000,,1,draft,heritage,classic,unisex,Automatic,false,',
      'Slug Thief,TEST-Y,beta-heritage,150000,,1,draft,heritage,classic,unisex,Automatic,false,',
    ].join('\n');
    const dry = data(await rootJ.call('/api/admin/products/import', { method: 'POST', body: JSON.stringify({ csv, dryRun: true }) }));
    eq('import dry-run: would create', dry.created, 1);
    eq('import dry-run: would update', dry.updated, 1);
    eq('import dry-run: failed rows', dry.failed, 3);
    check('import dry-run: per-row errors with line numbers',
      dry.errors.length === 3 && dry.errors.every((e) => /^Row \d+:/.test(e)), JSON.stringify(dry.errors));
    eq('import dry-run: nothing saved', (await list('q=TEST-H')).total, 0);
    eq('import dry-run: Alpha price untouched', (await list('q=TEST-A')).rows[0]?.price, 100000);

    const commit = data(await rootJ.call('/api/admin/products/import', { method: 'POST', body: JSON.stringify({ csv, dryRun: false }) }));
    eq('import commit: created', commit.created, 1);
    eq('import commit: updated', commit.updated, 1);
    eq('import commit: failed', commit.failed, 3);
    eq('import commit: Hotel exists once', (await list('q=TEST-H')).total, 1);
    eq('import commit: Alpha price updated in place', (await list('q=TEST-A')).rows[0]?.price, 111000);
    const again = data(await rootJ.call('/api/admin/products/import', {
      method: 'POST',
      body: JSON.stringify({ csv: 'name,sku,slug,price,stock,status\nHotel Import,TEST-H,hotel-import,151000,8,published', dryRun: false }),
    }));
    eq('re-import same SKU updates, never duplicates', again.updated, 1);
    eq('still exactly one TEST-H', (await list('q=TEST-H')).total, 1);
    const noCols = await rootJ.call('/api/admin/products/import', { method: 'POST', body: JSON.stringify({ csv: 'foo,bar\n1,2', dryRun: true }) });
    eq('import missing columns rejected 400', noCols.status, 400);

    /* ── Audit trail ── */
    const logs = await db.collection('activitylogs').find({ entity: 'Product' }).toArray();
    const actions = new Set(logs.map((l) => l.action));
    for (const a of ['create', 'update', 'publish', 'feature', 'stock-update', 'duplicate', 'delete',
      'bulk-publish', 'bulk-delete', 'export', 'import']) {
      check(`audit log has ${a}`, actions.has(a), [...actions].join(','));
    }
    check('audit entries carry actor', logs.every((l) => l.actor && l.actorRole));

    /* ── Pages render (server guard + client shells) ── */
    for (const p of ['/admin', '/admin/products', '/admin/products/new', `/admin/products/${eId}`]) {
      const r2 = await rootJ.call(p);
      eq(`page ${p} renders 200`, r2.status, 200);
    }
    const dashPage = await rootJ.call('/admin');
    check('dashboard page has AUREVÉ BI shell', dashPage.text.includes('Dashboard'));
    const prodPage = await rootJ.call('/admin/products');
    check('products page has catalogue shell', prodPage.text.includes('Products'));
  } finally {
    server.kill('SIGTERM');
    await mongoose.disconnect().catch(() => {});
    await mongo.stop().catch(() => {});
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
}

main().catch((e) => { console.error('FATAL', e); process.exitCode = 1; });
