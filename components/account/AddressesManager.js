'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Field, api, toast, phoneOk } from '@/components/checkout/ui.js';

const EMPTY = { label: 'Home', type: 'shipping', fullName: '', phone: '', line1: '', line2: '', area: '', city: '', province: '', postalCode: '', isDefault: false };
const typeOf = (a) => (a?.type === 'billing' ? 'billing' : 'shipping');
const PROVINCES = ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Islamabad Capital Territory', 'Gilgit-Baltistan', 'Azad Jammu & Kashmir'];

export default function AddressesManager({ initial = [] }) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [form, setForm] = useState(null); // null = closed
  const [busy, setBusy] = useState(false); const [fe, setFe] = useState({});
  const [filter, setFilter] = useState('all');
  const set = (k) => (e) => setForm((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function refresh() {
    try { const d = await api('/api/account/addresses'); setList(d.addresses || d.items || []); }
    catch { router.refresh(); }
  }
  async function submit(e) {
    e.preventDefault();
    const f = {};
    if (!form.fullName.trim()) f.fullName = 'Enter the recipient name.';
    if (form.phone && !phoneOk(form.phone)) f.phone = 'Enter a valid phone number.';
    if (!form.line1.trim()) f.line1 = 'Enter the street address.';
    if (!form.city.trim()) f.city = 'Enter the city.';
    if (!form.province) f.province = 'Select a province.';
    setFe(f); if (Object.keys(f).length) return;
    setBusy(true);
    try {
      const payload = { label: form.label, type: typeOf(form), fullName: form.fullName, phone: form.phone,
        line1: form.line1, line2: form.line2 || '', area: form.area || '', city: form.city,
        province: form.province, postalCode: form.postalCode || '', isDefault: !!form.isDefault };
      if (form._id) await api('/api/account/addresses', { method: 'PATCH', body: JSON.stringify({ id: form._id, ...payload }) });
      else await api('/api/account/addresses', { method: 'POST', body: JSON.stringify(payload) });
      toast(form._id ? 'Address updated.' : 'Address added.');
      setForm(null); await refresh(); router.refresh();
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setBusy(false); }
  }
  async function remove(a) {
    if (!window.confirm(`Delete the "${a.label || 'address'}" address?`)) return;
    setBusy(true);
    try {
      await api(`/api/account/addresses?id=${encodeURIComponent(a._id)}`, { method: 'DELETE', body: JSON.stringify({ id: a._id }) });
      toast('Address deleted.'); await refresh(); router.refresh();
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setBusy(false); }
  }
  async function makeDefault(a) {
    setBusy(true);
    try {
      await api('/api/account/addresses', { method: 'PATCH', body: JSON.stringify({ id: a._id, isDefault: true }) });
      toast(`Default ${typeOf(a)} address updated.`); await refresh(); router.refresh();
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setBusy(false); }
  }

  return (
    <div>
      {!form ? (
        <button className="btn btn-gold acct-reveal" onClick={() => { setForm({ ...EMPTY, isDefault: list.length === 0 }); setFe({}); }}>
          <i className="fa-solid fa-plus" aria-hidden="true" /> Add Address
        </button>
      ) : null}
      {form ? (
        <form onSubmit={submit} noValidate className="card acct-reveal" style={{ margin: '16px 0', maxWidth: 680 }}>
          <h2 className="h-serif" style={{ marginTop: 0 }}>{form._id ? 'Edit address' : 'New address'}</h2>
          <div className="acct-form-grid">
            <Field label="Label"><input className="input" value={form.label} onChange={set('label')} placeholder="Home, Office…" /></Field>
            <Field label="Address type">
              <select className="select" value={typeOf(form)} onChange={set('type')} aria-label="Address type">
                <option value="shipping">Shipping address</option>
                <option value="billing">Billing address</option>
              </select>
            </Field>
            <Field label="Full name" error={fe.fullName}><input className="input" autoComplete="name" value={form.fullName} aria-invalid={!!fe.fullName || undefined} onChange={set('fullName')} /></Field>
            <Field label="Phone" error={fe.phone}><input className="input" type="tel" autoComplete="tel" value={form.phone} aria-invalid={!!fe.phone || undefined} onChange={set('phone')} placeholder="+92 3XX XXXXXXX" /></Field>
            <Field label="Postal code"><input className="input" autoComplete="postal-code" value={form.postalCode} onChange={set('postalCode')} /></Field>
          </div>
          <Field label="Address line 1" error={fe.line1}><input className="input" autoComplete="address-line1" value={form.line1} aria-invalid={!!fe.line1 || undefined} onChange={set('line1')} placeholder="House / street / area" /></Field>
          <Field label="Address line 2 (optional)"><input className="input" autoComplete="address-line2" value={form.line2 || ''} onChange={set('line2')} /></Field>
          <Field label="Area / neighbourhood (optional)"><input className="input" value={form.area || ''} onChange={set('area')} placeholder="e.g. Clifton, DHA Phase 6, Gulberg" /></Field>
          <div className="acct-form-grid">
            <Field label="City" error={fe.city}><input className="input" autoComplete="address-level2" value={form.city} aria-invalid={!!fe.city || undefined} onChange={set('city')} /></Field>
            <Field label="Province" error={fe.province}>
              <select className="select" value={form.province} aria-invalid={!!fe.province || undefined} onChange={set('province')}>
                <option value="">Select province</option>
                {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
          </div>
          <label className="authx-check" style={{ margin: '8px 0 20px' }}>
            <input type="checkbox" checked={!!form.isDefault} onChange={set('isDefault')} />
            <span>Use as my default {typeOf(form)} address</span>
          </label>
          <div className="flex gap" style={{ flexWrap: 'wrap' }}>
            <button className="btn btn-gold" disabled={busy} aria-busy={busy}>
              {busy ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-floppy-disk" aria-hidden="true" />}
              {busy ? 'Saving…' : 'Save Address'}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      ) : null}

      {list.length ? (
        <div className="acct-filter acct-reveal" role="group" aria-label="Filter addresses" style={{ marginTop: 20 }}>
          {[['all', 'All addresses'], ['shipping', 'Shipping'], ['billing', 'Billing']].map(([k, label]) => (
            <button key={k} type="button" className={filter === k ? 'active' : undefined}
              aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
          ))}
        </div>
      ) : null}
      {list.length === 0 && !form ? (
        <div className="empty acct-reveal" style={{ marginTop: 20 }}>
          <i className="fa-solid fa-location-dot" aria-hidden="true" />
          <p>No saved addresses yet. Add one to make checkout faster.</p>
        </div>
      ) : (
        <div className="acct-addr-grid">
          {list.filter((a) => filter === 'all' || typeOf(a) === filter).length === 0 ? (
            <div className="empty"><i className="fa-solid fa-location-dot" aria-hidden="true" />
              <p>No {filter} addresses yet.</p></div>
          ) : null}
          {list.filter((a) => filter === 'all' || typeOf(a) === filter).map((a) => (
            <article key={a._id} className={`card acct-addr-card acct-reveal${a.isDefault ? ' is-default' : ''}`}>
              <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <strong><i className="fa-solid fa-location-dot" aria-hidden="true" style={{ color: 'var(--gold-muted)', marginRight: 8 }} />{a.label || 'Address'}</strong>
                <span className="acct-acts" style={{ gap: '.4rem' }}>
                  <span className="badge acct-badge-muted">{typeOf(a) === 'billing' ? 'Billing' : 'Shipping'}</span>
                  {a.isDefault ? <span className="badge badge-gold">Default {typeOf(a)}</span> : null}
                </span>
              </div>
              <p className="acct-addr">
                <strong>{a.fullName}</strong>{a.phone ? ` · ${a.phone}` : ''}<br />
                {a.line1}{a.line2 ? `, ${a.line2}` : ''}{a.area ? `, ${a.area}` : ''}<br />
                {a.city}{a.province ? `, ${a.province}` : ''}{a.postalCode ? ` ${a.postalCode}` : ''}<br />
                {a.country || 'Pakistan'}
              </p>
              <div className="acts">
                <button className="btn btn-ghost" disabled={busy} onClick={() => { setForm({ ...EMPTY, ...a }); setFe({}); }}>
                  <i className="fa-solid fa-pen" aria-hidden="true" /> Edit
                </button>
                {!a.isDefault ? <button className="btn btn-ghost" disabled={busy} onClick={() => makeDefault(a)}>Make default</button> : null}
                <button className="btn btn-danger" disabled={busy} onClick={() => remove(a)}>
                  <i className="fa-regular fa-trash-can" aria-hidden="true" /> Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
