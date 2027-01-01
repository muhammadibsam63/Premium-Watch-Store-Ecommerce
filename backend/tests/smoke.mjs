// Smoke test: boots the Express app on an ephemeral in-memory MongoDB
// (seeded with the real catalogue), captures verification mail to a file,
// and exercises health → products → signup/verify/login → cart → checkout
// → admin guard + admin login. Run: npm test
import fs from 'fs';
import os from 'os';
import path from 'path';

const capture = path.join(os.tmpdir(), `aureve-express-mail-${Date.now()}.jsonl`);
process.env.NODE_ENV = 'test';
process.env.EMAIL_TEST_CAPTURE_FILE = capture;
process.env.SESSION_SECRET = 'test-secret-for-smoke-only-0123456789';
process.env.ADMIN_EMAIL = 'admin@aureve.test';
process.env.ADMIN_PASSWORD = 'TestAdminPass123';
delete process.env.MONGODB_URI;

const { default: app } = await import('../src/app.js');
const { connectDB } = await import('../src/config/db.js');
await connectDB();

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
let passed = 0; let failed = 0;
const check = (name, cond, extra = '') => {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name} ${extra}`); }
};
async function call(method, url, { body, cookie, guest } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
      ...(guest ? { 'x-guest-id': guest } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: res.status, json, setCookie: res.headers.get('set-cookie') || '' };
}
const cookieOf = (r) => r.setCookie.split(';')[0];

try {
  console.log('AUREVÉ Express backend smoke test');
  let r = await call('GET', '/api/health');
  check('health ok', r.status === 200 && r.json.ok === true, JSON.stringify(r.json));
  check('health products = 81', r.json.products === 81, `got ${r.json.products}`);

  r = await call('GET', '/api/products?limit=5');
  check('products list', r.status === 200 && r.json.products.length === 5 && r.json.total === 81);
  const slug = r.json.products[0].slug;
  r = await call('GET', `/api/products/${slug}`);
  check('product detail + related', r.status === 200 && r.json.product.slug === slug);
  r = await call('GET', '/api/products?collection=emerald-royal&limit=100');
  check('collection filter', r.status === 200 && r.json.products.every((p) => p.collectionSlug === 'emerald-royal'));
  r = await call('GET', '/api/search?q=chronograph');
  check('search', r.status === 200 && r.json.products.length > 0);
  r = await call('GET', '/api/categories');
  check('categories', r.status === 200 && r.json.categories.length >= 12);
  r = await call('GET', '/api/collections');
  check('collections = 7', r.status === 200 && r.json.collections.length === 7, `got ${r.json.collections?.length}`);

  // Fake email rejected before any account exists.
  r = await call('POST', '/api/auth/signup', {
    body: { name: 'Test', email: 'x@mailinator.com', password: 'Password123' },
  });
  check('disposable email rejected', r.status === 400 && /real email/.test(r.json.error), JSON.stringify(r.json));

  // Signup → pending → code from captured mail → verify → session.
  const email = 'smoke.customer@gmail.com';
  r = await call('POST', '/api/auth/signup', {
    body: { name: 'Smoke Customer', email, phone: '03000000000', password: 'Password123' },
  });
  check('signup pending', r.status === 200 && r.json.pendingVerification === true, JSON.stringify(r.json));
  check('signup sets no session', !r.setCookie.includes('aureve_session=ey'));

  r = await call('POST', '/api/auth/login', { body: { email, password: 'Password123' } });
  check('pending login blocked 403', r.status === 403 && r.json.code === 'EMAIL_NOT_VERIFIED');

  const mails = fs.readFileSync(capture, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const verifyMail = mails.find((m) => m.to === email && m.template === 'verify');
  const code = ((verifyMail?.html || '') + ' ' + (verifyMail?.text || '')).match(/(\d)[\s\u200a]*(\d)[\s\u200a]*(\d)[\s\u200a]*(\d)[\s\u200a]*(\d)[\s\u200a]*(\d)/)?.slice(1).join('');
  check('verification code emailed', !!code);

  r = await call('POST', '/api/auth/verify', { body: { email, code: '000000' } });
  check('wrong code rejected', r.status === 400 && r.json.code === 'INVALID_CODE');
  r = await call('POST', '/api/auth/verify', { body: { email, code } });
  check('verify activates + session', r.status === 200 && r.json.sessionCreated === true && r.json.user.emailVerified === true, JSON.stringify(r.json));
  const custCookie = cookieOf(r);

  r = await call('GET', '/api/auth/me', { cookie: custCookie });
  check('me with cookie', r.status === 200 && r.json.user.email === email);
  r = await call('GET', '/api/auth/me');
  check('me without cookie 401', r.status === 401);

  r = await call('POST', '/api/auth/login', { body: { email, password: 'WrongPass123' } });
  check('wrong password 401 generic', r.status === 401 && r.json.code === 'INVALID_CREDENTIALS');
  r = await call('POST', '/api/auth/login', { body: { email, password: 'Password123' } });
  check('login ok', r.status === 200 && r.json.user.email === email);

  // Cart → checkout (COD) → track.
  r = await call('POST', '/api/cart', { cookie: custCookie, body: { action: 'add', slug, qty: 1 } });
  check('cart add priced from DB', r.status === 200 && r.json.cart.total > 0, JSON.stringify(r.json).slice(0, 200));
  r = await call('POST', '/api/checkout', {
    cookie: custCookie,
    body: {
      customer: { name: 'Smoke Customer', email, phone: '03000000000' },
      shippingAddress: { line1: '1 Test Street', city: 'Karachi' },
      paymentMethod: 'cod',
    },
  });
  check('checkout COD order created', r.status === 200 && /^AUR-/.test(r.json.order?.orderNumber || ''), JSON.stringify(r.json));
  const orderNumber = r.json.order?.orderNumber;
  r = await call('GET', `/api/orders/track?orderNumber=${orderNumber}&email=${encodeURIComponent(email)}`);
  check('order track', r.status === 200 && r.json.order.orderNumber === orderNumber && !('internalNotes' in r.json.order));

  // Wishlist + review + newsletter + contact.
  r = await call('POST', '/api/wishlist', { cookie: custCookie, body: { slug } });
  check('wishlist toggle on', r.status === 200 && r.json.wishlisted === true);
  r = await call('POST', '/api/reviews', { cookie: custCookie, body: { slug, rating: 5, body: 'Beautiful piece.' } });
  check('review pending moderation', r.status === 200 && r.json.ok === true);
  r = await call('POST', '/api/newsletter', { body: { email: 'smoke.news@gmail.com' } });
  check('newsletter subscribe', r.status === 200 && r.json.ok === true);
  r = await call('POST', '/api/contact', { body: { name: 'Smoke', email, message: 'Hello atelier' } });
  check('contact message', r.status === 200 && r.json.ok === true);

  // Admin guard + admin flow.
  r = await call('GET', '/api/admin/users');
  check('admin unauthenticated 401', r.status === 401);
  r = await call('GET', '/api/admin/users', { cookie: custCookie });
  check('admin customer 403', r.status === 403);
  r = await call('POST', '/api/auth/login', { body: { email: 'admin@aureve.test', password: 'TestAdminPass123' } });
  check('admin login', r.status === 200 && r.json.user.role === 'super_admin', JSON.stringify(r.json));
  const adminCookie = cookieOf(r);
  r = await call('GET', '/api/admin/dashboard', { cookie: adminCookie });
  check('admin dashboard stats', r.status === 200 && r.json.stats.products === 81 && r.json.stats.totalOrders >= 1);
  r = await call('GET', '/api/admin/users?search=smoke.customer', { cookie: adminCookie });
  check('admin users list, no hashes', r.status === 200 && r.json.users.length === 1
    && !JSON.stringify(r.json).includes('passwordHash'));
  const custId = r.json.users[0]._id;
  r = await call('POST', `/api/admin/users/${custId}/actions`, { cookie: adminCookie, body: { action: 'suspend', reason: 'smoke' } });
  check('admin suspend user', r.status === 200 && r.json.user.status === 'suspended');
  r = await call('GET', '/api/auth/me', { cookie: custCookie });
  check('suspended session killed', r.status === 401);
  r = await call('POST', `/api/admin/users/${custId}/actions`, { cookie: adminCookie, body: { action: 'reactivate' } });
  check('admin reactivate user', r.status === 200 && r.json.user.status === 'active');
  r = await call('GET', '/api/admin/orders', { cookie: adminCookie });
  check('admin orders list', r.status === 200 && r.json.total >= 1);
  r = await call('GET', '/api/admin/refunds', { cookie: adminCookie });
  check('admin refunds list', r.status === 200 && Array.isArray(r.json.refunds));

  // Forgot/reset enumeration-safe.
  r = await call('POST', '/api/auth/forgot', { body: { email: 'nobody.here@gmail.com' } });
  check('forgot generic ok', r.status === 200 && r.json.ok === true);
} finally {
  server.close();
  fs.rmSync(capture, { force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
