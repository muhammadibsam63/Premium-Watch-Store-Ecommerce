'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Field, post, toast, emailOk, phoneOk } from '@/components/checkout/ui.js';
import { ResendVerifyButton, GoldCheck } from '@/components/VerifyActions.js';

const STAFF = ['super_admin', 'admin', 'manager', 'product_manager', 'order_manager', 'support'];
function safeNext(v) { return v && v.startsWith('/') && !v.startsWith('//') ? v : null; }

function PasswordInput({ id, value, onChange, autoComplete, placeholder, invalid, describedBy }) {
  const [show, setShow] = useState(false);
  return (
    <div className="authx-pw">
      <input id={id} className="input" type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete}
        placeholder={placeholder || '••••••••'} aria-invalid={invalid || undefined} aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="authx-pw-btn" onClick={() => setShow(!show)}
        aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
        <i className={show ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'} aria-hidden="true" />
      </button>
    </div>
  );
}
function FormError({ msg }) {
  return msg ? (
    <p className="authx-alert" role="alert">
      <i className="fa-solid fa-circle-exclamation" aria-hidden="true" /><span>{msg}</span>
    </p>
  ) : null;
}
function Submit({ busy, busyLabel, children }) {
  return (
    <button className="btn btn-gold btn-block authx-submit" disabled={busy} aria-busy={busy}>
      {busy ? <span className="authx-spin" aria-hidden="true" /> : null}
      {busy ? busyLabel : children}
    </button>
  );
}
export function strength(pw) {
  let s = 0;
  if (pw.length >= 8) s++; if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, s);
}
function StrengthMeter({ pw }) {
  const s = strength(pw);
  const labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Excellent'];
  const tone = s <= 1 ? 'on-weak' : s === 2 ? 'on-fair' : s === 3 ? 'on-good' : 'on-excellent';
  return (
    <div className="authx-strength" aria-live="polite">
      <div className="segs" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => <i key={i} className={pw && i < s ? tone : undefined} />)}
      </div>
      <p>{pw ? <>Password strength: <b>{labels[s]}</b></> : 'Use at least 8 characters with letters and numbers.'}</p>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter(); const params = useSearchParams();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true); const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(''); const [fe, setFe] = useState({});
  const [pendingEmail, setPendingEmail] = useState('');
  const next = safeNext(params.get('next'));
  async function submit(e) {
    e.preventDefault();
    const f = {};
    if (!emailOk(email)) f.email = 'Enter a valid email address.';
    if (!password) f.password = 'Enter your password.';
    setFe(f); if (Object.keys(f).length) return;
    setBusy(true); setErr(''); setPendingEmail('');
    try {
      const data = await post('/api/auth/login', { email: email.trim(), password, remember });
      toast(`Welcome back${data.user?.name ? ', ' + data.user.name.split(' ')[0] : ''}.`);
      if (data.user?.role === 'customer' && !data.user?.emailVerified) {
        setTimeout(() => toast('Please verify your email — enter the 6-digit code from your inbox to unlock checkout.', 'error'), 600);
      }
      router.push(next || (STAFF.includes(data.user?.role) ? '/admin' : '/account'));
      router.refresh();
    } catch (ex) {
      setErr(ex.message); toast(ex.message, 'error');
      // Pending registration: no session was issued — offer code entry/resend.
      if (ex.data?.code === 'EMAIL_NOT_VERIFIED' && ex.data?.pendingVerification) {
        setPendingEmail(ex.data.email || email.trim());
      }
    }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate>
      {next && !err ? (
        <p className="authx-notice" role="status">
          <i className="fa-solid fa-lock" aria-hidden="true" />
          <span>Your session has ended or this page needs an account — sign in to continue where you left off.</span>
        </p>
      ) : null}
      <FormError msg={err} />
      {pendingEmail ? (
        <div className="authx-notice" role="status" style={{ display: 'block' }}>
          <p style={{ margin: '0 0 12px' }}>
            <i className="fa-solid fa-envelope" aria-hidden="true" />{' '}
            Your account is not activated yet. Enter the 6-digit code sent to <strong>{pendingEmail}</strong>, or request a new one.
          </p>
          <div className="flex gap" style={{ flexWrap: 'wrap' }}>
            <a className="btn btn-gold" href={`/verify-email?email=${encodeURIComponent(pendingEmail)}${next ? `&next=${encodeURIComponent(next)}` : ''}`}>Enter Verification Code</a>
            <ResendVerifyButton className="btn btn-ghost" label="Resend Code" email={pendingEmail} />
          </div>
        </div>
      ) : null}
      <div className="field">
        <label className="label" htmlFor="login-email">Email address</label>
        <input id="login-email" className="input" type="email" autoComplete="email" value={email}
          aria-invalid={!!fe.email || undefined} aria-describedby={fe.email ? 'login-email-error' : undefined}
          onChange={(e) => { setEmail(e.target.value); if (fe.email) setFe((s) => ({ ...s, email: '' })); }}
          placeholder="Enter your email address" />
        {fe.email ? <p className="field-error" id="login-email-error" role="alert">{fe.email}</p> : null}
      </div>
      <div className="field">
        <label className="label" htmlFor="login-password">Password</label>
        <PasswordInput id="login-password" value={password} onChange={setPassword} autoComplete="current-password"
          invalid={!!fe.password} describedBy={fe.password ? 'login-password-error' : undefined} />
        {fe.password ? <p className="field-error" id="login-password-error" role="alert">{fe.password}</p> : null}
      </div>
      <div className="authx-row">
        <label className="authx-check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>Remember me</span>
        </label>
        <a href="/forgot-password" className="gold-link">Forgot password?</a>
      </div>
      <Submit busy={busy} busyLabel="Signing in…">Sign In</Submit>
      <p className="authx-alt">New to AUREVÉ? <a href="/signup" className="gold-link">Create an account</a></p>
    </form>
  );
}

