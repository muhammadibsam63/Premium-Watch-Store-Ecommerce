'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import gsap from 'gsap';
import { Field, api, post, toast, phoneOk, emailOk } from '@/components/checkout/ui.js';
import { VerifiedBadge, ResendVerifyButton } from '@/components/VerifyActions.js';

/* My Profile: first/last/display name, phone, date of birth (optional),
   profile picture (URL — direct upload is reported honestly when Cloudinary
   is not configured), and a secure email change: the new address must pass
   the same real-email checks as signup and prove control with a 6-digit
   code emailed to it before the account address moves. */
export default function ProfileForm({ user, uploadConfigured = false, memberSince }) {
  const router = useRouter();
  const parts = (user.name || '').trim().split(/\s+/).filter(Boolean);
  const [firstName, setFirstName] = useState(user.firstName || parts[0] || '');
  const [lastName, setLastName] = useState(user.lastName || parts.slice(1).join(' ') || '');
  const [displayName, setDisplayName] = useState(user.displayName || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [dateOfBirth, setDateOfBirth] = useState(user.dateOfBirth || '');
  const [gender, setGender] = useState(user.gender || '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');
  const [marketingConsent, setMarketing] = useState(!!user.marketingConsent);
  const [busy, setBusy] = useState(false);
  const [fe, setFe] = useState({});
  const shownName = displayName.trim() || [firstName, lastName].filter(Boolean).join(' ') || user.name || '';
  const initial = (shownName || 'A').trim().charAt(0).toUpperCase() || 'A';
  const previewOk = /^https:\/\/[^\s]+$/i.test(avatarUrl.trim());
  const saved = {
    firstName: user.firstName || parts[0] || '', lastName: user.lastName || parts.slice(1).join(' ') || '',
    displayName: user.displayName || '', phone: user.phone || '',
    dateOfBirth: user.dateOfBirth || '', gender: user.gender || '',
    avatarUrl: user.avatarUrl || '', marketingConsent: !!user.marketingConsent,
  };
  const dirty = firstName !== saved.firstName || lastName !== saved.lastName
    || displayName !== saved.displayName || phone !== saved.phone
    || dateOfBirth !== saved.dateOfBirth || gender !== saved.gender
    || avatarUrl !== saved.avatarUrl || marketingConsent !== saved.marketingConsent;
  function cancelChanges() {
    setFirstName(saved.firstName); setLastName(saved.lastName); setDisplayName(saved.displayName);
    setPhone(saved.phone); setDateOfBirth(saved.dateOfBirth); setGender(saved.gender);
    setAvatarUrl(saved.avatarUrl); setMarketing(saved.marketingConsent); setFe({});
    toast('Changes discarded.');
  }
  const today = new Date().toISOString().slice(0, 10);

  async function submit(e) {
    e.preventDefault();
    const f = {};
    if (!firstName.trim()) f.firstName = 'Enter your first name.';
    if (phone && !phoneOk(phone)) f.phone = 'Enter a valid phone number.';
    if (dateOfBirth && dateOfBirth > today) f.dateOfBirth = 'Date of birth cannot be in the future.';
    if (avatarUrl.trim() && !previewOk) f.avatarUrl = 'Profile picture must be an https image URL.';
    setFe(f);
    if (Object.keys(f).length) return;
    setBusy(true);
    try {
      await api('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          firstName: firstName.trim(), lastName: lastName.trim(),
          displayName: displayName.trim(), phone: phone.trim(),
          dateOfBirth, gender, avatarUrl: avatarUrl.trim(), marketingConsent,
        }),
      });
      toast('Profile saved.');
      router.refresh();
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setBusy(false); }
  }

  return (
    <div className="acct-stack" style={{ maxWidth: 720 }}>
      <form onSubmit={submit} noValidate className="card acct-reveal">
        <div className="acct-avatar-edit">
          {previewOk
            ? <img className="acct-avatar" src={avatarUrl.trim()} alt="Profile picture preview" decoding="async" />
            : <div className="acct-monogram" aria-hidden="true">{initial}</div>}
          <div style={{ flex: 1, minWidth: 230 }}>
            <p className="acct-profile-name">{shownName || 'Your name'}</p>
            <p className="acct-muted acct-small" style={{ margin: '0 0 .8rem' }}>
              {user.email}{memberSince ? ` · Member since ${memberSince}` : ''}
            </p>
            <Field label="Profile picture URL" error={fe.avatarUrl} htmlFor="profile-avatar"
              hint={uploadConfigured
                ? 'Paste an https image URL. It appears in your account sidebar and overview.'
                : 'Direct photo upload is not configured on this store yet — paste an https image URL instead and it will appear across your account.'}>
              <input id="profile-avatar" className="input" type="url" inputMode="url" value={avatarUrl}
                aria-invalid={!!fe.avatarUrl || undefined}
                onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://…/your-photo.jpg" />
            </Field>
            {avatarUrl !== saved.avatarUrl ? (
              <p className="acct-muted acct-small" role="status" style={{ margin: '.5rem 0 0' }}>
                <i className="fa-regular fa-eye" aria-hidden="true" /> Preview only — press Save Changes to apply, or cancel to keep your current picture.
              </p>
            ) : null}
            <span className="acct-acts" style={{ marginTop: '.5rem' }}>
              {avatarUrl ? (
                <button type="button" className="gold-link"
                  style={{ background: 'none', border: 0, cursor: 'pointer', font: 'inherit', padding: 0 }}
                  onClick={() => setAvatarUrl('')}>Remove picture</button>
              ) : null}
              {avatarUrl !== saved.avatarUrl ? (
                <button type="button" className="gold-link"
                  style={{ background: 'none', border: 0, cursor: 'pointer', font: 'inherit', padding: 0 }}
                  onClick={() => setAvatarUrl(saved.avatarUrl)}>Cancel picture change</button>
              ) : null}
            </span>
          </div>
        </div>

        <div className="acct-form-grid">
          <Field label="First name" error={fe.firstName} htmlFor="profile-first">
            <input id="profile-first" className="input" autoComplete="given-name" value={firstName}
              aria-invalid={!!fe.firstName || undefined} onChange={(e) => setFirstName(e.target.value)} />
          </Field>
          <Field label="Last name" htmlFor="profile-last">
            <input id="profile-last" className="input" autoComplete="family-name" value={lastName}
              onChange={(e) => setLastName(e.target.value)} />
          </Field>
          <Field label="Display name (optional)" htmlFor="profile-display"
            hint="Shown across your account. Leave blank to use your first and last name.">
            <input id="profile-display" className="input" autoComplete="nickname" value={displayName}
              onChange={(e) => setDisplayName(e.target.value)} placeholder={shownName} />
          </Field>
          <Field label="Phone" error={fe.phone} htmlFor="profile-phone">
            <input id="profile-phone" className="input" type="tel" autoComplete="tel" value={phone}
              aria-invalid={!!fe.phone || undefined} onChange={(e) => setPhone(e.target.value)}
              placeholder="+92 3XX XXXXXXX" />
          </Field>
          <Field label="Date of birth (optional)" error={fe.dateOfBirth} htmlFor="profile-dob">
            <input id="profile-dob" className="input" type="date" autoComplete="bday" value={dateOfBirth}
              max={today} aria-invalid={!!fe.dateOfBirth || undefined}
              onChange={(e) => setDateOfBirth(e.target.value)} />
          </Field>
          <Field label="Gender (optional)" htmlFor="profile-gender"
            hint="Only used to personalise your account. Leave blank if you prefer.">
            <select id="profile-gender" className="select" autoComplete="sex" value={gender}
              onChange={(e) => setGender(e.target.value)}>
              <option value="">Prefer not to add</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
              <option value="prefer_not_to_say">Prefer not to say</option>
            </select>
          </Field>
        </div>

        <label className="authx-check" style={{ margin: '4px 0 22px' }}>
          <input type="checkbox" checked={marketingConsent} onChange={(e) => setMarketing(e.target.checked)} />
          <span className="muted">Email me about new collections, private previews and offers.</span>
        </label>
        <div className="acct-acts">
          <button className="btn btn-gold" disabled={busy || !dirty} aria-busy={busy}>
            {busy ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-floppy-disk" aria-hidden="true" />}
            {busy ? 'Saving…' : 'Save Changes'}
          </button>
          {dirty ? (
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={cancelChanges}>
              <i className="fa-solid fa-rotate-left" aria-hidden="true" /> Cancel Changes
            </button>
          ) : null}
        </div>
      </form>

      <EmailChange user={user} memberSince={memberSince} />

      <BillingInfo />

      <section className="card acct-reveal">
        <h2>Delivery &amp; security</h2>
        <div className="acct-acts">
          <a className="btn btn-ghost" href="/account/addresses">
            <i className="fa-solid fa-location-dot" aria-hidden="true" /> My Addresses
          </a>
          <a className="btn btn-ghost" href="/account/security#change-password">
            <i className="fa-solid fa-key" aria-hidden="true" /> Change Password
          </a>
          <a className="btn btn-ghost" href="/account/settings">
            <i className="fa-solid fa-gear" aria-hidden="true" /> Settings
          </a>
        </div>
      </section>
    </div>
  );
}

