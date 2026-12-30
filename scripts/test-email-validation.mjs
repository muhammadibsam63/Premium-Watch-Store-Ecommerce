// Real-email validation tests.
// Unit part: stubbed DNS resolvers (sandbox DNS is proxied, real MX behaviour
// is proven against the live deployment). Integration part: BASE server.
// Usage: BASE=http://localhost:3101 node scripts/test-email-validation.mjs
//        BASE=https://aureve-watches.vercel.app EXPECT_DNS=1 node scripts/test-email-validation.mjs
import { validateEmailAddress } from '../lib/emailValidation.js';

const BASE = process.env.BASE || 'http://localhost:3101';
const EXPECT_DNS = process.env.EXPECT_DNS === '1';
let pass = 0, fail = 0;
function check(name, ok, extra = '') {
  if (ok) { pass++; console.log(`PASS ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${extra}`); }
}
const err = (code) => Object.assign(new Error(code), { code });
const stub = (mx, a, aaaa) => ({
  resolveMx: async () => { if (mx instanceof Error) throw mx; return mx; },
  resolve4: async () => { if (a instanceof Error) throw a; return a || []; },
  resolve6: async () => { if (aaaa instanceof Error) throw aaaa; return aaaa || []; },
});
const quiet = { logger: () => {} };

async function unit() {
  let r = await validateEmailAddress('test@thisdomaindoesnotexist12345.com',
    { resolvers: stub(err('ENOTFOUND')), ...quiet });
  check('unit fake domain ENOTFOUND -> does not exist', !r.ok && r.code === 'EMAIL_NOT_EXIST' && /does not exist/.test(r.error), JSON.stringify(r));

  r = await validateEmailAddress('a@nullmx.example.org',
    { resolvers: stub([{ exchange: '.', priority: 0 }]), ...quiet });
  check('unit null MX -> does not exist', !r.ok && r.code === 'EMAIL_NOT_EXIST', JSON.stringify(r));

  r = await validateEmailAddress('a@nomx-noa.example.org',
    { resolvers: stub(err('ENODATA'), err('ENODATA'), err('ENODATA')), ...quiet });
  check('unit no MX + no A/AAAA -> does not exist', !r.ok && r.code === 'EMAIL_NOT_EXIST', JSON.stringify(r));

  r = await validateEmailAddress('a@implicit.example.org',
    { resolvers: stub(err('ENODATA'), ['203.0.113.10']), ...quiet });
  check('unit no MX but A record (implicit MX) -> ok', r.ok === true, JSON.stringify(r));

  r = await validateEmailAddress('someone@gmail.com',
    { resolvers: stub([{ exchange: 'gmail-smtp-in.l.google.com', priority: 5 }]), ...quiet });
  check('unit real MX -> ok', r.ok === true && r.email === 'someone@gmail.com', JSON.stringify(r));

  r = await validateEmailAddress('someone@gmail.com',
    { resolvers: stub(err('ESERVFAIL')), ...quiet });
  check('unit SERVFAIL fails open (allow, code is proof)', r.ok === true && r.dnsUnverified === true, JSON.stringify(r));

  r = await validateEmailAddress('someone@gmail.com',
    { resolvers: { resolveMx: () => new Promise(() => {}), resolve4: async () => [], resolve6: async () => [] }, timeoutMs: 50, ...quiet });
  check('unit DNS timeout fails open', r.ok === true && r.dnsUnverified === true, JSON.stringify(r));

  r = await validateEmailAddress('x@mailinator.com', { resolvers: stub([{ exchange: 'mx.mailinator.com', priority: 10 }]), ...quiet });
  check('unit disposable -> temporary not allowed', !r.ok && r.code === 'EMAIL_DISPOSABLE' && /temporary emails are not allowed/.test(r.error), JSON.stringify(r));

  r = await validateEmailAddress('x@sub.10minutemail.com', { resolvers: stub([]), ...quiet });
  check('unit disposable subdomain blocked', !r.ok && r.code === 'EMAIL_DISPOSABLE', JSON.stringify(r));

  r = await validateEmailAddress('muhammad@gmial.com', { resolvers: stub([]), ...quiet });
  check('unit typo gmial -> suggests gmail.com', !r.ok && r.code === 'EMAIL_TYPO' && r.suggestion === 'muhammad@gmail.com' && /Did you mean muhammad@gmail\.com\?/.test(r.error), JSON.stringify(r));

  r = await validateEmailAddress('a@yahoo.con', { resolvers: stub([]), ...quiet });
  check('unit typo yahoo.con -> suggests yahoo.com', !r.ok && r.suggestion === 'a@yahoo.com', JSON.stringify(r));

  for (const bad of ['plainaddress', 'a@b', 'a..b@gmail.com', '.a@gmail.com', 'a@gmail', 'a@-gmail.com', 'a@gmail.c']) {
    r = await validateEmailAddress(bad, { resolvers: stub([]), ...quiet });
    check(`unit format rejects ${bad}`, !r.ok && r.code === 'EMAIL_INVALID', JSON.stringify(r));
  }
}