export function SignupForm() {
  const router = useRouter(); const params = useSearchParams();
  const [v, setV] = useState({ name: '', email: '', phone: '', password: '', confirm: '', terms: false, marketingConsent: false });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [fe, setFe] = useState({});
  const [mailFailed, setMailFailed] = useState(false);
  const set = (k) => (val) => setV((s) => ({ ...s, [k]: val }));
  async function submit(e) {
    e.preventDefault();
    const f = {};
    if (v.name.trim().length < 2) f.name = 'Enter your full name.';
    if (!emailOk(v.email)) f.email = 'Enter a valid email address.';
    if (v.phone && !phoneOk(v.phone)) f.phone = 'Enter a valid phone number.';
    if (v.password.length < 8) f.password = 'Password must be at least 8 characters.';
    if (v.confirm !== v.password) f.confirm = 'Passwords do not match.';
    if (!v.terms) f.terms = 'Please accept the Terms & Privacy Policy to continue.';
    setFe(f); if (Object.keys(f).length) return;
    setBusy(true); setErr(''); setMailFailed(false);
    try {
      // The backend only returns success after the verification email was
      // actually accepted by the provider; only then do we show the code page.
      const data = await post('/api/auth/signup', { name: v.name.trim(), email: v.email.trim(), phone: v.phone.trim(), password: v.password, marketingConsent: v.marketingConsent });
      toast('Verification code sent — check your inbox to activate your account.');
      const next = safeNext(params.get('next'));
      const q = new URLSearchParams();
      if (next) q.set('next', next);
      q.set('email', data.email || v.email.trim());
      q.set('sent', '1');
      router.push(`/verify-email?${q.toString()}`);
      router.refresh();
    } catch (ex) {
      // Server email checks (does-not-exist / disposable / typo) land inline
      // under the email field; the form stays filled so it is easy to fix.
      if (ex.data?.code === 'PENDING_VERIFICATION') {
        toast(ex.message, 'error');
        const next = safeNext(params.get('next'));
        const q = new URLSearchParams({ email: ex.data.email || v.email.trim() });
        if (next) q.set('next', next);
        router.push(`/verify-email?${q.toString()}`);
        return;
      }
      if (ex.data?.field === 'email') {
        setFe((s) => ({ ...s, email: ex.message }));
        document.getElementById('signup-email')?.focus();
      } else setErr(ex.message);
      // Delivery failure: stay on signup, account was not created, retry is safe.
      if (ex.data?.code === 'EMAIL_DELIVERY_FAILED' || ex.data?.code === 'EMAIL_NOT_CONFIGURED') setMailFailed(true);
      toast(ex.message, 'error');
    }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate>
      <FormError msg={err} />
      <Field label="Full name" error={fe.name}><input id="signup-name" className="input" autoComplete="name" value={v.name} aria-invalid={!!fe.name || undefined} onChange={(e) => set('name')(e.target.value)} placeholder="Enter your full name" /></Field>
      <div className="field">
        <label className="label" htmlFor="signup-email">Email address</label>
        <input id="signup-email" className="input" type="email" autoComplete="email" aria-invalid={!!fe.email || undefined}
          aria-describedby={fe.email ? 'signup-email-error' : undefined}
          value={v.email}
          onChange={(e) => { set('email')(e.target.value); if (fe.email) setFe((s) => ({ ...s, email: '' })); }}
          placeholder="Enter your email address" />
        {fe.email ? <p className="field-error" id="signup-email-error" role="alert">{fe.email}</p> : null}
      </div>
      <Field label="Phone (optional)" error={fe.phone}><input id="signup-phone" className="input" type="tel" inputMode="tel" autoComplete="tel" value={v.phone} aria-invalid={!!fe.phone || undefined} onChange={(e) => set('phone')(e.target.value)} placeholder="03XX XXXXXXX" /></Field>
      <Field label="Password" error={fe.password}>
        <PasswordInput id="signup-password" value={v.password} onChange={set('password')} autoComplete="new-password" invalid={!!fe.password} />
        <StrengthMeter pw={v.password} />
      </Field>
      <Field label="Confirm password" error={fe.confirm}><PasswordInput id="signup-confirm" value={v.confirm} onChange={set('confirm')} autoComplete="new-password" invalid={!!fe.confirm} /></Field>
      <label className="authx-check" style={{ marginTop: 8 }}>
        <input type="checkbox" checked={v.terms} aria-invalid={!!fe.terms || undefined}
          onChange={(e) => { set('terms')(e.target.checked); if (fe.terms) setFe((s) => ({ ...s, terms: '' })); }} />
        <span>I agree to the <a href="/terms" className="gold-link">Terms</a> and <a href="/privacy-policy" className="gold-link">Privacy Policy</a>.</span>
      </label>
      {fe.terms ? <p className="field-error" role="alert">{fe.terms}</p> : null}
      <label className="authx-check" style={{ margin: '14px 0 20px' }}>
        <input type="checkbox" checked={v.marketingConsent} onChange={(e) => set('marketingConsent')(e.target.checked)} />
        <span className="muted">Email me about new collections, private previews and offers. (Optional)</span>
      </label>
      {mailFailed ? (
        <p className="authx-notice" role="status">
          <i className="fa-solid fa-rotate-right" aria-hidden="true" />
          <span>No account was created, so you can safely try again with the same email address.</span>
        </p>
      ) : null}
      <Submit busy={busy} busyLabel="Sending verification code…">{mailFailed ? 'Try Again' : 'Create Account'}</Submit>
      <p className="authx-alt">Already have an account? <a href="/login" className="gold-link">Sign in</a></p>
    </form>
  );
}

