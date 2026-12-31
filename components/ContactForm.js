'use client';
import { useState } from 'react';
const Fa = ({ c, s = 16 }) => <i className={c} aria-hidden="true" style={{ fontSize: s, lineHeight: 1, flex: 'none' }} />;
import { api, useStore } from './StoreProvider';
export default function ContactForm() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: 'General enquiry', message: '', orderNumber: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const { toast } = useStore();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api('/api/contact', { method: 'POST', body: JSON.stringify(form) }); setDone(true); toast('Message received — we reply within one working day.'); }
    catch (err) { toast(err.message, 'error'); }
    setBusy(false);
  };
  if (done) return (
    <div className="lx-panel lx-done" role="status">
      <svg className="gold-check" width="84" height="84" viewBox="0 0 96 96" fill="none" aria-hidden="true">
        <circle className="gold-check-ring" cx="48" cy="48" r="45" stroke="#D6B36A" strokeWidth="1.6" />
        <path className="gold-check-mark" d="M32 49 L44 61 L66 36" stroke="#063D32" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <h3>Message Received</h3>
      <p>Thank you, {form.name}. The atelier will reply to {form.email} within one working day.
        For anything urgent, WhatsApp <a href="https://wa.me/923228742404" style={{ color: 'var(--gold-muted)', fontWeight: 700 }}>03228742404</a>.</p>
      <button className="lx-btn ghost" style={{ marginTop: '1.5rem' }}
        onClick={() => { setDone(false); setForm({ name: '', email: '', phone: '', subject: 'General enquiry', message: '', orderNumber: '' }); }}>
        <Fa c="fa-solid fa-check" s={13} /> Send Another Message
      </button>
    </div>
  );
  return (
    <form className="lx-panel" onSubmit={submit}>
      <span className="lx-eyebrow">Write to Us</span>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.8rem', fontWeight: 600, margin: '.6rem 0 1.3rem' }}>Send a Message</h2>
      <div className="lx-form-grid">
        <div className="lx-field"><label className="lx-label" htmlFor="ct-name">Full Name</label>
          <input id="ct-name" className="lx-input" required autoComplete="name" value={form.name} onChange={set('name')} /></div>
        <div className="lx-field"><label className="lx-label" htmlFor="ct-email">Email</label>
          <input id="ct-email" className="lx-input" type="email" required autoComplete="email" value={form.email} onChange={set('email')} /></div>
        <div className="lx-field"><label className="lx-label" htmlFor="ct-phone">Phone / WhatsApp</label>
          <input id="ct-phone" className="lx-input" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} /></div>
        <div className="lx-field"><label className="lx-label" htmlFor="ct-order">Order Number (optional)</label>
          <input id="ct-order" className="lx-input" value={form.orderNumber} onChange={set('orderNumber')} placeholder="AUR-2026-XXXXXX" /></div>
      </div>
      <div className="lx-field"><label className="lx-label" htmlFor="ct-subject">Subject</label>
        <select id="ct-subject" className="lx-select" value={form.subject} onChange={set('subject')}>
          {['General enquiry', 'Order support', 'Sizing advice', 'Warranty claim', 'Returns', 'Custom watch'].map((s) => <option key={s}>{s}</option>)}
        </select></div>
      <div className="lx-field"><label className="lx-label" htmlFor="ct-msg">Message</label>
        <textarea id="ct-msg" className="lx-textarea" required value={form.message} onChange={set('message')}
          placeholder="How can the atelier help?" /></div>
      <button className="lx-btn gold block" disabled={busy}>
        <Fa c="fa-regular fa-paper-plane" s={14} /> {busy ? 'Sending…' : 'Send Message'}
      </button>
      <p className="lx-hint" style={{ textAlign: 'center' }}>A human replies within one working day.</p>
    </form>
  );
}
