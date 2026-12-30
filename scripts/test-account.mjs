// Customer dashboard (§12) verification: real data per sidebar section,
// ownership enforcement (user B cannot read user A's order/config/ticket),
// honest COD payment states, session revocation, and every sidebar route.
// Requires server running with EMAIL_TEST_CAPTURE_FILE set (test mailer) on an
// ephemeral/test DB. Usage:
//   BASE=http://localhost:3217 CAPTURE=/tmp/aureve-acct-mail.jsonl node scripts/test-account.mjs
import fs from 'fs';

const BASE = process.env.BASE || 'http://localhost:3217';
const CAPTURE = process.env.CAPTURE || '/tmp/aureve-acct-mail.jsonl';
let pass = 0, fail = 0;
const results = [];
function check(name, ok, extra = '') {
  if (ok) { pass++; results.push(`PASS ${name}`); console.log(`PASS ${name}`); }
  else { fail++; results.push(`FAIL ${name} ${extra}`); console.log(`FAIL ${name} ${extra}`); }
}
function jar() {
  let cookie = '';
  return {
    get cookie() { return cookie; },
    async call(path, opts = {}) {
      const res = await fetch(BASE + path, {
        ...opts,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(opts.headers || {}) },
        redirect: 'manual',
      });
      const set = res.headers.get('set-cookie');
      if (set && set.includes('aureve_session=')) cookie = set.split(';')[0];
      let body = null;
      const text = await res.text().catch(() => '');
      try { body = JSON.parse(text); } catch {}
      return { status: res.status, body, text };
    },
  };
}
function codeFor(email) {
  if (!fs.existsSync(CAPTURE)) return null;
  const mails = fs.readFileSync(CAPTURE, 'utf8').trim().split('\n').filter(Boolean)
    .map((l) => JSON.parse(l)).filter((m) => m.to === email && m.template === 'verify');
  const last = mails.at(-1);
  return last ? (last.text.match(/code is: (\d{6})/) || [])[1] : null;
}
const stamp = Date.now();
const guestA = { 'x-guest-id': 'acct-guest-a-' + stamp };
const guestB = { 'x-guest-id': 'acct-guest-b-' + stamp };

async function makeUser(label, guest) {
  const email = `acct-${label}-${stamp}@example.com`;
  const u = jar();
  let r = await u.call('/api/auth/signup', {
    method: 'POST', headers: guest,
    body: JSON.stringify({ name: `Acct ${label.toUpperCase()} Tester`, email, phone: '03001234567', password: 'AcctPass123' }),
  });
  check(`${label}: signup pending (no session yet)`, r.status === 200 && r.body?.pendingVerification === true, JSON.stringify(r.body).slice(0, 200));
  const code = codeFor(email);
  check(`${label}: verification code captured`, !!code);
  r = await u.call('/api/auth/verify', { method: 'POST', headers: guest, body: JSON.stringify({ email, code }) });
  check(`${label}: verify activates + session`, r.status === 200 && r.body?.user?.emailVerified === true, JSON.stringify(r.body).slice(0, 200));
  return { u, email };
}

