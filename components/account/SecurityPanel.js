'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Field, post, toast, fmtDate } from '@/components/checkout/ui.js';
import { strength } from './AuthForms.js';
import { ResendVerifyButton, VerifiedBadge } from '@/components/VerifyActions.js';

/* Security Settings: email verification, change password (with confirmation;
   other devices are signed out server-side), and honest session controls.
   Sessions are stateless JWTs, so there is no per-device list to invent —
   the current session is shown from the real token, and "sign out other
   devices" really invalidates their tokens (tokenVersion bump). */
export default function SecurityPanel({ user, session }) {
  const router = useRouter();
  const [cur, setCur] = useState(''); const [next, setNext] = useState(''); const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false); const [fe, setFe] = useState({});
  const [sessionBusy, setSessionBusy] = useState('');

  async function submit(e) {
    e.preventDefault();
    const f = {};
    if (!cur) f.cur = 'Enter your current password.';
    if (next.length < 8) f.next = 'New password must be at least 8 characters.';
    if (next && next === cur) f.next = 'New password must differ from your current password.';
    if (confirm !== next) f.confirm = 'Passwords do not match.';
    setFe(f); if (Object.keys(f).length) return;
    setBusy(true);
    try {
      await post('/api/account/password', { currentPassword: cur, newPassword: next });
      toast('Password changed. Other devices have been signed out.');
      setCur(''); setNext(''); setConfirm('');
      router.refresh();
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setBusy(false); }
  }

  async function revoke(action) {
    const label = action === 'revokeAll'
      ? 'Sign out on ALL devices, including this one?'
      : 'Sign out on all other devices? This device stays signed in.';
    if (!window.confirm(label)) return;
    setSessionBusy(action);
    try {
      const d = await post('/api/account/sessions', { action });
      toast(d.message || 'Sessions updated.');
      if (d.signedOut) { router.push('/login'); router.refresh(); return; }
      router.refresh();
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setSessionBusy(''); }
  }

  const s = strength(next);
  const labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Excellent'];
  const tone = s <= 1 ? 'on-weak' : s === 2 ? 'on-fair' : s === 3 ? 'on-good' : 'on-excellent';
  const pwField = (label, value, onChange, autoComplete, error) => (
    <Field label={label} error={error}>
      <div className="authx-pw">
        <input className="input" type={show ? 'text' : 'password'} autoComplete={autoComplete}
          value={value} aria-invalid={!!error || undefined} onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="authx-pw-btn" onClick={() => setShow(!show)}
          aria-label={show ? 'Hide passwords' : 'Show passwords'} aria-pressed={show}>
          <i className={show ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'} aria-hidden="true" />
        </button>
      </div>
    </Field>
  );
  return (
    <div className="acct-stack">
      <section className="card acct-reveal">
        <h2><i className="fa-solid fa-envelope-circle-check" aria-hidden="true" style={{ color: 'var(--gold-muted)', marginRight: 10 }} />Email verification</h2>
        {user.emailVerified
          ? <p style={{ lineHeight: 1.8 }}><VerifiedBadge verified /> <span className="muted">{user.email} is confirmed{user.emailVerifiedAt ? ` since ${fmtDate(user.emailVerifiedAt)}` : ''}.</span></p>
          : <>
              <p style={{ lineHeight: 1.8 }}><VerifiedBadge verified={false} /> <span className="muted">{user.email} has not been confirmed yet. Checkout unlocks once you enter the 6-digit code from your inbox.</span></p>
              <div className="flex gap" style={{ flexWrap: 'wrap' }}>
                <a className="btn btn-gold" href="/verify-email">Enter Verification Code</a>
                <ResendVerifyButton className="btn btn-ghost" label="Resend Code" />
              </div>
            </>}
      </section>

      <section className="card acct-reveal" id="change-password" aria-label="Change password">
        <h2><i className="fa-solid fa-key" aria-hidden="true" style={{ color: 'var(--gold-muted)', marginRight: 10 }} />Change password</h2>
        <p className="acct-muted" style={{ marginTop: 0 }}>
          Changing your password signs out every other device. This device stays signed in.
        </p>
        <form onSubmit={submit} noValidate>
          {pwField('Current password', cur, setCur, 'current-password', fe.cur)}
          <Field label="New password" error={fe.next}>
            <div className="authx-pw">
              <input className="input" type={show ? 'text' : 'password'} autoComplete="new-password"
                value={next} aria-invalid={!!fe.next || undefined} onChange={(e) => setNext(e.target.value)} />
              <button type="button" className="authx-pw-btn" onClick={() => setShow(!show)}
                aria-label={show ? 'Hide passwords' : 'Show passwords'} aria-pressed={show}>
                <i className={show ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'} aria-hidden="true" />
              </button>
            </div>
            {next ? (
              <div className="authx-strength" aria-live="polite">
                <div className="segs" aria-hidden="true">
                  {[0, 1, 2, 3].map((i) => <i key={i} className={i < s ? tone : undefined} />)}
                </div>
                <p>Password strength: <b>{labels[s]}</b></p>
              </div>
            ) : null}
          </Field>
          {pwField('Confirm new password', confirm, setConfirm, 'new-password', fe.confirm)}
          <button className="btn btn-gold" disabled={busy} aria-busy={busy}>
            {busy ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-shield-halved" aria-hidden="true" />}
            {busy ? 'Updating…' : 'Update Password'}
          </button>
        </form>
      </section>

      <section className="card acct-reveal">
        <h2><i className="fa-solid fa-laptop" aria-hidden="true" style={{ color: 'var(--gold-muted)', marginRight: 10 }} />Active sessions</h2>
        <div className="acct-session-row">
          <span className="ic" aria-hidden="true"><i className="fa-solid fa-laptop" /></span>
          <div style={{ flex: 1, minWidth: 220 }}>
            <strong style={{ color: 'var(--forest)' }}>This device — {session?.device || 'Web browser'}</strong>
            <span className="badge acct-badge-good" style={{ marginLeft: 8 }}>Current session</span>
            <p className="acct-muted acct-small" style={{ margin: '.45rem 0 0' }}>
              {session?.issuedAt ? <>Signed in {fmtDate(session.issuedAt)}</> : 'Signed in on this device'}
              {session?.expiresAt ? <> · Session expires {fmtDate(session.expiresAt)}</> : null}
              {session?.lastLoginAt ? <> · Last sign-in {fmtDate(session.lastLoginAt)}</> : null}
            </p>
          </div>
        </div>
        <p className="acct-muted" style={{ lineHeight: 1.75 }}>
          For your security we do not keep a list of your devices. If you have signed in
          anywhere else — or suspect someone else has — sign those sessions out below.
          They are invalidated immediately and must sign in again with your password.
        </p>
        <div className="acct-acts">
          <button type="button" className="btn btn-gold" disabled={!!sessionBusy}
            aria-busy={sessionBusy === 'revokeOthers'} onClick={() => revoke('revokeOthers')}>
            {sessionBusy === 'revokeOthers' ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-right-from-bracket" aria-hidden="true" />}
            {sessionBusy === 'revokeOthers' ? 'Signing out…' : 'Sign Out Other Devices'}
          </button>
          <button type="button" className="btn btn-danger" disabled={!!sessionBusy}
            aria-busy={sessionBusy === 'revokeAll'} onClick={() => revoke('revokeAll')}>
            {sessionBusy === 'revokeAll' ? 'Signing out…' : 'Sign Out All Devices'}
          </button>
        </div>
      </section>
    </div>
  );
}