export function ForgotForm() {
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(''); const [fe, setFe] = useState(''); const [done, setDone] = useState(null);
  async function submit(e) {
    e.preventDefault();
    if (!emailOk(email)) { setFe('Enter a valid email address.'); return; }
    setFe(''); setBusy(true); setErr('');
    try { const d = await post('/api/auth/forgot', { email: email.trim() }); setDone(d); }
    catch (ex) { setErr(ex.message); toast(ex.message, 'error'); }
    finally { setBusy(false); }
  }
  if (done) return (
    <div className="authx-success">
      <GoldCheck />
      <p><span className="badge badge-gold">Request received</span></p>
      <p>If an account exists for <strong>{email}</strong>, a password reset link is on its way.
        Please check your inbox — and your spam folder, just in case.</p>
      {done.emailConfigured === false ? (
        <p className="muted">Please note: email delivery is not configured on this store yet, so the reset email cannot actually be sent right now. Contact support for help regaining access.</p>
      ) : null}
      <p className="authx-alt"><a href="/login" className="gold-link">Back to sign in</a></p>
    </div>
  );
  return (
    <form onSubmit={submit} noValidate>
      <FormError msg={err} />
      <div className="field">
        <label className="label" htmlFor="forgot-email">Email address</label>
        <input id="forgot-email" className="input" type="email" autoComplete="email" value={email}
          aria-invalid={!!fe || undefined} aria-describedby={fe ? 'forgot-email-error' : undefined}
          onChange={(e) => { setEmail(e.target.value); if (fe) setFe(''); }} placeholder="Enter your email address" />
        {fe ? <p className="field-error" id="forgot-email-error" role="alert">{fe}</p> : null}
      </div>
      <Submit busy={busy} busyLabel="Sending…">Send Reset Link</Submit>
      <p className="authx-alt">Remembered it? <a href="/login" className="gold-link">Sign in</a></p>
    </form>
  );
}

