'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Store, Truck, Landmark, Mail, ShieldCheck, Globe, AtSign, Wrench, SlidersHorizontal, Check,
} from 'lucide-react';
import { api, act, Field, PageHead } from './ui';

/* Only fields that persist through PATCH /api/admin/settings are editable.
   Tax / online payment / notification providers have no persisted fields in
   the current schema, so those tabs state that honestly instead of faking. */
const TABS = [
  { key: 'store', title: 'Store & Contact', icon: Store, blurb: 'House identity and the contact details shown across the boutique.', fields: [
    ['name', 'Store name'], ['tagline', 'Tagline'], ['email', 'Contact email'], ['phone', 'Phone'],
    ['whatsapp', 'WhatsApp'], ['address', 'Address', 'textarea'], ['currency', 'Currency'],
  ] },
  { key: 'shipping', title: 'Shipping', icon: Truck, blurb: 'Delivery fees and the free-shipping threshold — the same values the Shipping module edits and checkout charges. Cash on delivery is always available at checkout.', fields: [
    ['standardFee', 'Standard fee (PKR)', 'number'], ['expressFee', 'Express fee (PKR)', 'number'],
    ['freeAbove', 'Free shipping above (PKR)', 'number'],
    ['deliveryNote', 'Delivery note', 'textarea'],
  ] },
  { key: 'payments', title: 'Tax & Payments', icon: Landmark, honest: 'payments' },
  { key: 'emailTemplates', title: 'Notifications & Email', icon: Mail, blurb: 'Templates used for order, welcome and password emails when an email provider is configured.', fields: [
    ['orderConfirmation', 'Order confirmation (HTML/text)', 'textarea'],
    ['orderStatus', 'Order status update', 'textarea'],
    ['welcome', 'Welcome email', 'textarea'],
    ['passwordReset', 'Password reset', 'textarea'],
    ['footer', 'Email footer', 'textarea'],
  ] },
  { key: 'security', title: 'Security', icon: ShieldCheck, honest: 'security' },
  { key: 'seo', title: 'SEO', icon: Globe, blurb: 'Default search and social-share metadata for the storefront.', fields: [
    ['title', 'Default title'], ['description', 'Default description', 'textarea'], ['ogImage', 'Share image URL'],
  ] },
  { key: 'social', title: 'Social', icon: AtSign, blurb: 'Public profiles linked from the boutique footer.', fields: [
    ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'],
  ] },
  { key: 'customizer', title: 'Watch Customizer', icon: SlidersHorizontal, blurb: 'Build Your Watch availability and starting price.', fields: [
    ['basePrice', 'Base price (PKR)', 'number'], ['enabled', 'Customizer enabled', 'checkbox'],
  ] },
  { key: 'maintenance', title: 'Maintenance', icon: Wrench, blurb: 'Temporarily close the storefront while the atelier refines it. Admin stays reachable.', fields: [
    ['enabled', 'Maintenance mode on', 'checkbox'], ['message', 'Message shown to visitors', 'textarea'],
  ] },
];

function SectionForm({ section, initial }) {
  const [value, setValue] = useState(() => ({ ...(initial || {}) }));
  const [saved, setSaved] = useState(() => JSON.stringify(initial || {}));
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(value) !== saved;

  async function save(e) {
    e.preventDefault();
    const payload = { ...value };
    for (const [k, , type] of section.fields) {
      if (type === 'number' && payload[k] !== '' && payload[k] != null) payload[k] = Number(payload[k]);
    }
    const r = await act(setBusy,
      () => api('/api/admin/settings', { method: 'PATCH', body: { key: section.key, value: payload } }),
      `${section.title} settings saved`);
    if (r) { setValue(payload); setSaved(JSON.stringify(payload)); }
  }
  return (
    <form className="card" onSubmit={save}>
      <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h3 style={{ margin: '0 0 4px' }}>{section.title}</h3>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>{section.blurb}</p>
        </div>
        {dirty && <span className="adm-dirty"><i />Unsaved changes</span>}
      </div>
      <div className="form-grid" style={{ marginTop: 20 }}>
        {section.fields.map(([k, label, type]) => (type === 'checkbox' ? (
          <label key={k} className="check" style={{ display: 'flex', gap: 10, alignItems: 'center', paddingTop: 22 }}>
            <input type="checkbox" checked={!!value[k]} onChange={(e) => setValue({ ...value, [k]: e.target.checked })} /> {label}
          </label>
        ) : (
          <Field key={k} label={label}>
            {type === 'textarea'
              ? <textarea className="textarea" rows={3} value={value[k] ?? ''} onChange={(e) => setValue({ ...value, [k]: e.target.value })} />
              : <input className="input" type={type === 'number' ? 'number' : 'text'} value={value[k] ?? ''} onChange={(e) => setValue({ ...value, [k]: e.target.value })} />}
          </Field>
        )))}
      </div>
      <button type="submit" className="btn btn-gold" disabled={busy || !dirty} style={{ marginTop: 8 }}>
        {busy ? <><span className="adm-spin" /> Saving…</> : <><Check size={16} /> Save {section.title.toLowerCase()}</>}
      </button>
    </form>
  );
}