/* Billing information: default billing address (ownership enforced by the
   addresses API) + honest payment note — orders are Cash on Delivery; no
   card is stored or charged online. */
function BillingInfo() {
  const [state, setState] = useState({ loading: true, billing: null, error: '' });
  useEffect(() => {
    let live = true;
    api('/api/account/addresses')
      .then((d) => {
        if (!live) return;
        const list = (d.addresses || []).filter((a) => a.type === 'billing');
        setState({ loading: false, billing: list.find((a) => a.isDefault) || list[0] || null, error: '' });
      })
      .catch((ex) => { if (live) setState({ loading: false, billing: null, error: ex.message }); });
    return () => { live = false; };
  }, []);
  const b = state.billing;
  return (
    <section className="card acct-reveal" aria-label="Billing information">
      <h2><i className="fa-solid fa-file-invoice" aria-hidden="true" style={{ color: 'var(--gold-muted)', marginRight: 10 }} />Billing information</h2>
      {state.loading ? <p className="acct-muted" role="status">Loading your billing address…</p>
        : state.error ? <p className="field-error" role="alert">{state.error}</p>
        : b ? (
          <p className="acct-addr" style={{ marginTop: 0 }}>
            <strong>{b.fullName}</strong>{b.isDefault ? <> <span className="badge badge-gold">Default billing</span></> : null}
            {b.phone ? ` · ${b.phone}` : ''}<br />
            {b.line1}{b.line2 ? `, ${b.line2}` : ''}{b.area ? `, ${b.area}` : ''}<br />
            {b.city}{b.province ? `, ${b.province}` : ''}{b.postalCode ? ` ${b.postalCode}` : ''}<br />
            {b.country || 'Pakistan'}
          </p>
        ) : (
          <p className="acct-muted" style={{ marginTop: 0 }}>
            No billing address saved yet. Add one and it will be ready for invoices and future orders.
          </p>
        )}
      <p className="acct-muted acct-small">
        <i className="fa-solid fa-money-bill-wave" aria-hidden="true" /> Payment is Cash on Delivery —
        you pay when your watch arrives. No card details are stored on your account.
      </p>
      <div className="acct-acts">
        <a className="btn btn-ghost" href="/account/addresses">
          <i className="fa-solid fa-location-dot" aria-hidden="true" /> {b ? 'Manage Billing Address' : 'Add Billing Address'}
        </a>
        <a className="btn btn-ghost" href="/account/payment-history">
          <i className="fa-solid fa-receipt" aria-hidden="true" /> Payment History
        </a>
      </div>
    </section>
  );
}

