// Email-verification smoke tests (pending-registration workflow, §10).
// Requires server running with EMAIL_TEST_CAPTURE_FILE set to the same path.
// Usage: BASE=http://localhost:3101 CAPTURE=/tmp/aureve-mail.jsonl node scripts/test-verify.mjs
// Deeper workflow coverage (mail failure, expiry, legacy, reset session
// invalidation) lives in scripts/test-pending-auth.mjs.
import fs from 'fs';

const BASE = process.env.BASE || 'http://localhost:3101';
const CAPTURE = process.env.CAPTURE || '/tmp/aureve-mail.jsonl';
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
      return { status: res.status, body, setCookie: set || '', text: body ? '' : await res.text().catch(() => '') };
    },
  };
}
function mailsTo(email, template) {
  if (!fs.existsSync(CAPTURE)) return [];
  return fs.readFileSync(CAPTURE, 'utf8').trim().split('\n').filter(Boolean)
    .map((l) => JSON.parse(l)).filter((m) => m.to === email && (!template || m.template === template));
}
const codeOf = (m) => (m.text.match(/code is: (\d{6})/) || [])[1];
const tokenOf = (m) => (m.text.match(/token=([a-f0-9]{64})/) || [])[1];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = Date.now();
const guest = { 'x-guest-id': 'verify-guest-' + stamp };
const alias = (tag) => `muhammadibsam63+verify${tag}${stamp}@gmail.com`;

async function signup(email) {
  const u = jar();
  const r = await u.call('/api/auth/signup', {
    method: 'POST', headers: guest,
    body: JSON.stringify({ name: 'Verify Tester', email, phone: '03001234567', password: 'VerifyPass123' }),
  });
  return { u, r };
}