export function ResetForm() {
  const router = useRouter(); const params = useSearchParams();
  const token = params.get('token') || '';
  const [pw, setPw] = useState(''); const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [fe, setFe] = useState({}); const [done, setDone] = useState(false);
  if (!token) return (
    <div>
      <p className="authx-alert" role="alert">
        <i className="fa-solid fa-link-slash" aria-hidden="true" />
        <span>This reset link is missing its security token, so it cannot be used. It may have expired or been copied incompletely.</span>
      </p>
      <a className="btn btn-gold btn-block authx-submit" href="/forgot-password">Request a new reset link</a>
      <p className="authx-alt"><a href="/login" className="gold-link">Back to sign in</a></p>
    </div>
  );
  if (done) return (
    <div className="authx-success">
      <GoldCheck />
      <p><span className="badge badge-gold">Password updated</span></p>
      <p>Your password has been changed and other sessions have been signed out. Sign in with your new password to return to your account.</p>
      <button className="btn btn-gold btn-block authx-submit" onClick={() => router.push('/login')}>Sign In</button>
    </div>
  );
  async function submit(e) {
    e.preventDefault();
    const f = {};
    if (pw.length < 8) f.pw = 'Password must be at least 8 characters.';
    if (confirm !== pw) f.confirm = 'Passwords do not match.';
    setFe(f); if (Object.keys(f).length) return;
    setBusy(true); setErr('');
    try { await post('/api/auth/reset', { token, password: pw }); setDone(true); toast('Password updated.'); }
    catch (ex) { setErr(ex.message); toast(ex.message, 'error'); }
    finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate>
      <FormError msg={err} />
      <Field label="New password" error={fe.pw}><PasswordInput id="reset-password" value={pw} onChange={setPw} autoComplete="new-password" invalid={!!fe.pw} /><StrengthMeter pw={pw} /></Field>
      <Field label="Confirm new password" error={fe.confirm}><PasswordInput id="reset-confirm" value={confirm} onChange={setConfirm} autoComplete="new-password" invalid={!!fe.confirm} /></Field>
      <Submit busy={busy} busyLabel="Updating…">Set New Password</Submit>
      <p className="authx-alt">Link expired? <a href="/forgot-password" className="gold-link">Request another</a></p>
    </form>
  );
}

