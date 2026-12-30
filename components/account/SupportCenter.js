'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Field, api, post, toast, fmtDate, titleCase } from '@/components/checkout/ui.js';

const STATUS_TONE = { new: 'due', assigned: 'due', replied: 'good', resolved: 'good', archived: 'muted' };
const STATUS_LABEL = {
  new: 'Awaiting atelier', assigned: 'With the atelier', replied: 'Replied',
  resolved: 'Resolved', archived: 'Closed',
};

/* Support Center: the customer's own tickets (same inbox as the admin
   Support desk), with atelier replies visible and follow-ups supported. */
export default function SupportCenter({ initial = [], categories = [], orders = [], initialOrder = '' }) {
  const router = useRouter();
  const [tickets, setTickets] = useState(initial);
  const [openId, setOpenId] = useState(initial[0]?.id || '');
  const [form, setForm] = useState({
    category: initialOrder ? 'Order & Delivery' : (categories[0] || 'Other'),
    subject: '', orderNumber: initialOrder || '', message: '',
  });
  const [fe, setFe] = useState({});
  const [busy, setBusy] = useState(false);
  const [replyDraft, setReplyDraft] = useState({});
  const [replyBusy, setReplyBusy] = useState('');

  async function submit(e) {
    e.preventDefault();
    const f = {};
    if (!form.subject.trim()) f.subject = 'Add a subject.';
    if (form.message.trim().length < 10) f.message = 'Please describe your request in a little more detail.';
    setFe(f);
    if (Object.keys(f).length) return;
    setBusy(true);
    try {
      const d = await post('/api/account/support', form);
      setTickets((s) => [d.ticket, ...s]);
      setOpenId(d.ticket.id);
      setForm({ category: categories[0] || 'Other', subject: '', orderNumber: '', message: '' });
      toast('Support request sent. The atelier will reply here.');
      router.refresh();
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setBusy(false); }
  }

  async function followUp(ticket) {
    const message = (replyDraft[ticket.id] || '').trim();
    if (!message) { toast('Write a message first.', 'error'); return; }
    setReplyBusy(ticket.id);
    try {
      const d = await post(`/api/account/support/${ticket.id}`, { message });
      setTickets((s) => s.map((t) => (t.id === ticket.id ? d.ticket : t)));
      setReplyDraft((s) => ({ ...s, [ticket.id]: '' }));
      toast('Message sent to the atelier.');
      router.refresh();
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setReplyBusy(''); }
  }

  return (
    <div className="acct-grid-2" style={{ gridTemplateColumns: 'minmax(0,1.55fr) minmax(0,1fr)', alignItems: 'start' }}>
      <div>
        {!tickets.length ? (
          <div className="empty acct-reveal">
            <i className="fa-regular fa-life-ring" aria-hidden="true" />
            <p>No support requests yet. Questions about an order, warranty or care — the atelier replies right here.</p>
          </div>
        ) : tickets.map((t) => {
          const open = openId === t.id;
          return (
            <article key={t.id} className="card acct-ticket acct-reveal">
              <div className="top">
                <div>
                  <h3>{t.subject}</h3>
                  <p className="meta">
                    {t.category}{t.orderNumber ? ` · Order ${t.orderNumber}` : ''} · Opened {fmtDate(t.createdAt)}
                  </p>
                </div>
                <span className={`badge acct-badge-${STATUS_TONE[t.status] || 'muted'}`}>
                  {STATUS_LABEL[t.status] || titleCase(t.status)}
                </span>
              </div>
              {open ? (
                <>
                  <div className="acct-thread">
                    {t.messages.map((m, i) => (
                      <div key={i} className={`acct-msg ${m.author === 'support' ? 'support' : 'customer'}`}>
                        <span className="who">{m.author === 'support' ? 'AUREVÉ Atelier' : 'You'}</span>
                        {m.body}
                        <time>{fmtDate(m.at)}</time>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={(e) => { e.preventDefault(); followUp(t); }}>
                    <Field label="Add a message" htmlFor={`reply-${t.id}`}>
                      <textarea id={`reply-${t.id}`} className="input" rows={3}
                        value={replyDraft[t.id] || ''}
                        onChange={(e) => setReplyDraft((s) => ({ ...s, [t.id]: e.target.value }))}
                        placeholder="Anything else the atelier should know?" />
                    </Field>
                    <button className="btn btn-gold" disabled={replyBusy === t.id} aria-busy={replyBusy === t.id}>
                      {replyBusy === t.id ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-paper-plane" aria-hidden="true" />}
                      {replyBusy === t.id ? 'Sending…' : 'Send Message'}
                    </button>
                  </form>
                </>
              ) : (
                <div className="acct-acts" style={{ marginTop: '.9rem' }}>
                  <button type="button" className="btn btn-ghost" onClick={() => setOpenId(t.id)}>
                    View Conversation ({t.messages.length})
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      <form className="card acct-reveal" onSubmit={submit} noValidate>
        <h2 style={{ marginTop: 0, fontSize: '1.35rem' }}>New request</h2>
        <Field label="Category" htmlFor="sup-category">
          <select id="sup-category" className="input" value={form.category}
            onChange={(e) => setForm((s) => ({ ...s, category: e.target.value }))}>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Subject" error={fe.subject} htmlFor="sup-subject">
          <input id="sup-subject" className="input" value={form.subject} maxLength={160}
            aria-invalid={!!fe.subject || undefined}
            onChange={(e) => setForm((s) => ({ ...s, subject: e.target.value }))}
            placeholder="How can the atelier help?" />
        </Field>
        <Field label="Related order (optional)" htmlFor="sup-order">
          <select id="sup-order" className="input" value={form.orderNumber}
            onChange={(e) => setForm((s) => ({ ...s, orderNumber: e.target.value }))}>
            <option value="">No specific order</option>
            {orders.map((o) => (
              <option key={o.orderNumber} value={o.orderNumber}>{o.orderNumber} · {fmtDate(o.createdAt)}</option>
            ))}
          </select>
        </Field>
        <Field label="Message" error={fe.message} htmlFor="sup-message">
          <textarea id="sup-message" className="input" rows={5} value={form.message} maxLength={5000}
            aria-invalid={!!fe.message || undefined}
            onChange={(e) => setForm((s) => ({ ...s, message: e.target.value }))}
            placeholder="Tell us what happened, and what you would like us to do." />
        </Field>
        <button className="btn btn-gold" disabled={busy} aria-busy={busy} style={{ width: '100%', justifyContent: 'center' }}>
          {busy ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-paper-plane" aria-hidden="true" />}
          {busy ? 'Sending…' : 'Send to the Atelier'}
        </button>
        <p className="acct-muted acct-small" style={{ marginTop: '.9rem', textAlign: 'center' }}>
          Prefer chat? WhatsApp <a className="gold-link" href="https://wa.me/923228742404">03228742404</a>
        </p>
      </form>
    </div>
  );
}
