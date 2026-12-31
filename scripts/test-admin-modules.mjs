// Admin modules verification (Worker A): refunds workflow, hero slides
// persistence, testimonials moderation, wishlists admin auth + records,
// notifications broadcast, products bulk archive/unarchive, dashboard
// stats, customizer configs.
// Requires a server on an ephemeral/test DB with the test mailer capture
// and a seeded super admin, e.g.:
//   ADMIN_EMAIL=adm-super@example.com ADMIN_PASSWORD=<test-pw> \
//   EMAIL_TEST_CAPTURE_FILE=/tmp/aureve-admin-mail.jsonl MONGODB_URI=<test-uri> \
//   npx next start -p 3228
//   BASE=http://localhost:3228 CAPTURE=/tmp/aureve-admin-mail.jsonl \
//   ADMIN_EMAIL=adm-super@example.com ADMIN_PASSWORD=<test-pw> \
//   node scripts/test-admin-modules.mjs
// Never run against production: it creates orders/refunds/reviews and
// rewrites the hero slides (restoring the originals at the end).
import fs from 'fs';

const BASE = process.env.BASE || 'http://localhost:3228';
const CAPTURE = process.env.CAPTURE || '/tmp/aureve-admin-mail.jsonl';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'adm-super@example.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) { console.error('ADMIN_PASSWORD env is required'); process.exit(2); }
const PW = 'AdminModules123';
const stamp = Date.now();
let pass = 0, fail = 0;
function check(name, ok, extra = '') {
  if (ok) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${String(extra).slice(0, 300)}`); }
}
function jar() {
  let cookie = '';
  return {
    async call(path, opts = {}) {
      const res = await fetch(BASE + path, {
        ...opts,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(opts.headers || {}) },
        redirect: 'manual',
      });
      const set = res.headers.get('set-cookie');
      if (set && set.includes('aureve_session=')) cookie = set.split(';')[0];
      const text = await res.text().catch(() => '');
      let body = null;
      try { body = JSON.parse(text); } catch { /* html */ }
      return { status: res.status, body, text };
    },
  };
}
const codeFor = (email) => {
  if (!fs.existsSync(CAPTURE)) return null;
  const mails = fs.readFileSync(CAPTURE, 'utf8').trim().split('\n').filter(Boolean)
    .map((l) => { try { return JSON.parse(l); } catch { return null; } })
    .filter((m) => m && m.to === email && m.template === 'verify');
  const last = mails.at(-1);
  return last ? (String(last.text).match(/code is: (\d{6})/) || [])[1] : null;
};
const emailOf = (label) => `adm-${label}-${stamp}@example.com`;

async function makeCustomer(label) {
  const email = emailOf(label);
  const u = jar();
  const guest = { 'x-guest-id': `adm-guest-${label}-${stamp}` };
  let r = await u.call('/api/auth/signup', {
    method: 'POST', headers: guest,
    body: JSON.stringify({ name: `Adm${stamp} ${label}`, email, phone: '03001234567', password: PW }),
  });
  check(`${label}: signup pending`, r.status === 200 && r.body?.pendingVerification === true, JSON.stringify(r.body));
  let code = codeFor(email);
  for (let i = 0; !code && i < 25; i++) {
    await new Promise((res) => setTimeout(res, 200));
    code = codeFor(email);
  }
  r = await u.call('/api/auth/verify', { method: 'POST', headers: guest, body: JSON.stringify({ email, code }) });
  check(`${label}: verify activates`, r.status === 200 && r.body?.user?.emailVerified === true, JSON.stringify(r.body));
  return { u, email, guest, id: r.body?.user?.id };
}
async function makeStaff(admin, label, role) {
  const email = emailOf(label);
  const r = await admin.call('/api/admin/staff', {
    method: 'POST', body: JSON.stringify({ name: `Adm${stamp} ${label}`, email, role, password: PW }),
  });
  check(`staff ${label} (${role}) created`, r.status === 201, JSON.stringify(r.body));
  const u = jar();
  const login = await u.call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: PW }) });
  check(`staff ${label} can log in`, login.status === 200, JSON.stringify(login.body));
  return { u, email };
}
async function placeOrder(customer, product) {
  let r = await customer.u.call('/api/cart', {
    method: 'POST', headers: customer.guest,
    body: JSON.stringify({ action: 'add', slug: product.slug, qty: 1 }),
  });
  if (r.status !== 200) return null;
  r = await customer.u.call('/api/checkout', {
    method: 'POST', headers: customer.guest,
    body: JSON.stringify({
      customer: { name: 'Test Buyer', email: customer.email, phone: '03001234567' },
      shippingAddress: { line1: '1 Test Street', city: 'Karachi', province: 'Sindh' },
      paymentMethod: 'cod',
    }),
  });
  return r.body?.order || null;
}

async function main() {
  const admin = jar();
  let r = await admin.call('/api/auth/login', {
    method: 'POST', body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  check('super admin login', r.status === 200 && r.body?.user?.role === 'super_admin', JSON.stringify(r.body));

  const buyer = await makeCustomer('buyer');
  const other = await makeCustomer('other');
  const support = await makeStaff(admin, 'support1', 'support');
  const productMgr = await makeStaff(admin, 'productmgr1', 'product_manager');
  const orderMgr = await makeStaff(admin, 'ordermgr1', 'order_manager');

  const prods = (await jar().call('/api/products')).body?.products || [];
  const product = prods.find((p) => p.stock > 3);
  check('seeded product available', !!product);
  const order = await placeOrder(buyer, product);
  check('buyer COD order placed', !!order?.orderNumber && order.total > 0, JSON.stringify(order));
  const orderId = order.id || order._id;

  // --- Refunds: customer request rules ---------------------------------
  r = await buyer.u.call('/api/account/refunds', {
    method: 'POST', body: JSON.stringify({ orderId, amount: 1000, reason: 'Changed my mind' }),
  });
  check('refund request blocked before delivery (409, cancel instead)', r.status === 409, JSON.stringify(r.body));
  r = await other.u.call('/api/account/refunds', {
    method: 'POST', body: JSON.stringify({ orderId, amount: 1000, reason: 'Not my order at all' }),
  });
  check('refund request on someone else’s order is 404', r.status === 404, r.status);
  r = await jar().call('/api/account/refunds');
  check('guest cannot list refunds (401)', r.status === 401, r.status);

  // Deliver the order through the real status flow.
  for (const status of ['confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered']) {
    r = await admin.call(`/api/admin/orders/${orderId}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    if (r.status !== 200) break;
  }
  check('order delivered via admin flow', r.status === 200 && r.body?.data?.order?.status === 'delivered'
    && r.body.data.order.paymentStatus === 'cod_collected', JSON.stringify(r.body).slice(0, 200));

  const half = Math.floor(order.total / 2);
  r = await buyer.u.call('/api/account/refunds', {
    method: 'POST',
    body: JSON.stringify({ orderId, amount: order.total + 1, reason: 'More than I paid' }),
  });
  check('refund above order total rejected', r.status === 409, JSON.stringify(r.body));
  r = await buyer.u.call('/api/account/refunds', {
    method: 'POST',
    body: JSON.stringify({ orderId, amount: half, reason: 'Strap arrived scratched', method: 'bank_transfer' }),
  });
  check('customer refund request created', r.status === 201 && r.body?.refund?.status === 'requested',
    JSON.stringify(r.body));
  const refund1 = r.body?.refund?.id;
  r = await buyer.u.call('/api/account/refunds', {
    method: 'POST', body: JSON.stringify({ orderId, amount: 100, reason: 'Second request while open' }),
  });
  check('second open refund request blocked', r.status === 409, JSON.stringify(r.body));
  r = await buyer.u.call('/api/account/refunds');
  check('customer sees own refund status', r.status === 200
    && r.body.refunds.some((x) => x.id === refund1 && x.statusLabel.includes('requested')));
  r = await other.u.call('/api/account/refunds');
  check('other customer sees no refunds', r.status === 200 && r.body.refunds.length === 0);

  // --- Refunds: admin queue + RBAC --------------------------------------
  r = await buyer.u.call('/api/admin/refunds');
  check('customer 403 on admin refunds', r.status === 403, r.status);
  r = await productMgr.u.call('/api/admin/refunds');
  check('product manager 403 on refunds', r.status === 403, r.status);
  r = await orderMgr.u.call('/api/admin/refunds?status=requested&limit=50');
  check('order manager sees refund queue', r.status === 200
    && r.body.data.rows.some((x) => x._id === refund1), JSON.stringify(r.body).slice(0, 200));
  r = await admin.call(`/api/admin/refunds?orderId=${orderId}`);
  check('refundable balance = total (requested does not commit)',
    r.body?.data?.refundable === order.total && r.body.data.paidState === 'paid', JSON.stringify(r.body?.data));

  // Illegal transition: mark refunded before approval.
  r = await admin.call(`/api/admin/refunds/${refund1}`, {
    method: 'PATCH', body: JSON.stringify({ action: 'mark_refunded' }),
  });
  check('mark refunded before approval rejected', r.status === 409, JSON.stringify(r.body));
  r = await admin.call(`/api/admin/refunds/${refund1}`, {
    method: 'PATCH', body: JSON.stringify({ action: 'approve', note: 'Photo verified' }),
  });
  check('admin approves refund', r.status === 200 && r.body.data.refund.status === 'approved');
  r = await admin.call(`/api/admin/refunds?orderId=${orderId}`);
  check('approved refund commits balance', r.body.data.refundable === order.total - half);
  r = await admin.call(`/api/admin/refunds/${refund1}`, {
    method: 'PATCH',
    body: JSON.stringify({ action: 'mark_refunded', reference: `FT-TEST-${stamp}`, note: 'Sent to buyer bank' }),
  });
  check('admin marks manual payout refunded', r.status === 200
    && r.body.data.refund.status === 'refunded' && r.body.data.refund.reference === `FT-TEST-${stamp}`);
  r = await buyer.u.call('/api/account/notifications');
  check('customer notified of refund status', (r.body?.notifications || [])
    .some((n) => n.title.includes('Refund update') && n.body.includes('Refunded')));
  r = await admin.call(`/api/admin/orders/${orderId}`);
  check('partial refund leaves order delivered, history noted',
    r.body.data.status === 'delivered'
    && r.body.data.statusHistory.some((h) => h.note?.includes('partial refund')));

  // Admin-created refund for the remainder, then over-refund guard.
  const rest = order.total - half;
  r = await admin.call('/api/admin/refunds', {
    method: 'POST',
    body: JSON.stringify({ orderId, amount: rest + 500, reason: 'Too much', method: 'cash' }),
  });
  check('admin refund above refundable rejected', r.status === 409, JSON.stringify(r.body));
  r = await admin.call('/api/admin/refunds', {
    method: 'POST',
    body: JSON.stringify({ orderNumber: order.orderNumber, amount: rest, reason: 'Balance returned', method: 'cash' }),
  });
  check('admin creates refund by order number', r.status === 201, JSON.stringify(r.body));
  const refund2 = r.body.data.refund._id;
  await admin.call(`/api/admin/refunds/${refund2}`, { method: 'PATCH', body: JSON.stringify({ action: 'approve' }) });
  r = await admin.call(`/api/admin/refunds/${refund2}`, {
    method: 'PATCH', body: JSON.stringify({ action: 'mark_refunded', reference: 'CASH-1' }),
  });
  check('second refund paid out', r.status === 200 && r.body.data.refund.status === 'refunded');
  r = await admin.call(`/api/admin/orders/${orderId}`);
  check('fully refunded order paymentStatus=refunded', r.body.data.paymentStatus === 'refunded',
    JSON.stringify(r.body.data.paymentStatus));
  r = await admin.call('/api/admin/refunds', {
    method: 'POST', body: JSON.stringify({ orderId, amount: 100, reason: 'Nothing left' }),
  });
  check('refund after full refund rejected', r.status === 409);
  r = await admin.call('/api/admin/logs?limit=50');
  check('refund actions in audit log', (r.body?.data?.rows || [])
    .some((l) => String(l.action).startsWith('refund-')));

  // --- Hero slides --------------------------------------------------------
  r = await admin.call('/api/admin/hero-slides');
  check('hero slides GET returns 3 slots', r.status === 200 && r.body.data.slides.length === 3);
  const originalSlides = r.body.data.slides;
  r = await buyer.u.call('/api/admin/hero-slides');
  check('customer 403 on hero slides admin', r.status === 403);
  const edited = originalSlides.map((s, i) => (i === 0
    ? { ...s, eyebrow: `01 — Test ${stamp}`, headlineLines: ['TEST HEADLINE', 'SECOND LINE.'], copy: 'Test copy', visible: true }
    : i === 2 ? { ...s, visible: false } : s));
  r = await admin.call('/api/admin/hero-slides', { method: 'PUT', body: JSON.stringify({ slides: edited }) });
  check('hero slides saved', r.status === 200 && r.body.data.slides[0].eyebrow.includes('Test'), JSON.stringify(r.body).slice(0, 200));
  r = await admin.call('/api/admin/hero-slides');
  check('hero slides persist + visibility', r.body.data.slides[0].headlineLines[0] === 'TEST HEADLINE'
    && r.body.data.slides[2].visible === false);
  r = await jar().call('/');
  check('homepage hero shows saved slide, hides hidden slide',
    r.text.includes('TEST HEADLINE') && !r.text.includes('WORN TODAY'));
  r = await admin.call('/api/admin/hero-slides', {
    method: 'PUT', body: JSON.stringify({ slides: edited.map((s) => ({ ...s, visible: false })) }),
  });
  check('hiding all hero slides rejected', r.status === 400, JSON.stringify(r.body));
  r = await admin.call('/api/admin/hero-slides', {
    method: 'PUT', body: JSON.stringify({ slides: originalSlides }),
  });
  check('hero slides restored to originals', r.status === 200);

  // --- Testimonials -------------------------------------------------------
  r = await buyer.u.call('/api/reviews', {
    method: 'POST',
    body: JSON.stringify({ slug: product.slug, rating: 5, title: `Adm test ${stamp}`, body: 'Superb finishing, keeps perfect time.' }),
  });
  check('customer review submitted (pending)', r.status === 200, JSON.stringify(r.body));
  r = await admin.call(`/api/admin/testimonials?q=${encodeURIComponent(`Adm test ${stamp}`)}`);
  const review = r.body?.data?.rows?.[0];
  check('testimonials queue finds review', !!review && review.status === 'pending', JSON.stringify(r.body).slice(0, 200));
  r = await admin.call(`/api/admin/reviews/${review._id}`, {
    method: 'PATCH', body: JSON.stringify({ featured: true }),
  });
  check('featuring a pending review rejected', r.status === 409, JSON.stringify(r.body));
  r = await admin.call(`/api/admin/reviews/${review._id}`, {
    method: 'PATCH', body: JSON.stringify({ status: 'approved' }),
  });
  check('review approved', r.status === 200 && r.body.data.review.status === 'approved');
  r = await admin.call(`/api/admin/reviews/${review._id}`, {
    method: 'PATCH', body: JSON.stringify({ featured: true }),
  });
  check('approved review featured', r.status === 200 && r.body.data.review.featured === true);
  r = await admin.call('/api/admin/testimonials?filter=featured&limit=50');
  check('featured filter lists testimonial', r.body.data.rows.some((x) => x._id === review._id)
    && r.body.data.counts.featured >= 1);
  r = await admin.call(`/api/admin/reviews/${review._id}`, {
    method: 'PATCH', body: JSON.stringify({ status: 'hidden' }),
  });
  check('hide un-features testimonial', r.status === 200
    && r.body.data.review.status === 'hidden' && r.body.data.review.featured === false);
  r = await admin.call(`/api/admin/reviews/${review._id}`, {
    method: 'PATCH', body: JSON.stringify({ status: 'approved', featured: true }),
  });
  check('restore + re-feature in one call', r.status === 200 && r.body.data.review.featured === true);
  r = await buyer.u.call('/api/admin/testimonials');
  check('customer 403 on testimonials admin', r.status === 403);

  // --- Wishlists ------------------------------------------------------------
  r = await buyer.u.call('/api/wishlist', {
    method: 'POST', headers: buyer.guest, body: JSON.stringify({ slug: product.slug }),
  });
  check('buyer wishlists product', r.status === 200 && r.body.wishlisted === true, JSON.stringify(r.body));
  r = await buyer.u.call('/api/admin/wishlists');
  check('customer 403 on wishlists admin', r.status === 403);
  r = await productMgr.u.call('/api/admin/wishlists');
  check('product manager 403 on wishlists', r.status === 403);
  r = await support.u.call(`/api/admin/wishlists?q=${encodeURIComponent(buyer.email)}`);
  check('support sees wishlist record with owner + product', r.status === 200
    && r.body.data.rows.some((x) => x.owner.email === buyer.email && x.product.slug === product.slug),
  JSON.stringify(r.body).slice(0, 250));
  r = await admin.call('/api/admin/wishlists?limit=5');
  check('wishlists analytics present', r.body.data.stats.totalItems >= 1
    && r.body.data.top.some((t) => t.product.slug === product.slug));

  // --- Notifications broadcast ---------------------------------------------
  const title = `Adm broadcast ${stamp}`;
  r = await buyer.u.call('/api/admin/notifications', {
    method: 'POST', body: JSON.stringify({ audience: 'all', title, body: 'Nope' }),
  });
  check('customer cannot broadcast', r.status === 403);
  r = await admin.call('/api/admin/notifications', {
    method: 'POST',
    body: JSON.stringify({ audience: 'all', title, body: 'The Emerald Collection has arrived.', href: '/collections' }),
  });
  check('broadcast sent to active customers', r.status === 201 && r.body.data.sent >= 2, JSON.stringify(r.body));
  r = await buyer.u.call('/api/account/notifications');
  check('broadcast delivered to buyer account', (r.body?.notifications || []).some((n) => n.title === title));
  r = await other.u.call('/api/account/notifications');
  check('broadcast delivered to other account', (r.body?.notifications || []).some((n) => n.title === title));
  r = await admin.call('/api/admin/notifications?limit=5');
  check('broadcast grouped in admin list with read counts',
    (r.body.data.broadcasts || []).some((b) => b.title === title && b.recipients >= 2));
  r = await admin.call('/api/admin/notifications', {
    method: 'POST', body: JSON.stringify({ audience: 'all', title: 'Bad link', body: 'x', href: 'javascript:alert(1)' }),
  });
  check('broadcast rejects unsafe link', r.status === 400);

  // --- Products bulk archive / unarchive -------------------------------------
  r = await admin.call('/api/admin/products?limit=5');
  const target = r.body.data.rows.find((p) => p.status === 'published');
  check('product available for bulk test', !!target);
  r = await admin.call('/api/admin/products/bulk', {
    method: 'POST', body: JSON.stringify({ ids: [target._id], action: 'archive' }),
  });
  check('bulk archive works', r.status === 200 && r.body.data.affected === 1, JSON.stringify(r.body));
  r = await admin.call(`/api/admin/products?status=archived&q=${encodeURIComponent(target.sku)}`);
  check('archived filter finds product', r.body.data.rows.some((p) => p._id === target._id && p.status === 'archived'));
  r = await admin.call('/api/admin/products/bulk', {
    method: 'POST', body: JSON.stringify({ ids: [target._id], action: 'unarchive' }),
  });
  check('bulk unarchive works (to draft)', r.status === 200 && /unarchived/.test(r.body.data.message));
  r = await admin.call(`/api/admin/products?q=${encodeURIComponent(target.sku)}`);
  check('unarchived product is draft, not silently live',
    r.body.data.rows.find((p) => p._id === target._id)?.status === 'draft');
  r = await admin.call('/api/admin/products/bulk', {
    method: 'POST', body: JSON.stringify({ ids: [target._id], action: 'publish' }),
  });
  check('product re-published (cleanup)', r.status === 200);

  // --- Dashboard stats + customizer configs -----------------------------------
  r = await admin.call('/api/admin/dashboard?range=30');
  const s = r.body?.data?.stats || {};
  check('dashboard customer lifecycle stats', s.registeredCustomers >= 2
    && s.verifiedCustomers >= 2 && s.activeCustomers >= 2
    && typeof s.suspendedCustomers === 'number' && typeof s.pendingVerificationCustomers === 'number',
  JSON.stringify(s).slice(0, 250));
  check('dashboard order/revenue stats', s.completedOrders >= 1 && s.ordersAllTime >= 1
    && s.revenueAllTime > 0 && typeof s.published === 'number' && typeof s.outOfStock === 'number');
  check('dashboard recent activity + registrations + orders',
    Array.isArray(r.body.data.recentActivity) && r.body.data.recentActivity.length > 0
    && Array.isArray(r.body.data.recentRegistrations) && Array.isArray(r.body.data.recentOrders));
  r = await admin.call('/api/admin/customizer/configs?limit=5');
  check('customizer saved-configurations endpoint', r.status === 200
    && typeof r.body.data.stats.total === 'number', JSON.stringify(r.body).slice(0, 200));
  r = await buyer.u.call('/api/admin/customizer/configs');
  check('customer 403 on customizer configs', r.status === 403);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
