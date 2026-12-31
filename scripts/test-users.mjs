// Users management + Customer Activity + roles verification (Workstream A).
// Requires a server on an ephemeral/test DB with the test mailer capture
// and a seeded super admin, e.g.:
//   ADMIN_EMAIL=usr-super@example.com ADMIN_PASSWORD=<test-pw> \
//   EMAIL_TEST_CAPTURE_FILE=/tmp/aureve-users-mail.jsonl MONGODB_URI=<test-uri> \
//   npx next start -p 3227
//   BASE=http://localhost:3227 CAPTURE=/tmp/aureve-users-mail.jsonl \
//   ADMIN_EMAIL=usr-super@example.com ADMIN_PASSWORD=<test-pw> \
//   node scripts/test-users.mjs
// Use a dedicated test admin email: a local .env.local ADMIN_PASSWORD for
// the real admin email would otherwise seed that account with a different
// password than the one passed here.
// Never run against production: it creates/suspends/deletes test accounts.
import fs from 'fs';

const BASE = process.env.BASE || 'http://localhost:3227';
const CAPTURE = process.env.CAPTURE || '/tmp/aureve-users-mail.jsonl';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'muhammadibsam63@gmail.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) { console.error('ADMIN_PASSWORD env is required'); process.exit(2); }
const PW = 'UsersTest123';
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
const mailsTo = (email, template) => {
  if (!fs.existsSync(CAPTURE)) return [];
  return fs.readFileSync(CAPTURE, 'utf8').trim().split('\n').filter(Boolean)
    .map((l) => { try { return JSON.parse(l); } catch { return null; } })
    .filter((m) => m && m.to === email && m.template === template);
};
const codeFor = (email) => {
  const last = mailsTo(email, 'verify').at(-1);
  return last ? (String(last.text).match(/code is: (\d{6})/) || [])[1] : null;
};
const emailOf = (label) => `usr-${label}-${stamp}@example.com`;
const nameOf = (label) => `Usr${stamp} ${label}`;