/* Email address + secure change flow. The code panel only appears after the
   server confirms the confirmation email was accepted for delivery. */
function EmailChange({ user, memberSince }) {
  const router = useRouter();
  const [currentEmail, setCurrentEmail] = useState(user.email);
  const [open, setOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pendingEmail, setPendingEmail] = useState(user.pendingEmail || '');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [fe, setFe] = useState({});
  const [cooldown, setCooldown] = useState(0);
  const panelRef = useRef(null);

  useEffect(() => {
    if (!cooldown) return undefined;
    const t = setInterval(() => setCooldown((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown > 0]);

  useEffect(() => {
    if (open && panelRef.current
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      gsap.fromTo(panelRef.current, { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.55, ease: 'power3.out', clearProps: 'transform' });
    }
  }, [open, pendingEmail]);

  async function request(e) {
    e.preventDefault();
    const f = {};
    if (!emailOk(newEmail)) f.email = 'Enter a valid email address.';
    else if (newEmail.trim().toLowerCase() === currentEmail.toLowerCase()) f.email = 'That is already your account email address.';
    if (!password) f.currentPassword = 'Enter your current password to confirm this change.';
    setFe(f);
    if (Object.keys(f).length) return;
    setBusy('request');
    try {
      const d = await post('/api/account/email-change', {
        action: 'request', email: newEmail.trim(), currentPassword: password,
      });
      setPendingEmail(d.pendingEmail || newEmail.trim());
      setCooldown(d.cooldownSeconds || 60);
      setPassword('');
      toast(d.message || 'Confirmation code sent.');
    } catch (ex) {
      if (ex.data?.field) setFe((s) => ({ ...s, [ex.data.field]: ex.message }));
      if (ex.data?.retryAfter) setCooldown(ex.data.retryAfter);
      toast(ex.message, 'error');
    } finally { setBusy(''); }
  }

  async function verify(e) {
    e.preventDefault();
    if (code.replace(/\D/g, '').length !== 6) { setFe({ code: 'Enter the 6-digit code from your new inbox.' }); return; }
    setFe({});
    setBusy('verify');
    try {
      const d = await post('/api/account/email-change', { action: 'verify', code: code.replace(/\D/g, '') });
      setCurrentEmail(d.email);
      setPendingEmail(''); setNewEmail(''); setCode(''); setOpen(false);
      toast(d.message || 'Email address updated.');
      router.refresh();
    } catch (ex) { setFe({ code: ex.message }); toast(ex.message, 'error'); }
    finally { setBusy(''); }
  }

  async function resend() {
    setBusy('resend');
    try {
      const d = await post('/api/account/email-change', { action: 'resend' });
      setCooldown(d.cooldownSeconds || 60);
      toast(d.message || 'A new code is on its way.');
    } catch (ex) {
      if (ex.data?.retryAfter) setCooldown(ex.data.retryAfter);
      toast(ex.message, 'error');
    } finally { setBusy(''); }
  }

  async function cancel() {
    setBusy('cancel');
    try {
      const d = await post('/api/account/email-change', { action: 'cancel' });
      setPendingEmail(''); setCode(''); setOpen(false);
      toast(d.message || 'Email change cancelled.');
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setBusy(''); }
  }

  return (
    <section className="card acct-reveal" aria-label="Email address">
      <h2>Email address</h2>
      <div className="acct-email-row">
        <span className="acct-email-ic" aria-hidden="true"><i className="fa-regular fa-envelope" /></span>
        <span className="grow">
          <b>{currentEmail}</b>
          <span className="acct-muted acct-small" style={{ display: 'block' }}>
            {user.emailVerified
              ? `Verified${memberSince ? ` · Member since ${memberSince}` : ''}`
              : 'Not verified yet — checkout unlocks once you confirm it.'}
          </span>
        </span>
        <VerifiedBadge verified={!!user.emailVerified} />
      </div>
      {!user.emailVerified ? (
        <span className="acct-acts" style={{ marginTop: '.9rem' }}>
          <a className="btn btn-gold" href="/verify-email">Enter Verification Code</a>
          <ResendVerifyButton className="btn btn-ghost" label="Resend Code" />
        </span>
      ) : null}

      {pendingEmail && !open ? (
        <p className="authx-notice" role="status" style={{ marginTop: '1rem' }}>
          <i className="fa-solid fa-envelope-open-text" aria-hidden="true" />
          <span>A change to <strong>{pendingEmail}</strong> is awaiting its confirmation code.</span>
          <button type="button" className="gold-link" style={{ background: 'none', border: 0, cursor: 'pointer', font: 'inherit', padding: 0 }}
            onClick={() => setOpen(true)}>Enter code</button>
        </p>
      ) : null}

      {!open ? (
        <div className="acct-acts" style={{ marginTop: '1.1rem' }}>
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(true)}>
            <i className="fa-solid fa-pen" aria-hidden="true" /> Change Email Address
          </button>
        </div>
      ) : (
        <div ref={panelRef} className="acct-email-change">
          {!pendingEmail ? (
            <form onSubmit={request} noValidate>
              <p className="acct-muted acct-small" style={{ marginTop: 0 }}>
                We will email a 6-digit confirmation code to the new address. Your account
                only moves once you enter it, and other devices will be signed out.
              </p>
              <Field label="New email address" error={fe.email} htmlFor="profile-new-email">
                <input id="profile-new-email" className="input" type="email" autoComplete="email"
                  value={newEmail} aria-invalid={!!fe.email || undefined}
                  onChange={(e) => { setNewEmail(e.target.value); if (fe.email) setFe((s) => ({ ...s, email: '' })); }}
                  placeholder="you@example.com" />
              </Field>
              <Field label="Current password" error={fe.currentPassword} htmlFor="profile-email-pw">
                <div className="authx-pw">
                  <input id="profile-email-pw" className="input" type={showPw ? 'text' : 'password'}
                    autoComplete="current-password" value={password}
                    aria-invalid={!!fe.currentPassword || undefined}
                    onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
                  <button type="button" className="authx-pw-btn" onClick={() => setShowPw(!showPw)}
                    aria-label={showPw ? 'Hide password' : 'Show password'} aria-pressed={showPw}>
                    <i className={showPw ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'} aria-hidden="true" />
                  </button>
                </div>
              </Field>
              <div className="acct-acts">
                <button className="btn btn-gold" disabled={!!busy} aria-busy={busy === 'request'}>
                  {busy === 'request' ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-regular fa-paper-plane" aria-hidden="true" />}
                  {busy === 'request' ? 'Sending code…' : 'Send Confirmation Code'}
                </button>
                <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => setOpen(false)}>Cancel</button>
              </div>
            </form>
          ) : (
            <form onSubmit={verify} noValidate>
              <p className="acct-muted acct-small" style={{ marginTop: 0 }} role="status">
                Enter the 6-digit code sent to <strong>{pendingEmail}</strong>. It expires in 10 minutes.
              </p>
              <Field label="Confirmation code" error={fe.code} htmlFor="profile-email-code">
                <input id="profile-email-code" className="input acct-code-input" inputMode="numeric"
                  autoComplete="one-time-code" maxLength={6} value={code}
                  aria-invalid={!!fe.code || undefined}
                  onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); if (fe.code) setFe({}); }}
                  placeholder="••••••" />
              </Field>
              <div className="acct-acts">
                <button className="btn btn-gold" disabled={!!busy || code.length !== 6} aria-busy={busy === 'verify'}>
                  {busy === 'verify' ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-check" aria-hidden="true" />}
                  {busy === 'verify' ? 'Confirming…' : 'Confirm New Email'}
                </button>
                <button type="button" className="btn btn-ghost" disabled={!!busy || cooldown > 0} onClick={resend}>
                  {cooldown > 0 ? `Resend in ${cooldown}s` : busy === 'resend' ? 'Sending…' : 'Resend Code'}
                </button>
                <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={cancel}>
                  {busy === 'cancel' ? 'Cancelling…' : 'Cancel Change'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  );
}