function HonestPanel({ kind }) {
  if (kind === 'payments') {
    return (
      <div className="card" style={{ display: 'grid', gap: 16 }}>
        <div>
          <h3 style={{ margin: '0 0 4px' }}>Tax & Payments</h3>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>What is actually wired today — nothing here is decorative.</p>
        </div>
        <div className="adm-honest">
          <h4>Cash on delivery <span className="badge badge-green" style={{ marginLeft: 8 }}>active route</span></h4>
          <p className="muted" style={{ margin: 0 }}>
            COD is the live payment route and is always available at checkout. Delivery fees persist under the{' '}
            <a href="#shipping" className="gold">Shipping tab</a>; collected and pending COD amounts are tracked in{' '}
            <Link href="/admin/payments" className="gold">Payments</Link>.
          </p>
        </div>
        <div className="adm-honest">
          <h4>Online payments <span className="badge badge-gold" style={{ marginLeft: 8 }}>not configured</span></h4>
          <p className="muted" style={{ margin: 0 }}>
            No online payment provider is configured, so there are no gateway fields to edit here.
            Provider status is reported on the <Link href="/admin/security" className="gold">Admin Profile</Link> page.
          </p>
        </div>
        <div className="adm-honest">
          <h4>Tax <span className="badge badge-gold" style={{ marginLeft: 8 }}>no tax fields</span></h4>
          <p className="muted" style={{ margin: 0 }}>
            The current settings schema has no persisted tax rate, so no tax control is shown rather than
            presenting one that would not save. Product prices are used exactly as entered.
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="card" style={{ display: 'grid', gap: 16 }}>
      <div>
        <h3 style={{ margin: '0 0 4px' }}>Security</h3>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>Sessions, integrations and backups live in one place.</p>
      </div>
      <div className="adm-honest">
        <h4>Admin Profile</h4>
        <p className="muted" style={{ margin: '0 0 14px' }}>
          Your session, role, integration status (email, Cloudinary, online payments and Google sign-in —
          each shown as configured or honestly not configured) and the backup export.
        </p>
        <Link href="/admin/security" className="btn btn-gold btn-sm">Open Admin Profile</Link>
      </div>
      <div className="adm-honest">
        <h4>Staff access</h4>
        <p className="muted" style={{ margin: '0 0 14px' }}>
          Roles and permissions are enforced server-side per module. Manage who holds which role under Staff Management.
        </p>
        <Link href="/admin/staff" className="btn btn-ghost btn-sm">Manage staff</Link>
      </div>
    </div>
  );
}

export default function SettingsClient({ settings }) {
  const [active, setActive] = useState('store');
  useEffect(() => {
    const fromHash = () => {
      const key = window.location.hash.replace('#', '');
      if (TABS.some((t) => t.key === key)) setActive(key);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, []);
  const section = TABS.find((t) => t.key === active) || TABS[0];

  return (
    <div>
      <PageHead eyebrow="System" title="Settings"
        sub="Each section saves independently to the store settings — the gold dot marks unsaved changes." />
      <div className="adm-settings">
        <nav className="adm-settings-nav" aria-label="Settings sections">
          {TABS.map(({ key, title, icon: Icon }) => (
            <button key={key} type="button" className={key === active ? 'active' : ''}
              aria-current={key === active ? 'true' : undefined}
              onClick={() => { setActive(key); window.history.replaceState(null, '', `#${key}`); }}>
              <Icon size={17} /> {title}
            </button>
          ))}
        </nav>
        {section.honest
          ? <HonestPanel kind={section.honest} />
          : <SectionForm key={section.key} section={section} initial={settings?.[section.key]} />}
      </div>
    </div>
  );
}