async function main() {
  // --- User A: pending -> code verify -> activation -> checkout ---
  const emailA = alias('a');
  const { u: a, r: ra } = await signup(emailA);
  check('signup creates pending registration (no user/session)',
    ra.status === 200 && ra.body.pendingVerification === true && ra.body.verificationRequired === true
      && !('user' in ra.body) && !/aureve_session=[^;]/.test(ra.setCookie),
    JSON.stringify(ra.body));
  const mailA = mailsTo(emailA, 'verify').at(-1);
  check('verification email captured by test mailer', !!mailA && !!codeOf(mailA) && !!tokenOf(mailA));
  check('verification email branded + code NOT in subject', !mailA.subject.includes(codeOf(mailA)) && !/\b\d{6}\b/.test(mailA.subject) && mailA.html.includes('AUREVÉ') && mailA.html.includes('TIMELESS BY DESIGN'));
  const codeA = codeOf(mailA); const tokenA = tokenOf(mailA);

  // Pending cannot log in (no session => cannot check out as this account;
  // the EMAIL_NOT_VERIFIED checkout gate itself is lib-tested in
  // test-pending-auth.mjs and unchanged in app/api/checkout).
  let r = await a.call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: emailA, password: 'VerifyPass123' }) });
  check('pending login blocked 403 EMAIL_NOT_VERIFIED + verifyUrl',
    r.status === 403 && r.body.code === 'EMAIL_NOT_VERIFIED' && r.body.pendingVerification === true && !!r.body.verifyUrl,
    JSON.stringify(r.body));
  r = await a.call('/api/auth/me');
  check('pending has no session', r.body.user === null, JSON.stringify(r.body));

  // Guest cart still works and merges on activation.
  const prods = await jar().call('/api/products');
  const first = prods.body.products.find((p) => p.stock > 2) || prods.body.products[0];
  r = await a.call('/api/cart', { method: 'POST', headers: guest, body: JSON.stringify({ action: 'add', slug: first.slug, qty: 1 }) });
  check('guest cart works before activation', r.status === 200);

  // Resend cooldown: anon response is generic, but no second mail is sent.
  const mailsBefore = mailsTo(emailA, 'verify').length;
  r = await a.call('/api/auth/resend-verify', { method: 'POST', body: JSON.stringify({ email: emailA }) });
  check('anon resend generic ok, cooldown suppresses second mail',
    r.status === 200 && r.body.ok === true && mailsTo(emailA, 'verify').length === mailsBefore,
    JSON.stringify(r.body));

  // Wrong code then correct code (email + code, no session needed).
  const wrong = codeA === '000000' ? '111111' : '000000';
  r = await a.call('/api/auth/verify', { method: 'POST', body: JSON.stringify({ email: emailA, code: wrong }) });
  check('wrong code rejected with attempts left', r.status === 400 && r.body.attemptsLeft === 4, JSON.stringify(r.body));
  r = await a.call('/api/auth/verify', { method: 'POST', headers: guest, body: JSON.stringify({ email: emailA, code: codeA }) });
  check('correct code activates + issues session',
    r.status === 200 && r.body.sessionCreated === true && r.body.user?.status === 'active'
      && r.body.user?.emailVerified === true && !!r.body.user?.emailVerifiedAt,
    JSON.stringify(r.body));
  r = await a.call('/api/auth/me');
  check('session shows active verified + timestamp',
    r.body.user?.status === 'active' && r.body.user?.emailVerified === true && !!r.body.user?.emailVerifiedAt);
  r = await jar().call('/api/auth/verify', { method: 'POST', body: JSON.stringify({ token: tokenA }) });
  check('link token reuse after verification rejected', r.status === 400, JSON.stringify(r.body));
  check('welcome email sent after verification', mailsTo(emailA, 'welcome').length >= 1);

  // Verified checkout works (guest cart merged at activation).
  r = await a.call('/api/checkout', { method: 'POST', headers: guest, body: JSON.stringify({
    customer: { name: 'Verify Tester', email: emailA, phone: '03001234567' },
    shippingAddress: { line1: '1 Test Street', city: 'Karachi', province: 'Sindh' }, paymentMethod: 'cod',
  }) });
  check('verified checkout creates COD order', r.status === 200 && !!r.body.order?.orderNumber, JSON.stringify(r.body));

  // --- User B: link flow + reuse ---
  const emailB = alias('b');
  const { u: b } = await signup(emailB);
  const tokenB = tokenOf(mailsTo(emailB, 'verify').at(-1));
  r = await b.call('/api/auth/verify', { method: 'POST', body: JSON.stringify({ token: tokenB }) });
  check('verification link activates pending + session',
    r.status === 200 && r.body.user?.status === 'active' && r.body.user?.emailVerified === true && r.body.sessionCreated === true,
    JSON.stringify(r.body));
  r = await jar().call('/api/auth/verify', { method: 'POST', body: JSON.stringify({ token: tokenB }) });
  check('verification link reuse rejected', r.status === 400, JSON.stringify(r.body));
  r = await b.call('/api/auth/me');
  check('link-activated session shows verified', r.body.user?.emailVerified === true);

  // --- User C: attempt lockout (5 wrong, then correct still locked) ---
  const emailC = alias('c');
  const { u: c } = await signup(emailC);
  const codeC = codeOf(mailsTo(emailC, 'verify').at(-1));
  const wrongC = codeC === '000000' ? '111111' : '000000';
  let last;
  for (let i = 0; i < 5; i++) last = await c.call('/api/auth/verify', { method: 'POST', body: JSON.stringify({ email: emailC, code: wrongC }) });
  check('5th wrong attempt exhausts attempts', last.body.attemptsLeft === 0, JSON.stringify(last.body));
  r = await c.call('/api/auth/verify', { method: 'POST', body: JSON.stringify({ email: emailC, code: codeC }) });
  check('correct code after lockout rejected 429', r.status === 429 && r.body.code === 'CODE_LOCKED', JSON.stringify(r.body));

  // --- Enumeration safety ---
  r = await jar().call('/api/auth/resend-verify', { method: 'POST', body: JSON.stringify({ email: `nobody-${stamp}@gmail.com` }) });
  check('anon resend unknown email generic ok', r.status === 200 && r.body.ok === true && !r.body.emailConfigured, JSON.stringify(r.body));
  r = await jar().call('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email: `nobody-${stamp}@gmail.com` }) });
  check('forgot unknown email generic ok, no token exposed', r.status === 200 && r.body.ok === true && !JSON.stringify(r.body).match(/[a-f0-9]{64}/), JSON.stringify(r.body));
  r = await jar().call('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email: emailC }) });
  check('forgot pending account generic ok, no reset mail (no bypass)',
    r.status === 200 && r.body.ok === true && mailsTo(emailC, 'reset').length === 0, JSON.stringify(r.body));

  // --- Password reset email path (user A) + session invalidation ---
  r = await jar().call('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email: emailA }) });
  check('forgot known email generic ok', r.status === 200 && r.body.ok === true);
  const resetMail = mailsTo(emailA, 'reset').at(-1);
  check('reset email captured with link', !!resetMail && !!tokenOf(resetMail));
  r = await jar().call('/api/auth/reset', { method: 'POST', body: JSON.stringify({ token: tokenOf(resetMail), password: 'NewVerifyPass456' }) });
  check('reset with emailed token works', r.status === 200, JSON.stringify(r.body));
  r = await a.call('/api/auth/me');
  check('pre-reset session invalidated', r.body.user === null, JSON.stringify(r.body));
  r = await jar().call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: emailA, password: 'NewVerifyPass456' }) });
  check('login with new password + verified flag', r.status === 200 && r.body.user?.emailVerified === true, JSON.stringify(r.body));
  r = await jar().call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: emailC, password: 'VerifyPass123' }) });
  check('pending login still blocked (verify state, no session)',
    r.status === 403 && r.body.code === 'EMAIL_NOT_VERIFIED' && r.body.pendingVerification === true, JSON.stringify(r.body));

  // --- Admin: status visibility (pending labelled) + resend ---
  const envLocal = fs.existsSync('.env.local') ? fs.readFileSync('.env.local', 'utf8') : '';
  const adminPw = process.env.ADMIN_PASSWORD || (envLocal.match(/^ADMIN_PASSWORD=(.*)$/m) || [])[1]?.trim();
  const adminEmail = process.env.ADMIN_EMAIL || (envLocal.match(/^ADMIN_EMAIL=(.*)$/m) || [])[1]?.trim() || 'muhammadibsam63@gmail.com';
  if (adminPw) {
    const admin = jar();
    r = await admin.call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: adminEmail, password: adminPw }) });
    check('admin login', r.status === 200 && r.body.user?.role === 'super_admin', JSON.stringify(r.body).slice(0, 160));
    r = await admin.call(`/api/admin/customers?q=${encodeURIComponent(emailA)}`);
    const rowA = (r.body.data?.rows || r.body.rows || []).find((x) => x.email === emailA);
    check('admin customers list shows active+verified, no code hash',
      !!rowA && rowA.status === 'active' && rowA.emailVerified === true && !('verifyCodeHash' in rowA) && !('verifyTokenHash' in rowA),
      JSON.stringify(rowA || r.body).slice(0, 200));
    r = await admin.call(`/api/admin/customers?q=${encodeURIComponent(emailC)}`);
    const rowC = (r.body.data?.rows || r.body.rows || []).find((x) => x.email === emailC);
    check('admin customers list shows pending status (labelled, not a customer yet)',
      !!rowC && rowC.status === 'pending' && rowC.emailVerified === false, JSON.stringify(rowC || {}).slice(0, 200));
    if (rowC) {
      r = await admin.call(`/api/admin/customers/${rowC._id}/resend-verify`, { method: 'POST', body: '{}' });
      if (r.status === 429 && r.body.retryAfter) {
        results.push(`INFO admin resend cooldown ${r.body.retryAfter}s — waiting`);
        await sleep((r.body.retryAfter + 1) * 1000);
        r = await admin.call(`/api/admin/customers/${rowC._id}/resend-verify`, { method: 'POST', body: '{}' });
      }
      check('admin resend verification succeeds', r.status === 200 && r.body.ok === true, JSON.stringify(r.body));
      const newMailC = mailsTo(emailC, 'verify').at(-1);
      check('admin-resent code differs from locked code', !!newMailC && codeOf(newMailC) !== codeC);
      r = await c.call('/api/auth/verify', { method: 'POST', body: JSON.stringify({ email: emailC, code: codeOf(newMailC) }) });
      check('admin-resent code activates user C', r.status === 200 && r.body.user?.status === 'active' && r.body.user?.emailVerified === true, JSON.stringify(r.body));
    }
    r = await jar().call('/api/admin/customers');
    check('unauth admin customers blocked', [401, 403].includes(r.status));
  } else {
    results.push('SKIP admin tests (ADMIN_PASSWORD not available)');
  }

  console.log(results.join('\n'));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
