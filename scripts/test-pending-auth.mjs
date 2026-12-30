// Pending-registration workflow tests (§10/§11).
//
// Lib-level suite (default): boots an in-memory MongoDB, captures mail to a
// temp file, and exercises lib/verification.js end to end — including the
// MAILER_FORCE_FAIL=1 simulated provider failure. No server needed:
//   node scripts/test-pending-auth.mjs
//
// Optional HTTP contract suite against a running dev server started with
// EMAIL_TEST_CAPTURE_FILE=$CAPTURE (same capture file this script reads):
//   BASE=http://localhost:3107 CAPTURE=/tmp/aureve-mail.jsonl \
//     node scripts/test-pending-auth.mjs
// Optional mail-failure HTTP phase against a server started with
// MAILER_FORCE_FAIL=1 (and the same capture file):
//   BASE_FAIL=http://localhost:3108 CAPTURE=/tmp/aureve-mail.jsonl \
//     node scripts/test-pending-auth.mjs
// Set SKIP_LIB=1 to run only the HTTP phases.
import fs from 'fs';
import os from 'os';
import path from 'path';

const stamp = Date.now();
const CAPTURE = process.env.CAPTURE || path.join(os.tmpdir(), `aureve-pending-mail-${stamp}.jsonl`);
process.env.EMAIL_TEST_CAPTURE_FILE = CAPTURE;
delete process.env.VERCEL;
delete process.env.MAILER_FORCE_FAIL;

let pass = 0, fail = 0;
const results = [];
function check(name, ok, extra = '') {
  if (ok) { pass++; results.push(`PASS ${name}`); }
  else { fail++; results.push(`FAIL ${name} ${extra}`); }
}
const info = (m) => results.push(`INFO ${m}`);
function mailsTo(email, template) {
  if (!fs.existsSync(CAPTURE)) return [];
  return fs.readFileSync(CAPTURE, 'utf8').trim().split('\n').filter(Boolean)
    .map((l) => JSON.parse(l)).filter((m) => m.to === email && (!template || m.template === template));
}
const codeOf = (m) => (m?.text.match(/code is: (\d{6})/) || [])[1];
const tokenOf = (m) => (m?.text.match(/token=([a-f0-9]{64})/) || [])[1];
const alias = (tag) => `muhammadibsam63+pending${tag}${stamp}@gmail.com`;
const PW = 'PendingPass123';

