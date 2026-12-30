'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Field, api, toast, phoneOk } from '@/components/checkout/ui.js';
import { VerifiedBadge, ResendVerifyButton } from '@/components/VerifyActions.js';

/* My Profile: name, phone, profile picture (URL — direct upload is reported
   honestly when Cloudinary is not configured), email status and shortcuts to
   addresses / password / security. */
export default function ProfileForm({ user, uploadConfigured = false, memberSince }) {
  const router = useRouter();
  const [name, setName] = useState(user.name || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '');
  const [marketingConsent, setMarketing] = useState(!!user.marketingConsent);
  const [busy, setBusy] = useState(false);
  const [fe, setFe] = useState({});
  const initial = (name || user.name || 'A').trim().charAt(0).toUpperCase() || 'A';
  const previewOk = /^https:\/\/[^\s]+$/i.test(avatarUrl.trim());

  async function submit(e) {
    e.preventDefault();
    const f = {};
    if (name.trim().length < 2) f.name = 'Enter your full name.';
    if (phone && !phoneOk(phone)) f.phone = 'Enter a valid phone number.';
    if (avatarUrl.trim() && !previewOk) f.avatarUrl = 'Profile picture must be an https image URL.';
    setFe(f);
    if (Object.keys(f).length) return;
    setBusy(true);
    try {
      await api('/api/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim(), phone: phone.trim(), avatarUrl: avatarUrl.trim(), marketingConsent }),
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
            ? <img className="acct-avatar" src={avatarUrl.trim()} alt="Profile picture preview" />
            : <div className="acct-monogram" aria-hidden="true">{initial}</div>}
          <div style={{ flex: 1, minWidth: 230 }}>
            <Field label="Profile picture URL" error={fe.avatarUrl} htmlFor="profile-avatar"
              hint={uploadConfigured
                ? 'Paste an https image URL. It appears in your account sidebar and overview.'
                : 'Direct photo upload is not configured on this store yet — paste an https image URL instead and it will appear across your account.'}>
              <input id="profile-avatar" className="input" type="url" inputMode="url" value={avatarUrl}
                aria-invalid={!!fe.avatarUrl || undefined}
                onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://…/your-photo.jpg" />
            </Field>
            {avatarUrl ? (
              <button type="button" className="gold-link"
                style={{ background: 'none', border: 0, cursor: 'pointer', font: 'inherit', padding: 0 }}
                onClick={() => setAvatarUrl('')}>Remove picture</button>
            ) : null}
          </div>
        </div>

        <div className="acct-form-grid">
          <Field label="Full name" error={fe.name} htmlFor="profile-name">
            <input id="profile-name" className="input" autoComplete="name" value={name}
              aria-invalid={!!fe.name || undefined} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Phone" error={fe.phone} htmlFor="profile-phone">
            <input id="profile-phone" className="input" type="tel" autoComplete="tel" value={phone}
              aria-invalid={!!fe.phone || undefined} onChange={(e) => setPhone(e.target.value)}
              placeholder="+92 3XX XXXXXXX" />
          </Field>
        </div>

        <Field label="Email address" htmlFor="profile-email"
          hint="Email cannot be changed here. Contact the Support Center if you need to update it.">
          <input id="profile-email" className="input" type="email" value={user.email} disabled readOnly />
        </Field>
        <p style={{ margin: '0 0 1.1rem' }}>
          <VerifiedBadge verified={!!user.emailVerified} />{' '}
          <span className="acct-muted acct-small">
            {user.emailVerified
              ? `Email verified${memberSince ? ` · Member since ${memberSince}` : ''}`
              : 'Email not verified yet — checkout unlocks once you confirm it.'}
          </span>
          {!user.emailVerified ? (
            <span className="acct-acts" style={{ marginTop: '.7rem' }}>
              <a className="btn btn-gold" href="/verify-email">Enter Verification Code</a>
              <ResendVerifyButton className="btn btn-ghost" label="Resend Code" />
            </span>
          ) : null}
        </p>

        <label className="authx-check" style={{ margin: '4px 0 22px' }}>
          <input type="checkbox" checked={marketingConsent} onChange={(e) => setMarketing(e.target.checked)} />
          <span className="muted">Email me about new collections, private previews and offers.</span>
        </label>
        <button className="btn btn-gold" disabled={busy} aria-busy={busy}>
          {busy ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-floppy-disk" aria-hidden="true" />}
          {busy ? 'Saving…' : 'Save Changes'}
        </button>
      </form>

      <section className="card acct-reveal">
        <h2>Delivery &amp; security</h2>
        <div className="acct-acts">
          <a className="btn btn-ghost" href="/account/addresses">
            <i className="fa-solid fa-location-dot" aria-hidden="true" /> My Addresses
          </a>
          <a className="btn btn-ghost" href="/account/security">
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