async function main() {
  const { u: a, email: emailA } = await makeUser('a', guestA);
  const { u: b, email: emailB } = await makeUser('b', guestB);

  // Catalogue fixtures
  const prods = (await jar().call('/api/products')).body.products;
  const inStock = prods.filter((p) => p.stock > 2);
  const p1 = inStock[0]; const p2 = inStock[1]; const p3 = inStock[2];
  check('fixtures: 3 in-stock products', !!(p1 && p2 && p3));

  // --- A builds real account data ---
  let r = await a.call('/api/wishlist', { method: 'POST', headers: guestA, body: JSON.stringify({ slug: p2.slug }) });
  check('A: wishlist add', r.status === 200 && r.body?.wishlisted === true, JSON.stringify(r.body));
  r = await a.call('/api/cart', { method: 'POST', headers: guestA, body: JSON.stringify({ action: 'add', slug: p1.slug, qty: 1 }) });
  check('A: cart add', r.status === 200 && r.body?.cart?.items?.length >= 1, JSON.stringify(r.body).slice(0, 160));
  r = await a.call('/api/cart', { headers: guestA });
  check('A: account cart reads real cart', r.status === 200 && r.body?.cart.items.some((i) => i.slug === p1.slug));
  r = await a.call('/api/checkout', {
    method: 'POST', headers: guestA,
    body: JSON.stringify({
      customer: { name: 'Acct A Tester', email: emailA, phone: '03001234567' },
      shippingAddress: { line1: '1 Test Street', city: 'Karachi', province: 'Sindh' },
      paymentMethod: 'cod',
    }),
  });
  const orderNumber = r.body?.order?.orderNumber;
  const orderId = r.body?.order?.id;
  const orderTotal = r.body?.order?.total;
  check('A: COD checkout creates order', r.status === 200 && !!orderNumber, JSON.stringify(r.body).slice(0, 200));

  // Watch Studio config via the real customizer endpoint
  const cust = (await jar().call('/api/customizer')).body;
  const selections = {};
  for (const o of cust.options || []) if (!selections[o.group]) selections[o.group] = o.value;
  r = await a.call('/api/customizer', { method: 'POST', headers: guestA, body: JSON.stringify({ selections, name: 'Emerald Test Config' }) });
  const configId = r.body?.config?._id;
  check('A: watch config saved', r.status === 200 && !!configId, JSON.stringify(r.body).slice(0, 200));
  r = await a.call('/api/account/watch-configs');
  check('A: watch studio lists config with labels+price',
    r.status === 200 && r.body?.configs?.some((c) => c._id === configId && c.parts?.length >= 3 && c.price > 0),
    JSON.stringify(r.body).slice(0, 240));

  // Support ticket
  r = await a.call('/api/account/support', {
    method: 'POST',
    body: JSON.stringify({ category: 'Order & Delivery', subject: 'Where is my watch?', orderNumber, message: 'Please confirm the delivery date for my order.' }),
  });
  const ticketId = r.body?.ticket?.id;
  check('A: support ticket created', r.status === 200 && !!ticketId && r.body?.ticket.messages.length === 1, JSON.stringify(r.body).slice(0, 200));
  r = await a.call('/api/account/support', {
    method: 'POST',
    body: JSON.stringify({ category: 'Payment', subject: 'Bad order ref', orderNumber: 'AUR-1999-XXXXXX', message: 'This references an order that is not mine at all.' }),
  });
  check('A: support rejects order number not owned', r.status === 400, JSON.stringify(r.body));

  // Recently viewed sync (guest slugs -> DB)
  r = await a.call('/api/account/recently-viewed', { method: 'POST', body: JSON.stringify({ slugs: [p3.slug, p2.slug, 'not-a-real-slug'] }) });
  check('A: recently-viewed sync stores real slugs only',
    r.status === 200 && r.body?.synced === 2 && r.body?.products[0].slug === p3.slug, JSON.stringify(r.body).slice(0, 240));

  // Settings + profile persistence
  r = await a.call('/api/account/settings', {
    method: 'PATCH',
    body: JSON.stringify({ notifications: { orderUpdates: true, shippingUpdates: false, paymentAlerts: true, accountAlerts: true, marketingEmails: true }, language: 'ur', currency: 'PKR' }),
  });
  check('A: settings saved', r.status === 200 && r.body?.settings.notifications.shippingUpdates === false && r.body?.settings.language === 'ur', JSON.stringify(r.body));
  r = await a.call('/api/account/settings');
  check('A: settings persisted + marketing consent mirrored', r.body?.settings?.marketingConsent === true && r.body?.settings?.notifications?.marketingEmails === true, JSON.stringify(r.body));
  r = await a.call('/api/account/profile', { method: 'PATCH', body: JSON.stringify({ avatarUrl: 'https://example.com/a.jpg' }) });
  check('A: avatar URL saved, phone untouched', r.status === 200 && r.body?.user.avatarUrl === 'https://example.com/a.jpg' && r.body?.user.phone === '03001234567', JSON.stringify(r.body));
  r = await a.call('/api/account/profile', { method: 'PATCH', body: JSON.stringify({ avatarUrl: 'javascript:alert(1)' }) });
  check('A: non-https avatar rejected', r.status === 400);

  // Review + address
  r = await a.call('/api/reviews', { method: 'POST', body: JSON.stringify({ slug: p1.slug, rating: 5, title: 'Superb', body: 'Wears beautifully every day.' }) });
  check('A: review created', r.status === 200, JSON.stringify(r.body));
  r = await a.call('/api/account/reviews');
  const reviewId = r.body?.reviews?.[0]?._id;
  check('A: own reviews listed', r.status === 200 && !!reviewId);
  r = await a.call('/api/account/addresses', {
    method: 'POST',
    body: JSON.stringify({ label: 'Home', fullName: 'Acct A Tester', phone: '03001234567', line1: '1 Test Street', city: 'Karachi', province: 'Sindh', isDefault: true }),
  });
  check('A: address created', [200,201].includes(r.status) && !!r.body?.address?._id, JSON.stringify(r.body).slice(0, 160));

  // Payment honesty
  r = await a.call('/api/account/payments');
  const entry = r.body?.entries?.find((e) => e.orderNumber === orderNumber);
  check('A: COD shown as Pay on delivery, never paid',
    !!entry && entry.label === 'Pay on delivery' && entry.status === 'cod_pending' && r.body?.summary.due >= orderTotal && r.body?.summary.paid === 0,
    JSON.stringify(r.body).slice(0, 300));

  // Orders/track APIs (own)
  r = await a.call('/api/account/orders');
  check('A: orders API lists own order with payment state', r.body?.orders?.some((o) => o.orderNumber === orderNumber && o.payment?.label === 'Pay on delivery'));
  r = await a.call(`/api/account/orders/${orderId}`);
  check('A: order detail API own order', r.status === 200 && r.body?.order.orderNumber === orderNumber && !('internalNotes' in r.body?.order));
  r = await a.call(`/api/account/track?orderNumber=${orderNumber}`);
  check('A: track lookup own order', r.status === 200 && r.body?.order.orderNumber === orderNumber);
  r = await a.call('/api/account/track');
  check('A: track lists active orders', r.status === 200 && r.body?.orders.some((o) => o.orderNumber === orderNumber));

  // --- Ownership: B must not see/touch A's anything ---
  const notFound = (name, res) => check(name, res.status === 404, `got ${res.status} ${JSON.stringify(res.body).slice(0, 120)}`);
  notFound('B: A order detail 404', await b.call(`/api/account/orders/${orderId}`));
  notFound('B: A order by number 404', await b.call(`/api/account/orders/${orderNumber}`));
  notFound('B: track A order 404', await b.call(`/api/account/track?orderNumber=${orderNumber}`));
  notFound('B: A watch config GET 404', await b.call(`/api/account/watch-configs/${configId}`));
  notFound('B: A watch config rename 404', await b.call(`/api/account/watch-configs/${configId}`, { method: 'PATCH', body: JSON.stringify({ name: 'Stolen' }) }));
  notFound('B: A watch config add-to-cart 404', await b.call(`/api/account/watch-configs/${configId}`, { method: 'POST', body: JSON.stringify({ action: 'addToCart' }) }));
  notFound('B: A watch config DELETE 404', await b.call(`/api/account/watch-configs/${configId}`, { method: 'DELETE' }));
  notFound('B: A support ticket GET 404', await b.call(`/api/account/support/${ticketId}`));
  notFound('B: A support follow-up 404', await b.call(`/api/account/support/${ticketId}`, { method: 'POST', body: JSON.stringify({ message: 'Injected reply attempt here.' }) }));
  notFound('B: delete A review 404', await b.call('/api/account/reviews', { method: 'DELETE', body: JSON.stringify({ id: reviewId }) }));
  r = await b.call('/api/account/orders');
  check('B: orders list excludes A', r.status === 200 && !r.body?.orders.some((o) => o.orderNumber === orderNumber));
  r = await b.call('/api/account/payments');
  check('B: payments exclude A', r.status === 200 && !r.body?.entries.some((e) => e.orderNumber === orderNumber));
  r = await b.call('/api/account/watch-configs');
  check('B: watch studio excludes A config', r.status === 200 && !r.body?.configs.some((c) => c._id === configId));
  r = await b.call('/api/account/support');
  check('B: support list excludes A ticket', r.status === 200 && !r.body?.tickets.some((t) => t.id === ticketId));
  r = await b.call('/api/account/recently-viewed');
  check('B: recently viewed excludes A history', r.status === 200 && !r.body?.products.some((p) => p.slug === p3.slug));
  r = await b.call('/api/account/export');
  check('B: data export excludes A order', r.status === 200 && !r.text.includes(orderNumber));
  r = await a.call('/api/account/export');
  check('A: data export contains own order+ticket', r.status === 200 && r.text.includes(orderNumber) && r.text.includes('Where is my watch?'));

  // Unauthenticated
  const anon = jar();
  for (const path of ['/api/account/orders', '/api/account/payments', '/api/account/watch-configs', '/api/account/support', '/api/account/settings', '/api/account/recently-viewed', '/api/account/sessions']) {
    r = await anon.call(path);
    check(`anon: ${path} 401`, r.status === 401, `got ${r.status}`);
  }

  // Watch studio add-to-cart (own) then cart reflects custom piece
  r = await a.call(`/api/account/watch-configs/${configId}`, { method: 'POST', body: JSON.stringify({ action: 'addToCart' }) });
  check('A: studio add-to-bag', r.status === 200 && r.body?.ok === true, JSON.stringify(r.body));
  r = await a.call('/api/cart', { headers: guestA });
  check('A: bag contains custom configuration', r.body?.cart.items.some((i) => i.customConfig));

  // Support follow-up (own)
  r = await a.call(`/api/account/support/${ticketId}`, { method: 'POST', body: JSON.stringify({ message: 'Adding a note: please deliver after 5pm.' }) });
  check('A: support follow-up appended', r.status === 200 && r.body?.ticket.messages.length === 2, JSON.stringify(r.body).slice(0, 200));

  // Sessions: second device for A, revoke others from device 1
  const a2 = jar();
  r = await a2.call('/api/auth/login', { method: 'POST', headers: guestA, body: JSON.stringify({ email: emailA, password: 'AcctPass123' }) });
  check('A device2: login', r.status === 200, JSON.stringify(r.body).slice(0, 160));
  r = await a.call('/api/account/sessions');
  check('A: current session info real', r.status === 200 && !!r.body?.current?.device && !!r.body?.current?.issuedAt, JSON.stringify(r.body));
  r = await a.call('/api/account/sessions', { method: 'POST', body: JSON.stringify({ action: 'revokeOthers' }) });
  check('A: revoke other devices', r.status === 200 && r.body?.ok === true, JSON.stringify(r.body));
  r = await a2.call('/api/auth/me');
  check('A device2: session really invalidated', !r.body?.user, JSON.stringify(r.body).slice(0, 160));
  r = await a.call('/api/auth/me');
  check('A device1: still signed in after revokeOthers', !!r.body?.user && r.body?.user.email === emailA);

  // --- Every sidebar route renders for A (real data) and B (empty states) ---
  const routes = [
    ['/account', 'Overview'], ['/account/orders', 'My Orders'], ['/account/track-order', 'Order Tracking'],
    ['/account/wishlist', 'My Wishlist'], ['/account/cart', 'Shopping Bag'], ['/account/reviews', 'My Reviews'],
    ['/account/addresses', 'My Addresses'], ['/account/profile', 'My Profile'],
    ['/account/payment-history', 'Payment History'], ['/account/recently-viewed', 'Recently Viewed'],
    ['/account/watch-studio', 'My Watch Studio'], ['/account/security', 'Security Settings'],
    ['/account/notifications', 'Notifications'], ['/account/support', 'Support Center'],
    ['/account/settings', 'Settings'],
  ];
  for (const [path, label] of routes) {
    r = await a.call(path);
    check(`A page ${path} 200 + sidebar`, r.status === 200 && r.text.includes(label) && r.text.includes('My Watch Studio'),
      `status ${r.status}`);
  }
  r = await a.call('/account');
  check('A overview: greeting+stats+activity+collections',
    /Good (morning|afternoon|evening)/.test(r.text) && r.text.includes('Account activity') && r.text.includes('Recommended collections') && r.text.includes(orderNumber));
  r = await a.call('/account/orders');
  check('A orders page: image/name/payment+delivery/view/track',
    r.text.includes(orderNumber) && r.text.includes('Pay on delivery') && r.text.includes('Track') && r.text.includes(p1.name));
  r = await a.call('/account/payment-history');
  check('A payments page: honest COD', r.text.includes('Pay on delivery') && r.text.includes('Due on delivery'));
  r = await a.call('/account/watch-studio');
  check('A studio page: config visible', r.text.includes('Emerald Test Config'));
  r = await a.call('/account/support');
  check('A support page: ticket visible', r.text.includes('Where is my watch?'));
  r = await a.call(`/account/orders/${orderId}`);
  check('A order detail page 200 + invoice', r.status === 200 && r.text.includes('INVOICE'));
  r = await b.call(`/account/orders/${orderId}`);
  // Root app/loading.js streams a 200 shell before notFound() resolves, so
  // assert on content: no order data, not-found UI. (API above is a true 404.)
  check('B order detail page: not-found, no order data leaked',
    (r.status === 404 || !r.text.includes(orderNumber)) && !r.text.includes('INVOICE'),
    `got ${r.status}`);
  for (const [path] of routes) {
    r = await b.call(path);
    check(`B page ${path} 200 (empty states ok)`, r.status === 200, `status ${r.status}`);
  }
  r = await b.call('/account/watch-studio');
  check('B studio empty state -> Build Your Watch', r.text.includes('Build Your Watch') && !r.text.includes('Emerald Test Config'));
  r = await anon.call('/account');
  // Same streaming shell: redirect arrives as NEXT_REDIRECT in the stream.
  check('anon: /account redirects to login',
    [302, 303, 307, 308].includes(r.status) || r.text.includes('/login?next=/account'),
    `got ${r.status}`);

  // Recently viewed clear (own)
  r = await a.call('/api/account/recently-viewed', { method: 'DELETE' });
  check('A: clear viewing history', r.status === 200 && r.body?.cleared >= 2, JSON.stringify(r.body));
  r = await a.call('/api/account/recently-viewed');
  check('A: history empty after clear', r.body?.products.length === 0);

  console.log(results.join('\n'));
  console.log(`\n${pass} passed, ${fail} failed`);
  // Expose fixtures for the screenshot step
  console.log(`FIXTURE emailA=${emailA} orderNumber=${orderNumber} cookieA=${a.cookie}`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