async function libSuite() {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const mongoose = (await import('mongoose')).default;
  const mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri('aureve-test'));
  const { User, EmailLog } = await import('../lib/models.js');
  const V = await import('../lib/verification.js');
  const appUrl = 'http://localhost:3107';
  const signup = (email, password = PW) => V.signupAccount({
    name: 'Pending Tester', email, phone: '03001234567', password, appUrl,
  });
  try {
    // --- Invalid / fake / disposable / typo: rejected, no pending record ---
    for (const [label, email, code] of [
      ['disposable', `fake-${stamp}@mailinator.com`, 'EMAIL_DISPOSABLE'],
      ['typo', `typo-${stamp}@gmial.com`, 'EMAIL_TYPO'],
      ['format', 'not-an-email', 'EMAIL_INVALID'],
    ]) {
      const r = await signup(email);
      check(`lib ${label} email rejected (${code})`, r.outcome === 'invalid_email' && r.check.code === code, JSON.stringify(r.check));
      check(`lib ${label} email created no pending record`, !(await User.findOne({ email: email.toLowerCase() })));
    }
    // Fake domain depends on real DNS (sandbox resolver fails open by design).
    const ghost = `ghost-${stamp}@thisdomaindoesnotexist12345.com`;
    const gr = await signup(ghost);
    if (gr.outcome === 'invalid_email') {
      check('lib fake domain rejected (EMAIL_NOT_EXIST)', gr.check.code === 'EMAIL_NOT_EXIST');
      check('lib fake domain created no pending record', !(await User.findOne({ email: ghost })));
    } else {
      info('lib fake-domain DNS check skipped locally (resolver fails open; proven live)');
      await User.deleteOne({ email: ghost });
    }

    // --- Mail failure: honest outcome, pending deleted, immediate retry ---
    const emailFail = alias('fail');
    process.env.MAILER_FORCE_FAIL = '1';
    let r = await signup(emailFail);
    check('lib mail failure outcome (no verify state)', r.outcome === 'mail_failed' && r.reason === 'failed', JSON.stringify(r));
    check('lib mail failure left no pending record', !(await User.findOne({ email: emailFail })));
    check('lib mail failure sent no mail', mailsTo(emailFail, 'verify').length === 0);
    r = await signup(emailFail);
    check('lib mail failure retry is not duplicate-blocked', r.outcome === 'mail_failed', r.outcome);
    delete process.env.MAILER_FORCE_FAIL;
    r = await signup(emailFail);
    check('lib retry after mail failure creates pending + sends code',
      r.outcome === 'pending' && r.user.status === 'pending' && !!codeOf(mailsTo(emailFail, 'verify').at(-1)), r.outcome);
    check('lib pending has 24h expiry', Math.abs(new Date(r.user.pendingExpiresAt) - Date.now() - V.PENDING_TTL_MS) < 60000);
    check('lib signup outcome never exposes the code',
      !JSON.stringify({ ...r, user: undefined }).includes(codeOf(mailsTo(emailFail, 'verify').at(-1))));

    // --- Duplicate pending: no credential overwrite ---
    r = await signup(emailFail, 'AttackerPass999');
    check('lib duplicate pending classified', r.outcome === 'duplicate_pending', r.outcome);
    let login = await V.attemptLogin(emailFail, 'AttackerPass999');
    check('lib duplicate pending did not overwrite password', login.outcome === 'invalid', login.outcome);

    // --- Pending cannot log in / check out ---
    login = await V.attemptLogin(emailFail, PW);
    check('lib pending login blocked (verify-email state)', login.outcome === 'pending', login.outcome);
    login = await V.attemptLogin(emailFail, 'WrongPass123');
    check('lib pending wrong password stays generic invalid', login.outcome === 'invalid', login.outcome);
    const pendingDoc = await User.findOne({ email: emailFail });
    check('lib pending checkout gate blocks', V.checkoutVerificationBlock(pendingDoc)?.code === 'EMAIL_NOT_VERIFIED');
    check('lib guest checkout predicate unchanged (null user)', V.checkoutVerificationBlock(null) === null);

    // --- Wrong OTP, resend cooldown, expired OTP, resend, correct OTP ---
    const code1 = codeOf(mailsTo(emailFail, 'verify').at(-1));
    const wrong = code1 === '000000' ? '111111' : '000000';
    let err = await V.verifyWithCode(pendingDoc, wrong, appUrl).catch((e) => e);
    check('lib wrong OTP rejected with attempts left', err.code === 'INVALID_CODE' && err.attemptsLeft === 4, err.message);
    let resend = await V.resendVerificationForEmail(emailFail, appUrl);
    check('lib resend within cooldown blocked', resend.outcome === 'cooldown' && resend.mail.retryAfter > 0, JSON.stringify(resend));
    // Expire the code, prove rejection, then backdate sent-at and resend.
    pendingDoc.verifyCodeExpires = new Date(Date.now() - 1000);
    await pendingDoc.save();
    err = await V.verifyWithCode(pendingDoc, code1, appUrl).catch((e) => e);
    check('lib expired OTP rejected', err.code === 'CODE_EXPIRED', err.message);
    pendingDoc.verifyCodeSentAt = new Date(Date.now() - 61000);
    await pendingDoc.save();
    resend = await V.resendVerificationForEmail(emailFail, appUrl);
    const code2 = codeOf(mailsTo(emailFail, 'verify').at(-1));
    check('lib resend after cooldown sends fresh code', resend.outcome === 'sent' && !!code2, resend.outcome);
    const freshDoc = await User.findOne({ email: emailFail });
    const verified = await V.verifyWithCode(freshDoc, code2, appUrl);
    check('lib correct OTP activates account',
      !verified.alreadyVerified && verified.user.status === 'active' && verified.user.emailVerified === true && !verified.user.pendingExpiresAt);
    check('lib verified checkout gate opens', V.checkoutVerificationBlock(verified.user) === null);
    login = await V.attemptLogin(emailFail, PW);
    check('lib login works after activation', login.outcome === 'ok', login.outcome);
    check('lib welcome email sent on activation', mailsTo(emailFail, 'welcome').length >= 1);

    // --- Duplicate active ---
    r = await signup(emailFail);
    check('lib duplicate active classified', r.outcome === 'duplicate_active', r.outcome);

    // --- Link single-use ---
    const emailLink = alias('link');
    r = await signup(emailLink);
    const linkToken = tokenOf(mailsTo(emailLink, 'verify').at(-1));
    const viaLink = await V.verifyWithToken(linkToken, appUrl);
    check('lib verification link activates pending', viaLink.user.status === 'active' && viaLink.user.emailVerified === true);
    err = await V.verifyWithToken(linkToken, appUrl).catch((e) => e);
    check('lib verification link reuse rejected', err.code === 'INVALID_TOKEN', err.message);

    // --- OTP attempt lockout ---
    const emailLock = alias('lock');
    await signup(emailLock);
    const lockDoc = await User.findOne({ email: emailLock });
    const lockCode = codeOf(mailsTo(emailLock, 'verify').at(-1));
    const lockWrong = lockCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) err = await V.verifyWithCode(lockDoc, lockWrong, appUrl).catch((e) => e);
    check('lib 5th wrong OTP exhausts attempts', err.attemptsLeft === 0, err.message);
    err = await V.verifyWithCode(lockDoc, lockCode, appUrl).catch((e) => e);
    check('lib correct OTP after lockout rejected', err.code === 'CODE_LOCKED' && err.status === 429, err.message);

    // --- Expired pending: cleanup-on-access + fresh re-register ---
    const emailStale = alias('stale');
    await signup(emailStale);
    await User.updateOne({ email: emailStale }, { $set: { pendingExpiresAt: new Date(Date.now() - 1000) } });
    login = await V.attemptLogin(emailStale, PW);
    check('lib expired pending login is generic invalid + record cleaned',
      login.outcome === 'invalid' && !(await User.findOne({ email: emailStale })), login.outcome);
    await signup(emailStale);
    await User.updateOne({ email: emailStale }, { $set: { pendingExpiresAt: new Date(Date.now() - 1000) } });
    r = await signup(emailStale);
    check('lib expired pending email can re-register fresh', r.outcome === 'pending' && r.user.status === 'pending', r.outcome);

    // --- Legacy unverified active: login allowed, gate blocks, verify works ---
    const bcrypt = (await import('bcryptjs')).default;
    const emailLegacy = alias('legacy');
    const legacy = await User.create({
      name: 'Legacy Tester', email: emailLegacy, passwordHash: await bcrypt.hash(PW, 12),
      role: 'customer', status: 'active', emailVerified: false,
    });
    login = await V.attemptLogin(emailLegacy, PW);
    check('lib legacy unverified login allowed (not locked out)', login.outcome === 'ok', login.outcome);
    check('lib legacy unverified checkout gate blocks', V.checkoutVerificationBlock(legacy)?.code === 'EMAIL_NOT_VERIFIED');
    const legacyMail = await V.issueVerification(legacy, appUrl, { force: true });
    const legacyCode = codeOf(mailsTo(emailLegacy, 'verify').at(-1));
    const legacyVerified = await V.verifyWithCode(legacy, legacyCode, appUrl);
    check('lib legacy unverified verifies in place',
      legacyMail.sent && legacyVerified.user.status === 'active' && legacyVerified.user.emailVerified === true);

    // --- Forgot/reset: enumeration-safe internals, single-use, session kill ---
    let reset = await V.requestPasswordReset(`nobody-${stamp}@gmail.com`, appUrl);
    check('lib forgot unknown email sends nothing', reset.sent === false);
    const emailPendingReset = alias('preset');
    await signup(emailPendingReset);
    reset = await V.requestPasswordReset(emailPendingReset, appUrl);
    check('lib forgot pending account sends nothing (no verification bypass)',
      reset.sent === false && mailsTo(emailPendingReset, 'reset').length === 0);
    reset = await V.requestPasswordReset(emailFail, appUrl);
    const resetToken = tokenOf(mailsTo(emailFail, 'reset').at(-1));
    check('lib forgot active account sends reset link', reset.sent === true && !!resetToken);
    const before = await User.findOne({ email: emailFail });
    const oldPayload = { sub: String(before._id), tv: before.tokenVersion || 0 };
    check('lib session current before reset', V.sessionTokenCurrent(oldPayload, before) === true);
    const resetUser = await V.resetPasswordWithToken(resetToken, await bcrypt.hash('ResetPass456', 12));
    check('lib reset with token works + bumps tokenVersion',
      !!resetUser && resetUser.tokenVersion === (before.tokenVersion || 0) + 1);
    check('lib pre-reset session invalidated', V.sessionTokenCurrent(oldPayload, resetUser) === false);
    check('lib reset token reuse rejected',
      (await V.resetPasswordWithToken(resetToken, await bcrypt.hash('ResetPass789', 12))) === null);
    login = await V.attemptLogin(emailFail, 'ResetPass456');
    check('lib login with reset password works', login.outcome === 'ok', login.outcome);
    login = await V.attemptLogin(emailFail, PW);
    check('lib old password rejected after reset', login.outcome === 'invalid', login.outcome);
    // Expired reset token
    await V.requestPasswordReset(emailFail, appUrl);
    const expToken = tokenOf(mailsTo(emailFail, 'reset').at(-1));
    await User.updateOne({ email: emailFail }, { $set: { resetTokenExpires: new Date(Date.now() - 1000) } });
    check('lib expired reset token rejected',
      (await V.resetPasswordWithToken(expToken, await bcrypt.hash('ResetPass000', 12))) === null);

    // --- EmailLog redaction ---
    const logs = await EmailLog.find({}).lean();
    check('lib EmailLog subjects contain no 6-digit code',
      logs.length > 0 && logs.every((l) => !/\b\d{6}\b/.test(l.subject || '')));
    check('lib EmailLog records forced failure honestly',
      logs.some((l) => l.status === 'failed' && l.provider === 'forced-fail'));
  } finally {
    await mongoose.disconnect().catch(() => {});
    await mem.stop().catch(() => {});
  }
}