export function VerifyForm() {
  const router = useRouter(); const params = useSearchParams();
  const token = params.get('token') || '';
  const next = safeNext(params.get('next')) || '/account';
  const [state, setState] = useState(token ? 'working' : 'code');
  const [msg, setMsg] = useState('');
  const [me, setMe] = useState(undefined);
  // Pending registrations have no session: the code is verified against the
  // email it was sent to (from signup/login redirect, or typed here).
  const [email, setEmail] = useState(params.get('email') || '');
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [shake, setShake] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [signedIn, setSignedIn] = useState(false);
  const inputs = useRef([]);
  const verifyEmail = me?.email || email.trim();
  const canEnterCode = !!me || emailOk(email);

  useEffect(() => {
    fetch('/api/auth/me').then((r) => r.json()).then((d) => setMe(d.user || null)).catch(() => setMe(null));
  }, []);
  useEffect(() => {
    if (state !== 'code') return;
    const t = setInterval(() => setSecondsLeft((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(t);
  }, [state]);
  useEffect(() => {
    if (state === 'code' && canEnterCode && !me?.emailVerified) inputs.current[0]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, me]);
  useEffect(() => {
    if (!token) return;
    let live = true;
    post('/api/auth/verify', { token })
      .then((d) => { if (live) { setSignedIn(!!d.sessionCreated); setState('ok'); toast('Email verified.'); } })
      .catch((ex) => { if (live) { setState('fail'); setMsg(ex.message); } });
    return () => { live = false; };
  }, [token]);

  async function submitCode(code) {
    if (busy) return;
    if (!canEnterCode) { setErr('Enter the email you signed up with, then the 6-digit code from your inbox.'); return; }
    setBusy(true); setErr('');
    try {
      const d = await post('/api/auth/verify', { code, email: verifyEmail });
      setSignedIn(!!d.sessionCreated || !!me);
      setState('ok'); toast('Email verified.');
    } catch (ex) {
      setErr(ex.message); toast(ex.message, 'error');
      setShake(true); setTimeout(() => setShake(false), 400);
      setDigits(['', '', '', '', '', '']);
      setTimeout(() => inputs.current[0]?.focus(), 50);
    } finally { setBusy(false); }
  }
  function setDigit(i, raw) {
    const d = raw.replace(/\D/g, '');
    if (!d) { setDigits((s) => s.map((v, j) => (j === i ? '' : v))); return; }
    const nextDigits = [...digits];
    d.slice(0, 6 - i).split('').forEach((ch, k) => { nextDigits[i + k] = ch; });
    setDigits(nextDigits); setErr('');
    const filled = nextDigits.join('');
    if (filled.length === 6) { submitCode(filled); return; }
    inputs.current[Math.min(5, i + d.length)]?.focus();
  }
  function onKey(i, e) {
    if (e.key === 'Backspace' && !digits[i] && i > 0) inputs.current[i - 1]?.focus();
    if (e.key === 'ArrowLeft' && i > 0) inputs.current[i - 1]?.focus();
    if (e.key === 'ArrowRight' && i < 5) inputs.current[i + 1]?.focus();
  }
  function onPaste(e) {
    const text = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!text) return;
    e.preventDefault();
    const nextDigits = text.padEnd(6, ' ').split('').map((c) => (c === ' ' ? '' : c));
    setDigits(nextDigits); setErr('');
    if (text.length === 6) submitCode(text);
    else inputs.current[text.length]?.focus();
  }
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  if (state === 'working') return (
    <div className="authx-success" aria-live="polite">
      <span className="authx-spin" aria-hidden="true" style={{ display: 'inline-block', width: 30, height: 30, borderWidth: 3 }} />
      <p>Verifying your email address…</p>
    </div>
  );
  if (state === 'ok' || me?.emailVerified) return (
    <div className="authx-success">
      <GoldCheck />
      <p><span className="badge badge-verified">✓ Email Verified</span></p>
      <p>Thank you — your email address is confirmed and your account is active. Checkout is now unlocked.</p>
      {signedIn || me ? (
        <button className="btn btn-gold btn-block authx-submit" onClick={() => { router.push(next); router.refresh(); }}>
          {next === '/checkout' ? 'Continue to Checkout' : 'Go to My Account'}
        </button>
      ) : (
        <a className="btn btn-gold btn-block authx-submit" href={`/login?next=${encodeURIComponent(next)}`}>Sign In</a>
      )}
    </div>
  );
  if (state === 'fail') return (
    <div>
      <p className="authx-alert" role="alert">
        <i className="fa-solid fa-link-slash" aria-hidden="true" />
        <span>{msg || 'This verification link is invalid or has expired.'}</span>
      </p>
      <p className="muted" style={{ lineHeight: 1.7 }}>Request a fresh 6-digit code below, then enter it here.</p>
      {!me ? (
        <Field label="Email address">
          <input className="input" type="email" autoComplete="email" value={email}
            onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email address" />
        </Field>
      ) : null}
      <div className="flex gap" style={{ flexWrap: 'wrap' }}>
        <ResendVerifyButton className="btn btn-gold" label="Send a New Code" email={me ? undefined : email.trim()}
          onSent={() => { setState('code'); setSecondsLeft(600); setErr(''); }} />
        <button type="button" className="btn btn-ghost" onClick={() => { setState('code'); setErr(''); }}>Enter Code</button>
      </div>
    </div>
  );
  return (
    <div>
      <p className="authx-otp-mail">
        We sent a <strong>6-digit verification code</strong>
        {verifyEmail ? <> to <strong>{verifyEmail}</strong></> : ' to your email'}.
        Enter it below to activate your account and unlock checkout.
      </p>
      {!me && me !== undefined ? (
        <Field label="Email address">
          <input className="input" type="email" autoComplete="email" value={email}
            onChange={(e) => { setEmail(e.target.value); setErr(''); }} placeholder="Enter your email address" />
        </Field>
      ) : null}
      <FormError msg={err} />
      <div className="otp-wrap" onPaste={onPaste} role="group" aria-label="6-digit verification code">
        {digits.map((d, i) => (
          <input key={i} ref={(el) => { inputs.current[i] = el; }}
            className={'otp-box' + (d ? ' filled' : '') + (shake ? ' error' : '')}
            inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'}
            aria-label={`Digit ${i + 1} of 6`} aria-invalid={!!err || undefined}
            maxLength={6} value={d} disabled={busy || !canEnterCode}
            onChange={(e) => setDigit(i, e.target.value)} onKeyDown={(e) => onKey(i, e)}
            onFocus={(e) => e.target.select()} />
        ))}
      </div>
      <p className="authx-otp-meta" aria-live="polite">
        {secondsLeft > 0
          ? <><i className="fa-regular fa-clock" aria-hidden="true" /> Code expires in <strong>{mm}:{ss}</strong></>
          : 'This code may have expired — request a new one below.'}
      </p>
      <button className="btn btn-gold btn-block authx-submit" style={{ marginTop: 16 }}
        disabled={busy || digits.join('').length !== 6 || !canEnterCode} aria-busy={busy}
        onClick={() => submitCode(digits.join(''))}>
        {busy ? <span className="authx-spin" aria-hidden="true" /> : null}
        {busy ? 'Verifying…' : 'Verify Email'}
      </button>
      <div className="authx-resend">
        <p>Didn’t receive the code? Check spam, or</p>
        <ResendVerifyButton className="btn btn-ghost" label="Resend Code"
          email={me ? undefined : email.trim()} onSent={() => setSecondsLeft(600)} />
      </div>
      <p className="authx-alt" style={{ fontSize: 13 }}>
        You can also tap the secure verification link inside the email instead.
        {' '}Wrong email? <a href="/signup" className="gold-link">Start again</a>
      </p>
    </div>
  );
}
