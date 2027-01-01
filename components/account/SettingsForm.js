'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Field, api, toast } from '@/components/checkout/ui.js';
import ApiDownloadLink from '@/components/ApiDownloadLink.js';

const TOGGLES = [
  ['orderUpdates', 'Order updates', 'Confirmation and status changes for orders you place.'],
  ['shippingUpdates', 'Shipping updates', 'Dispatch, tracking number and delivery alerts.'],
  ['paymentAlerts', 'Payment alerts', 'Cash-on-delivery collection, refunds and payment issues.'],
  ['accountAlerts', 'Account & security alerts', 'Password changes, sign-outs and verification notices.'],
  ['marketingEmails', 'Collections & private previews', 'New collections, limited editions and offers by email.'],
];

/* Account settings: notification preferences, marketing consent and account
   preferences — persisted on the user record via /api/account/settings.
   The marketing toggle mirrors marketingConsent, which campaign sends check. */
export default function SettingsForm({ initial }) {
  const router = useRouter();
  const [settings, setSettings] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  const setToggle = (key) => (e) => {
    setSettings((s) => ({ ...s, notifications: { ...s.notifications, [key]: e.target.checked } }));
    setDirty(true);
  };
  const setField = (key) => (e) => {
    setSettings((s) => ({ ...s, [key]: e.target.value }));
    setDirty(true);
  };

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await api('/api/account/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          notifications: settings.notifications,
          language: settings.language,
          currency: settings.currency,
        }),
      });
      setSettings(d.settings);
      setDirty(false);
      toast('Settings saved.');
      router.refresh();
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={save} noValidate className="acct-stack" style={{ maxWidth: 760 }}>
      <section className="card acct-reveal">
        <h2><i className="fa-regular fa-bell" aria-hidden="true" style={{ color: 'var(--gold-muted)', marginRight: 10 }} />Notifications</h2>
        <p className="acct-muted" style={{ marginTop: 0 }}>
          Choose what the atelier sends you. Your in-account notification history is always kept under Notifications.
        </p>
        {TOGGLES.map(([key, label, hint]) => (
          <div key={key} className="acct-toggle-row">
            <div>
              <b id={`set-${key}-label`}>{label}</b>
              <span>{hint}</span>
            </div>
            <label className="acct-switch">
              <input type="checkbox" checked={!!settings.notifications[key]} disabled={busy}
                aria-labelledby={`set-${key}-label`} onChange={setToggle(key)} />
              <i aria-hidden="true" />
            </label>
          </div>
        ))}
      </section>

      <section className="card acct-reveal">
        <h2><i className="fa-solid fa-globe" aria-hidden="true" style={{ color: 'var(--gold-muted)', marginRight: 10 }} />Account preferences</h2>
        <div className="acct-form-grid">
          <Field label="Preferred language" htmlFor="set-language"
            hint="Used for atelier messages where available.">
            <select id="set-language" className="input" value={settings.language} disabled={busy} onChange={setField('language')}>
              <option value="en">English</option>
              <option value="ur">Urdu (اردو)</option>
            </select>
          </Field>
          <Field label="Currency" htmlFor="set-currency"
            hint="AUREVÉ prices and Cash on Delivery are in Pakistani Rupees.">
            <select id="set-currency" className="input" value={settings.currency} disabled={busy} onChange={setField('currency')}>
              <option value="PKR">PKR — Pakistani Rupee</option>
            </select>
          </Field>
        </div>
        <button className="btn btn-gold" disabled={busy || !dirty} aria-busy={busy}>
          {busy ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-floppy-disk" aria-hidden="true" />}
          {busy ? 'Saving…' : dirty ? 'Save Settings' : 'Settings Saved'}
        </button>
      </section>

      <section className="card acct-reveal">
        <h2><i className="fa-solid fa-user-gear" aria-hidden="true" style={{ color: 'var(--gold-muted)', marginRight: 10 }} />Your account</h2>
        <div className="acct-acts">
          <a className="btn btn-ghost" href="/account/profile">My Profile</a>
          <a className="btn btn-ghost" href="/account/addresses">My Addresses</a>
          <a className="btn btn-ghost" href="/account/security">Security Settings</a>
          <ApiDownloadLink className="btn btn-ghost" path="/api/account/export" filename="aureve-my-data.json">
            <i className="fa-solid fa-download" aria-hidden="true" /> Download My Data
          </ApiDownloadLink>
        </div>
        <p className="acct-muted acct-small" style={{ marginBottom: 0 }}>
          The download contains your profile, orders, addresses, reviews, saved configurations and support requests as JSON.
        </p>
      </section>
    </form>
  );
}
