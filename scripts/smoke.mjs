// AUREVÉ smoke tests against a running server. Usage: BASE=http://localhost:3100 ADMIN_PASSWORD=... node scripts/smoke.mjs
const BASE = process.env.BASE || 'http://localhost:3100';
let pass = 0, fail = 0;
const results = [];
function check(name, ok, extra = '') {
  if (ok) { pass++; results.push(`PASS ${name}`); }
  else { fail++; results.push(`FAIL ${name} ${extra}`); }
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
      if (set) cookie = set.split(';')[0];
      let body = null;
      try { body = await res.clone().json(); } catch {}
      return { status: res.status, body, text: body ? '' : await res.text().catch(() => '') };
    },
  };
}
const guest = { 'x-guest-id': 'smoke-guest-' + Date.now() };

async function main() {
  const anon = jar();
  for (const path of ['/', '/shop', '/collections', '/collections/emerald-royal', '/categories/chronograph', '/build-your-watch', '/journal', '/about', '/contact', '/faq', '/login', '/signup', '/cart', '/checkout', '/track-order', '/wishlist', '/search?q=emerald', '/manifest.webmanifest', '/sitemap.xml', '/robots.txt']) {
    const r = await anon.call(path);
    check(`GET ${path} 200`, r.status === 200, `got ${r.status}`);
  }
  const home = await anon.call('/');
  check('home has AUREVÉ branding', home.text.includes('AUREVÉ'));
  check('home has footer contact', home.text.includes('03228742404') && home.text.includes('muhammad_ibsam_09'));
  const health = await anon.call('/api/health');
  check('health ok + products seeded', health.body?.ok && health.body.products >= 16, JSON.stringify(health.body));
  const prods = await anon.call('/api/products');
  const first = prods.body.products[0];
  check('products API returns catalogue', prods.body.products.length >= 16);
  const pdp = await anon.call(`/product/${first.slug}`);
  check('product page 200 + name', pdp.status === 200 && pdp.text.includes(first.name));
  const search = await anon.call('/api/search?q=chronograph');
  check('search returns results', (search.body.products || []).length > 0);
  const nf = await anon.call('/definitely-not-a-page');
  check('404 page', nf.status === 404);

  // Auth flow
  const email = `smoke-${Date.now()}@example.com`;
  const user = jar();
  let r = await user.call('/api/auth/signup', { method: 'POST', headers: guest, body: JSON.stringify({ name: 'Smoke Tester', email, phone: '03001234567', password: 'SmokePass123', marketingConsent: true }) });
  check('signup creates account', r.status === 200 && r.body.user?.email === email, JSON.stringify(r.body));
  r = await user.call('/api/auth/me');
  check('session returns user', r.body.user?.email === email);
  r = await jar().call('/api/auth/signup', { method: 'POST', body: JSON.stringify({ name: 'Dup', email, password: 'SmokePass123' }) });
  check('duplicate signup conflicts 409', r.status === 409, `got ${r.status}`);
  r = await jar().call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password: 'wrong-password' }) });
  check('wrong password rejected 401', r.status === 401);

  // Cart + coupon + checkout COD
  r = await user.call('/api/cart', { method: 'POST', headers: guest, body: JSON.stringify({ action: 'add', slug: first.slug, qty: 1 }) });
  check('add to cart', r.status === 200 && r.body.cart.items.length >= 1, JSON.stringify(r.body).slice(0, 200));
  const stockBefore = first.stock;
  r = await user.call('/api/cart', { method: 'POST', headers: guest, body: JSON.stringify({ action: 'coupon', code: 'WELCOME10' }) });
  check('coupon applies or explains', r.status === 200 || r.status === 400, `got ${r.status}`);
  r = await user.call('/api/cart', { method: 'POST', headers: guest, body: JSON.stringify({ action: 'coupon', code: 'NOPE123' }) });
  check('invalid coupon rejected', r.status === 400);
  r = await user.call('/api/checkout', { method: 'POST', headers: guest, body: JSON.stringify({
    customer: { name: 'Smoke Tester', email, phone: '03001234567' },
    shippingAddress: { line1: '1 Test Street', city: 'Karachi', province: 'Sindh', postalCode: '74000' },
    shippingMethod: 'standard', paymentMethod: 'cod',
  }) });
  check('COD checkout creates order', r.status === 200 && !!r.body.order?.orderNumber, JSON.stringify(r.body));
  const orderNumber = r.body.order?.orderNumber;
  r = await anon.call(`/api/orders/track?orderNumber=${orderNumber}&email=${encodeURIComponent(email)}`);
  check('track order works', r.status === 200 && r.body.order.orderNumber === orderNumber);
  r = await anon.call(`/api/orders/track?orderNumber=${orderNumber}&email=other@example.com`);
  check('track with wrong email blocked', r.status === 404);
  const prods2 = await anon.call('/api/products');
  const firstAfter = prods2.body.products.find((p) => p.slug === first.slug);
  check('stock decremented after order', firstAfter.stock === stockBefore - 1, `${stockBefore} -> ${firstAfter.stock}`);
  r = await user.call('/api/checkout', { method: 'POST', headers: guest, body: JSON.stringify({
    customer: { name: 'Smoke Tester', email, phone: '03001234567' },
    shippingAddress: { line1: '1 Test Street', city: 'Karachi' }, paymentMethod: 'online',
  }) });
  check('online payment honest not-configured', r.status === 400 && /not configured/i.test(r.body.error || ''));

  // Wishlist + customizer + newsletter + contact
  r = await user.call('/api/wishlist', { method: 'POST', headers: guest, body: JSON.stringify({ slug: first.slug }) });
  check('wishlist toggle', r.status === 200 && r.body.wishlisted === true);
  r = await anon.call('/api/customizer');
  check('customizer options', (r.body.options || []).length >= 30 && r.body.basePrice > 0);
  r = await user.call('/api/cart', { method: 'POST', headers: guest, body: JSON.stringify({ action: 'add', customConfig: { model: 'sovereign-40', caseSize: '40', caseMaterial: 'gold', dial: 'sunburst', dialColor: 'emerald', strapMaterial: 'leather', strapColor: 'black', movement: 'automatic' }, name: 'Custom AUREVÉ — Sovereign 40' }) });
  check('custom watch add to cart (server priced)', r.status === 200 && r.body.cart.items.some((i) => i.customConfig && i.unitPrice > 240000), JSON.stringify(r.body).slice(0, 300));
  r = await anon.call('/api/newsletter', { method: 'POST', body: JSON.stringify({ email }) });
  check('newsletter subscribe', r.status === 200);
  r = await anon.call('/api/contact', { method: 'POST', body: JSON.stringify({ name: 'Smoke', email, message: 'Hello atelier' }) });
  check('contact message', r.status === 200);
  r = await user.call('/api/reviews', { method: 'POST', body: JSON.stringify({ slug: first.slug, rating: 5, title: 'Superb', body: 'Smoke review' }) });
  check('review submit (pending moderation)', r.status === 200);

  // Security: unauthorized admin
  r = await anon.call('/api/admin/products');
  check('unauth admin API blocked', [401, 403].includes(r.status), `got ${r.status}`);
  r = await user.call('/api/admin/products');
  check('customer admin API blocked', [401, 403].includes(r.status), `got ${r.status}`);
  r = await anon.call('/api/payments/webhook', { method: 'POST', body: JSON.stringify({ orderNumber, status: 'paid', amount: 1 }) });
  check('webhook refuses when not configured', r.status === 501, `got ${r.status}`);

  // Admin flow
  const adminPw = process.env.ADMIN_PASSWORD;
  if (adminPw) {
    const admin = jar();
    r = await admin.call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: process.env.ADMIN_EMAIL || 'muhammadibsam63@gmail.com', password: adminPw }) });
    check('admin login', r.status === 200 && r.body.user?.role === 'super_admin', JSON.stringify(r.body));
    r = await admin.call('/admin');
    check('admin dashboard 200', r.status === 200);
    r = await admin.call('/api/admin/products');
    check('admin products list', r.status === 200, `got ${r.status} ${JSON.stringify(r.body).slice(0, 160)}`);
    const slug = 'smoke-test-watch-' + Date.now();
    r = await admin.call('/api/admin/products', { method: 'POST', body: JSON.stringify({
      name: 'Smoke Test Watch', slug, sku: 'SMK-' + Date.now(), price: 199000, stock: 5, status: 'published',
      categorySlugs: ['minimalist'], collectionSlug: 'minimalist', movement: 'Quartz', caseMaterial: 'Stainless steel',
      caseSize: '40mm', dialColor: 'Ivory', strapMaterial: 'Leather', strapColor: 'Black', waterResistance: '30m',
      images: [{ url: first.images[0].url, alt: 'Smoke test watch' }], description: 'Created by smoke test',
    }) });
    check('admin creates product', [200, 201].includes(r.status), `got ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`);
    const shop = await anon.call('/shop');
    check('admin product appears on shop', shop.text.includes('Smoke Test Watch'));
    const createdId = r.body.data?._id || r.body.product?._id || r.body._id;
    if (createdId) {
      r = await admin.call(`/api/admin/products/${createdId}`, { method: 'DELETE' });
      check('admin deletes smoke product', [200, 204].includes(r.status), `got ${r.status}`);
    }
    r = await admin.call('/api/admin/orders');
    check('admin orders list incl smoke order', r.status === 200 && JSON.stringify(r.body).includes(orderNumber));
    r = await admin.call('/api/admin/analytics');
    check('admin analytics', r.status === 200, `got ${r.status}`);
  } else {
    results.push('SKIP admin tests (ADMIN_PASSWORD not set)');
  }

  // Logout
  r = await user.call('/api/auth/logout', { method: 'POST' });
  r = await user.call('/api/auth/me');
  check('logout clears session', !r.body.user);

  console.log(results.join('\n'));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