async function call(path, body) {
  const res = await fetch(BASE + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), redirect: 'manual',
  });
  let data = null; try { data = await res.json(); } catch {}
  return { status: res.status, data };
}
const signup = (email) => call('/api/auth/signup',
  { name: 'Email Check Tester', email, phone: '03001234567', password: 'EmailCheck123' });

async function integration() {
  const stamp = Date.now();

  let r = await signup(`fake-${stamp}@mailinator.com`);
  check('api disposable signup rejected', r.status === 400 && r.data?.code === 'EMAIL_DISPOSABLE' && r.data?.field === 'email', JSON.stringify(r));
  r = await signup(`fake-${stamp}@mailinator.com`);
  check('api disposable created NO account (not 409 on retry)', r.status === 400 && r.data?.code === 'EMAIL_DISPOSABLE', JSON.stringify(r));

  r = await signup(`typo-${stamp}@gmial.com`);
  check('api typo signup rejected with suggestion', r.status === 400 && r.data?.code === 'EMAIL_TYPO' && /Did you mean/.test(r.data?.error || ''), JSON.stringify(r));

  r = await call('/api/newsletter', { email: `news-${stamp}@yopmail.com` });
  check('api newsletter disposable rejected', r.status === 400 && r.data?.code === 'EMAIL_DISPOSABLE', JSON.stringify(r));

  if (EXPECT_DNS) {
    r = await signup(`ghost-${stamp}@thisdomaindoesnotexist12345.com`);
    check('api fake domain rejected does-not-exist', r.status === 400 && r.data?.code === 'EMAIL_NOT_EXIST'
      && r.data?.error === 'This email address does not exist. Please check and enter a real email.', JSON.stringify(r));
    r = await signup(`ghost-${stamp}@thisdomaindoesnotexist12345.com`);
    check('api fake domain created NO account (not 409 on retry)', r.status === 400 && r.data?.code === 'EMAIL_NOT_EXIST', JSON.stringify(r));
    r = await call('/api/newsletter', { email: `ghost-${stamp}@thisdomaindoesnotexist12345.com` });
    check('api newsletter fake domain rejected', r.status === 400 && r.data?.code === 'EMAIL_NOT_EXIST', JSON.stringify(r));
  } else {
    console.log('SKIP api fake-domain DNS checks locally (sandbox DNS proxied; run with EXPECT_DNS=1 against live)');
  }

  const real = `muhammadibsam63+emailcheck${stamp}@gmail.com`;
  r = await signup(real);
  check('api real gmail alias passes to pending verification', r.status === 200 && r.data?.verificationRequired === true
    && r.data?.pendingVerification === true && !('user' in (r.data || {})), JSON.stringify(r.data));
  if (EXPECT_DNS) check('api real alias emailConfigured (Brevo)', r.data?.emailConfigured === true, JSON.stringify(r.data));
  console.log(`REAL_ALIAS=${real}`);

  r = await signup(real);
  check('api duplicate pending still 409', r.status === 409 && r.data?.code === 'PENDING_VERIFICATION', JSON.stringify(r));
}

await unit();
await integration();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