// ---- Optional HTTP contract phases ----
function jar(base) {
  let cookie = '';
  return {
    get cookie() { return cookie; },
    async call(pathname, opts = {}) {
      const res = await fetch(base + pathname, {
        ...opts,
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(opts.headers || {}) },
        redirect: 'manual',
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      let body = null;
      try { body = await res.clone().json(); } catch {}
      return { status: res.status, body, setCookie: set || '' };
    },
  };
}
const postJson = (body) => ({ method: 'POST', body: JSON.stringify(body) });

async function httpFailSuite(base) {
  const email = alias('httpfail');
  const u = jar(base);
  let r = await u.call('/api/auth/signup', postJson({ name: 'HTTP Fail', email, password: PW }));
  check('http mail-failure signup is honest error (502/503)', [502, 503].includes(r.status), JSON.stringify(r.body));
  check('http mail-failure has NO verify state',
    r.body && !('verificationRequired' in r.body) && !('codeExpiresInSeconds' in r.body) && !('user' in r.body)
      && ['EMAIL_DELIVERY_FAILED', 'EMAIL_NOT_CONFIGURED'].includes(r.body.code) && r.body.retryable === true,
    JSON.stringify(r.body));
  check('http mail-failure sets no session cookie', !/aureve_session=[^;]/.test(r.setCookie), r.setCookie);
  r = await u.call('/api/auth/signup', postJson({ name: 'HTTP Fail', email, password: PW }));
  check('http mail-failure retry not duplicate-blocked', [502, 503].includes(r.status), `${r.status} ${JSON.stringify(r.body)}`);
  r = await u.call('/api/auth/login', postJson({ email, password: PW }));
  check('http mail-failure account cannot log in (not created)', r.status === 401, JSON.stringify(r.body));
  info(`HTTP_FAIL_EMAIL=${email} (retry this email against the normal server to prove recovery)`);
}

async function httpSuite(base) {
  const email = alias('http');
  const u = jar(base);
  let r = await u.call('/api/auth/signup', postJson({ name: 'HTTP Tester', email: `fake-${stamp}@mailinator.com`, password: PW }));
  check('http disposable signup rejected, no verify state',
    r.status === 400 && r.body.code === 'EMAIL_DISPOSABLE' && !('verificationRequired' in r.body), JSON.stringify(r.body));
  r = await u.call('/api/auth/signup', postJson({ name: 'HTTP Tester', email, password: PW }));
  check('http signup pending after mail accepted',
    r.status === 200 && r.body.pendingVerification === true && r.body.verificationRequired === true
      && r.body.email === email && r.body.codeExpiresInSeconds === 600 && !('user' in r.body),
    JSON.stringify(r.body));
  check('http signup sets no session cookie', !/aureve_session=[^;]/.test(r.setCookie), r.setCookie);
  r = await u.call('/api/auth/me');
  check('http pending has no session (/me null)', r.body.user === null, JSON.stringify(r.body));
  const mail = mailsTo(email, 'verify').at(-1);
  const code = codeOf(mail);
  check('http verification email captured, code not in subject',
    !!code && !/\b\d{6}\b/.test(mail.subject));
  r = await jar(base).call('/api/auth/signup', postJson({ name: 'HTTP Tester', email, password: 'OtherPass123' }));
  check('http duplicate pending 409 PENDING_VERIFICATION',
    r.status === 409 && r.body.code === 'PENDING_VERIFICATION' && r.body.verificationRequired === true, JSON.stringify(r.body));
  r = await u.call('/api/auth/login', postJson({ email, password: PW }));
  check('http pending login 403 verify-email state, no session',
    r.status === 403 && r.body.code === 'EMAIL_NOT_VERIFIED' && r.body.pendingVerification === true
      && !!r.body.verifyUrl && !/aureve_session=[^;]/.test(r.setCookie),
    JSON.stringify(r.body));
  const wrong = code === '000000' ? '111111' : '000000';
  r = await u.call('/api/auth/verify', postJson({ email, code: wrong }));
  check('http wrong OTP rejected with attempts left', r.status === 400 && r.body.attemptsLeft === 4, JSON.stringify(r.body));
  r = await u.call('/api/auth/resend-verify', postJson({ email }));
  check('http anon resend generic ok (enumeration-safe)', r.status === 200 && r.body.ok === true, JSON.stringify(r.body));
  r = await u.call('/api/auth/verify', postJson({ email, code }));
  check('http correct OTP activates + issues session',
    r.status === 200 && r.body.sessionCreated === true && r.body.user?.status === 'active'
      && r.body.user?.emailVerified === true && /aureve_session=[^;]/.test(r.setCookie),
    JSON.stringify(r.body));
  r = await u.call('/api/auth/me');
  check('http session shows active verified user',
    r.body.user?.email === email && r.body.user?.status === 'active' && r.body.user?.emailVerified === true,
    JSON.stringify(r.body));
  r = await jar(base).call('/api/auth/signup', postJson({ name: 'HTTP Tester', email, password: PW }));
  check('http duplicate active 409 ACCOUNT_EXISTS', r.status === 409 && r.body.code === 'ACCOUNT_EXISTS', JSON.stringify(r.body));
  r = await jar(base).call('/api/auth/forgot', postJson({ email: `nobody-${stamp}@gmail.com` }));
  const forgotUnknown = r;
  r = await jar(base).call('/api/auth/forgot', postJson({ email }));
  check('http forgot enumeration-safe (same shape known/unknown)',
    forgotUnknown.status === 200 && r.status === 200
      && JSON.stringify(Object.keys(forgotUnknown.body).sort()) === JSON.stringify(Object.keys(r.body).sort()),
    `${JSON.stringify(forgotUnknown.body)} vs ${JSON.stringify(r.body)}`);
  const resetToken = tokenOf(mailsTo(email, 'reset').at(-1));
  check('http reset email captured', !!resetToken);
  r = await jar(base).call('/api/auth/reset', postJson({ token: resetToken, password: 'HttpReset456' }));
  check('http reset works', r.status === 200 && r.body.ok === true, JSON.stringify(r.body));
  r = await u.call('/api/auth/me');
  check('http pre-reset session invalidated', r.body.user === null, JSON.stringify(r.body));
  r = await jar(base).call('/api/auth/reset', postJson({ token: resetToken, password: 'HttpReset789' }));
  check('http reset token reuse rejected', r.status === 400 && r.body.code === 'RESET_INVALID', JSON.stringify(r.body));
  r = await jar(base).call('/api/auth/login', postJson({ email, password: 'HttpReset456' }));
  check('http login with reset password works', r.status === 200 && r.body.user?.emailVerified === true, JSON.stringify(r.body));
}

if (process.env.SKIP_LIB !== '1') await libSuite();
if (process.env.BASE_FAIL) await httpFailSuite(process.env.BASE_FAIL);
if (process.env.BASE) await httpSuite(process.env.BASE);
console.log(results.join('\n'));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