async function makeCustomer(label, { verify = true } = {}) {
  const email = emailOf(label);
  const u = jar();
  const guest = { 'x-guest-id': `usr-guest-${label}-${stamp}` };
  let r = await u.call('/api/auth/signup', {
    method: 'POST', headers: guest,
    body: JSON.stringify({ name: nameOf(label), email, phone: '03001234567', password: PW }),
  });
  check(`${label}: signup pending`, r.status === 200 && r.body?.pendingVerification === true, JSON.stringify(r.body));
  if (!verify) return { u, email, guest };
  // Capture-file append is synchronous server-side, but poll briefly so a
  // slow first write cannot cascade into false failures.
  let code = codeFor(email);
  for (let i = 0; !code && i < 25; i++) {
    await new Promise((res) => setTimeout(res, 200));
    code = codeFor(email);
  }
  r = await u.call('/api/auth/verify', { method: 'POST', headers: guest, body: JSON.stringify({ email, code }) });
  check(`${label}: verify activates`, r.status === 200 && r.body?.user?.emailVerified === true, JSON.stringify(r.body));
  return { u, email, guest, id: r.body?.user?.id };
}
async function login(email, password = PW) {
  const u = jar();
  const r = await u.call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  return { u, r };
}
async function makeStaff(admin, label, role) {
  const email = emailOf(label);
  const r = await admin.call('/api/admin/staff', {
    method: 'POST',
    body: JSON.stringify({ name: nameOf(label), email, role, password: PW }),
  });
  check(`staff ${label} (${role}) created by super admin`, r.status === 201, JSON.stringify(r.body));
  const { u } = await login(email);
  return { u, email, id: r.body?.data?.user?._id };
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
const activityHas = async (admin, q, event) => {
  const r = await admin.call(`/api/admin/customer-activity?q=${encodeURIComponent(q)}&event=${event}&limit=50`);
  return r.status === 200 && (r.body?.data?.rows || []).some((a) => a.event === event);
};

async function main() {
  const admin = jar();
  let r = await admin.call('/api/auth/login', {
    method: 'POST', body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  check('super admin login', r.status === 200 && r.body?.user?.role === 'super_admin', JSON.stringify(r.body));
  const adminId = r.body?.user?.id;

  r = await admin.call('/api/admin/users?limit=1');
  const base = r.body?.data?.stats;
  check('users list + stats reachable', r.status === 200 && !!base, JSON.stringify(r.body).slice(0, 200));

  // --- Seed customers -------------------------------------------------
  const alpha = await makeCustomer('alpha');
  const bravo = await makeCustomer('bravo');
  const charlie = await makeCustomer('charlie', { verify: false });
  const delta = await makeCustomer('delta');
  const echo = await makeCustomer('echo');
  const foxtrot = await makeCustomer('foxtrot');
  const golf = await makeCustomer('golf');
  const hotel = await makeCustomer('hotel');
  const all = [alpha, bravo, charlie, delta, echo, foxtrot, golf, hotel];
  // Resolve ids via admin search (pending charlie has no session id).
  r = await admin.call(`/api/admin/users?q=${encodeURIComponent(`usr-`)}&limit=100`);
  const byEmail = new Map((r.body?.data?.rows || []).map((u) => [u.email, u]));
  for (const c of all) c.id = byEmail.get(c.email)?._id || c.id;
  check('all seeded customers findable via search', all.every((c) => c.id));

  const prods = (await jar().call('/api/products')).body?.products || [];
  const product = prods.find((p) => p.stock > 2);
  const alphaOrder = await placeOrder(alpha, product);
  const echoOrder = await placeOrder(echo, product);
  check('alpha + echo COD orders placed', !!alphaOrder?.orderNumber && !!echoOrder?.orderNumber);

  // Explicit logins (lastLoginAt + login_success) and failures.
  check('alpha explicit login', (await login(alpha.email)).r.status === 200);
  const deltaLogin = await login(delta.email);
  check('delta explicit login', deltaLogin.r.status === 200);
  check('wrong password rejected', (await login(bravo.email, 'WrongPass123')).r.status === 401);
  const ghostEmail = emailOf('ghost');
  check('unknown email rejected generically', (await login(ghostEmail)).r.status === 401);

  // --- Activity events --------------------------------------------------
  check('registration_pending recorded', await activityHas(admin, alpha.email, 'registration_pending'));
  check('email_verified recorded', await activityHas(admin, alpha.email, 'email_verified'));
  check('login_success recorded', await activityHas(admin, alpha.email, 'login_success'));
  check('login_failure recorded (known user)', await activityHas(admin, bravo.email, 'login_failure'));
  check('login_failure recorded (unknown email, no password stored)',
    await activityHas(admin, ghostEmail, 'login_failure'));
  r = await admin.call(`/api/admin/customer-activity?q=${encodeURIComponent(ghostEmail)}&event=login_failure`);
  check('failed-login row carries no user/password',
    (r.body?.data?.rows || []).every((a) => !a.userId && !JSON.stringify(a).includes(PW)));

  // Password reset requested/completed events (bravo).
  r = await jar().call('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email: bravo.email }) });
  check('forgot accepted generically', r.status === 200);
  check('password_reset_requested recorded', await activityHas(admin, bravo.email, 'password_reset_requested'));
  const resetMail = mailsTo(bravo.email, 'reset').at(-1);
  const token = resetMail ? (String(resetMail.text + resetMail.html).match(/token=([a-f0-9]{32,})/) || [])[1] : null;
  r = await jar().call('/api/auth/reset', { method: 'POST', body: JSON.stringify({ token, password: 'UsersReset456' }) });
  check('reset completed', r.status === 200, JSON.stringify(r.body));
  check('password_reset_completed recorded', await activityHas(admin, bravo.email, 'password_reset_completed'));
  check('login with reset password', (await login(bravo.email, 'UsersReset456')).r.status === 200);

  // --- Stats accuracy (deltas vs baseline) ------------------------------
  r = await admin.call('/api/admin/users?limit=1');
  const s = r.body?.data?.stats || {};
  check('stats total +8', s.total === base.total + 8, `${base.total} -> ${s.total}`);
  check('stats verified +7 / unverified +1',
    s.verified === base.verified + 7 && s.unverified === base.unverified + 1,
    JSON.stringify({ base, s }));
  check('stats pending +1', s.pending === base.pending + 1);
  check('stats registered today (Karachi) +8', s.registeredToday === base.registeredToday + 8);
  check('stats new 7d +8', s.newRegistrations7d === base.newRegistrations7d + 8);
  check('stats recently active grew', s.recentlyActive7d >= base.recentlyActive7d + 2);

  // --- Search / filter / sort / pagination ------------------------------
  r = await admin.call(`/api/admin/users?q=${encodeURIComponent(nameOf('alpha'))}`);
  check('search by name', r.body?.data?.total === 1 && r.body.data.rows[0].email === alpha.email);
  r = await admin.call(`/api/admin/users?q=03001234567&limit=100`);
  check('search by phone finds seeded users', (r.body?.data?.total || 0) >= 8);
  r = await admin.call(`/api/admin/users?status=pending&q=${encodeURIComponent(`usr-`)}&limit=100`);
  check('filter status=pending', (r.body?.data?.rows || []).some((u) => u.email === charlie.email)
    && r.body.data.rows.every((u) => u.status === 'pending'));
  r = await admin.call(`/api/admin/users?verified=false&q=${encodeURIComponent(`usr-`)}&limit=100`);
  check('filter verified=false', r.body?.data?.rows?.every((u) => !u.emailVerified)
    && r.body.data.rows.some((u) => u.email === charlie.email));
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  r = await admin.call(`/api/admin/users?from=${tomorrow}&q=${encodeURIComponent('usr-')}`);
  check('filter registration date range excludes past', r.body?.data?.total === 0);
  r = await admin.call(`/api/admin/users?sort=spending&q=${encodeURIComponent('usr-')}&limit=100`);
  const spendRows = r.body?.data?.rows || [];
  check('sort by spending (order buyers first, aggregated)',
    spendRows.length >= 8 && spendRows[0].totalSpent > 0
    && spendRows.every((u, i) => i === 0 || spendRows[i - 1].totalSpent >= u.totalSpent)
    && spendRows.find((u) => u.email === alpha.email)?.orderCount === 1);
  r = await admin.call(`/api/admin/users?sort=orders&q=${encodeURIComponent('usr-')}&limit=100`);
  check('sort by orders', (r.body?.data?.rows || [])[0]?.orderCount >= 1);
  const p1 = await admin.call(`/api/admin/users?q=${encodeURIComponent('usr-')}&limit=3&page=1`);
  const p2 = await admin.call(`/api/admin/users?q=${encodeURIComponent('usr-')}&limit=3&page=2`);
  const ids1 = new Set((p1.body?.data?.rows || []).map((u) => u._id));
  check('pagination pages are disjoint',
    p1.body?.data?.rows?.length === 3 && p2.body?.data?.rows?.length === 3
    && p2.body.data.rows.every((u) => !ids1.has(u._id)));
  check('list rows expose no credential hashes',
    !/passwordHash|verifyCodeHash|verifyTokenHash|resetTokenHash|pendingEmailCodeHash/
      .test(JSON.stringify(p1.body)));

  // --- Detail -------------------------------------------------------------
  r = await admin.call(`/api/admin/users/${alpha.id}`);
  const detail = r.body?.data || {};
  check('detail: orders + payment history + activity',
    detail.orders?.length === 1 && detail.orderPayments?.length === 1
    && detail.activity?.some((a) => a.event === 'login_success')
    && detail.stats?.totalSpent > 0, JSON.stringify(detail.stats));
  check('detail exposes no credential hashes',
    !/passwordHash|verifyCodeHash|resetTokenHash/.test(JSON.stringify(r.body)));

  // --- Staff + role restrictions -------------------------------------------
  const support = await makeStaff(admin, 'support1', 'support');
  const orderMgr = await makeStaff(admin, 'ordermgr1', 'order_manager');
  const productMgr = await makeStaff(admin, 'productmgr1', 'product_manager');
  const manager = await makeStaff(admin, 'manager1', 'manager');
  const admin2 = await makeStaff(admin, 'admin2', 'admin');

  r = await alpha.u.call('/api/admin/users');
  check('customer 403 on users list', r.status === 403, r.status);
  r = await alpha.u.call(`/api/admin/users/${bravo.id}`);
  check('customer 403 on user detail', r.status === 403);
  r = await alpha.u.call('/api/admin/customer-activity');
  check('customer 403 on customer activity', r.status === 403);
  r = await alpha.u.call('/api/admin/users/bulk', { method: 'POST', body: JSON.stringify({ action: 'suspend', ids: [bravo.id] }) });
  check('customer 403 on bulk', r.status === 403);
  r = await productMgr.u.call('/api/admin/users');
  check('product manager 403 on users', r.status === 403);
  r = await orderMgr.u.call('/api/admin/users?limit=1');
  check('order manager can view users', r.status === 200);
  r = await orderMgr.u.call('/api/admin/customer-activity');
  check('order manager 403 on customer activity', r.status === 403);
  r = await orderMgr.u.call(`/api/admin/users/${delta.id}/actions`,
    { method: 'POST', body: JSON.stringify({ action: 'suspend' }) });
  check('order manager cannot suspend', r.status === 403, JSON.stringify(r.body));
  r = await support.u.call(`/api/admin/users/${delta.id}/actions`,
    { method: 'POST', body: JSON.stringify({ action: 'suspend' }) });
  check('support cannot suspend', r.status === 403);
  r = await support.u.call(`/api/admin/users/${delta.id}/actions`,
    { method: 'POST', body: JSON.stringify({ action: 'delete', confirm: true }) });
  check('support cannot delete', r.status === 403);
  r = await support.u.call(`/api/admin/users/${charlie.id}/actions`,
    { method: 'POST', body: JSON.stringify({ action: 'mark_verified' }) });
  check('support cannot mark verified', r.status === 403);
  r = await manager.u.call(`/api/admin/users/${echo.id}/actions`,
    { method: 'POST', body: JSON.stringify({ action: 'delete', confirm: true }) });
  check('manager cannot delete (admin/super only)', r.status === 403);
  r = await admin2.u.call('/api/admin/staff', {
    method: 'POST',
    body: JSON.stringify({ name: 'Escalation', email: emailOf('escalate'), role: 'admin', password: PW }),
  });
  check('admin cannot create another admin (no privilege escalation)', r.status === 403, JSON.stringify(r.body));
  r = await admin2.u.call(`/api/admin/staff/${support.id}`, {
    method: 'PATCH', body: JSON.stringify({ role: 'admin' }),
  });
  check('admin cannot promote staff to admin', r.status === 403, JSON.stringify(r.body));

  // --- Edit / notes / mark verified -----------------------------------------
  r = await support.u.call(`/api/admin/users/${alpha.id}`, {
    method: 'PATCH', body: JSON.stringify({ phone: 'not-a-phone!' }),
  });
  check('edit validates phone', r.status === 400, JSON.stringify(r.body));
  r = await support.u.call(`/api/admin/users/${alpha.id}`, {
    method: 'PATCH', body: JSON.stringify({ name: `${nameOf('alpha')} Edited`, phone: '03219876543' }),
  });
  check('support can edit user', r.status === 200 && r.body?.data?.user?.phone === '03219876543');
  check('account_updated recorded', await activityHas(admin, alpha.email, 'account_updated'));
  r = await support.u.call(`/api/admin/users/${alpha.id}/actions`,
    { method: 'POST', body: JSON.stringify({ action: 'add_note', note: 'Prefers emerald dials, 40mm.' }) });
  check('support can add admin note', r.status === 200);
  r = await admin.call(`/api/admin/users/${alpha.id}`);
  check('admin note persisted with author',
    (r.body?.data?.user?.adminNotes || []).some((n) => n.body.includes('emerald') && n.authorEmail === support.email));
  r = await admin2.u.call(`/api/admin/users/${charlie.id}/actions`,
    { method: 'POST', body: JSON.stringify({ action: 'mark_verified' }) });
  check('admin marks pending user verified + activates',
    r.status === 200 && r.body?.data?.user?.emailVerified === true && r.body.data.user.status === 'active',
    JSON.stringify(r.body));
  check('email_marked_verified recorded', await activityHas(admin, charlie.email, 'email_marked_verified'));
  check('charlie can now log in', (await login(charlie.email)).r.status === 200);

  // --- Suspend / reactivate ---------------------------------------------------
  r = await manager.u.call(`/api/admin/users/${delta.id}/actions`,
    { method: 'POST', body: JSON.stringify({ action: 'suspend', reason: 'test suspension' }) });
  check('manager suspends user', r.status === 200 && r.body?.data?.user?.status === 'suspended');
  const tvAfterSuspend = r.body?.data?.user?.tokenVersion;
  check('suspend bumps tokenVersion', Number.isInteger(tvAfterSuspend) && tvAfterSuspend >= 1);
  r = await deltaLogin.u.call('/api/auth/me');
  check('suspended user existing session invalid', !r.body?.user, JSON.stringify(r.body));
  const blocked = await login(delta.email);
  check('suspended login blocked with message',
    blocked.r.status === 403 && blocked.r.body?.code === 'ACCOUNT_SUSPENDED', JSON.stringify(blocked.r.body));
  check('login_blocked_suspended + account_suspended recorded',
    await activityHas(admin, delta.email, 'login_blocked_suspended')
    && await activityHas(admin, delta.email, 'account_suspended'));
  r = await manager.u.call(`/api/admin/users/${delta.id}/actions`,
    { method: 'POST', body: JSON.stringify({ action: 'reactivate' }) });
  check('manager reactivates user', r.status === 200 && r.body?.data?.user?.status === 'active');
  check('reactivated user can log in', (await login(delta.email)).r.status === 200);
  check('account_reactivated recorded', await activityHas(admin, delta.email, 'account_reactivated'));

  // --- Bulk ---------------------------------------------------------------------
  r = await admin.call('/api/admin/users/bulk', {
    method: 'POST',
    body: JSON.stringify({ action: 'suspend', ids: [foxtrot.id, golf.id, support.id, adminId] }),
  });
  const bulk = r.body?.data || {};
  check('bulk suspend: 2 ok, staff+self skipped with reasons',
    bulk.succeeded === 2 && bulk.failed === 2
    && bulk.results.filter((x) => !x.ok).every((x) => x.message.length > 3),
    JSON.stringify(bulk));
  r = await admin.call('/api/admin/users/bulk', {
    method: 'POST', body: JSON.stringify({ action: 'reactivate', ids: [foxtrot.id, golf.id] }),
  });
  check('bulk reactivate', r.body?.data?.succeeded === 2);
  r = await support.u.call('/api/admin/users/bulk', {
    method: 'POST', body: JSON.stringify({ action: 'export', ids: [alpha.id] }),
  });
  check('support cannot export CSV (PII)', r.status === 403);
  r = await admin.call('/api/admin/users/bulk', {
    method: 'POST', body: JSON.stringify({ action: 'export', ids: [alpha.id, bravo.id] }),
  });
  check('bulk export returns rows', r.status === 200 && r.body?.data?.rows?.length === 2);

  // --- Delete (anonymize, orders preserved) --------------------------------------
  r = await admin.call(`/api/admin/users/${echo.id}/actions`,
    { method: 'POST', body: JSON.stringify({ action: 'delete' }) });
  check('delete without confirmation rejected', r.status === 400);
  r = await admin.call(`/api/admin/users/${echo.id}/actions`,
    { method: 'POST', body: JSON.stringify({ action: 'delete', confirm: true }) });
  check('delete anonymizes + reports preserved orders',
    r.status === 200 && r.body?.data?.user?.status === 'deleted'
    && r.body.data.user.email.includes('@deleted.aureve.invalid')
    && r.body.data.ordersPreserved === 1, JSON.stringify(r.body?.data));
  r = await admin.call(`/api/admin/users/${echo.id}`);
  check('deleted detail: order preserved, PII gone',
    r.body?.data?.orders?.length === 1
    && r.body.data.orders[0].orderNumber === echoOrder.orderNumber
    && !r.body.data.user.phone && r.body.data.user.name === 'Deleted customer');
  check('deleted user cannot log in with old email', (await login(echo.email)).r.status === 401);
  r = await admin.call(`/api/admin/users?q=${encodeURIComponent(echo.email)}`);
  check('deleted user excluded from default list', r.body?.data?.total === 0);
  r = await admin.call(`/api/admin/users?status=deleted&q=${encodeURIComponent('deleted+')}&limit=100`);
  check('deleted visible under status=deleted filter',
    (r.body?.data?.rows || []).some((u) => u._id === echo.id));
  check('account_deleted recorded', await activityHas(admin, 'deleted+', 'account_deleted'));

  // Bulk delete with protected rows mixed in.
  r = await admin.call('/api/admin/users/bulk', {
    method: 'POST',
    body: JSON.stringify({ action: 'delete', confirm: true, ids: [hotel.id, admin2.id, adminId] }),
  });
  check('bulk delete: customer deleted, staff+self skipped',
    r.body?.data?.succeeded === 1 && r.body?.data?.failed === 2, JSON.stringify(r.body?.data));

  // Legacy customers API still works + hardened.
  r = await admin.call('/api/admin/customers?limit=5');
  check('legacy customers list works, no hashes',
    r.status === 200 && !/passwordHash|pendingEmailCodeHash/.test(JSON.stringify(r.body)));
  r = await support.u.call(`/api/admin/customers/${bravo.id}`, {
    method: 'PATCH', body: JSON.stringify({ status: 'suspended' }),
  });
  check('legacy PATCH suspend now role-gated (support 403)', r.status === 403, JSON.stringify(r.body));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
