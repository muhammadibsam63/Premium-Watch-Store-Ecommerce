'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, act, toast, Badge, Empty, Field, PageHead, Pagination, fmtDate } from './ui';

export default function NotificationsClient({ customers }) {
  const [rows, setRows] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [stats, setStats] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ audience: 'all', userId: '', title: '', body: '', href: '' });

  const load = useCallback(async (p = 1) => {
    setLoading(true);
    try {
      const d = await api(`/api/admin/notifications?page=${p}&limit=20`);
      setRows(d.rows); setTotal(d.total); setPages(d.pages); setPage(d.page);
      setBroadcasts(d.broadcasts || []); setStats(d.stats || null);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, []);
  useEffect(() => { load(1); }, [load]);

  async function send(e) {
    e.preventDefault();
    if (form.audience === 'all' && !window.confirm('Send this notification to ALL active customers?')) return;
    const r = await act(setBusy, () => api('/api/admin/notifications', { method: 'POST', body: form }), (res) => res.message);
    if (r) { setForm({ audience: 'all', userId: '', title: '', body: '', href: '' }); load(1); }
  }

  return (
    <div>
      <PageHead eyebrow="System" title="Notifications"
        sub="Broadcast to all active customers or message one customer — delivered to their account notifications and audit-logged." />
      {stats && (
        <div className="stat-grid" style={{ marginBottom: 18 }}>
          <div className="stat-card"><p className="muted">Delivered notifications</p><h2>{stats.total}</h2>
            <p className="muted" style={{ fontSize: 12 }}>one row per recipient</p></div>
          <div className="stat-card"><p className="muted">Unread</p><h2>{stats.unread}</h2>
            <p className="muted" style={{ fontSize: 12 }}>still unread in customer accounts</p></div>
          <div className="stat-card"><p className="muted">Recent broadcasts</p><h2>{broadcasts.length}</h2>
            <p className="muted" style={{ fontSize: 12 }}>last 10 sends shown below</p></div>
        </div>
      )}
      {broadcasts.length > 0 && (
        <section className="card" style={{ marginBottom: 18 }}>
          <h3 style={{ marginTop: 0 }}>Recent broadcasts</h3>
          <div style={{ display: 'grid', gap: 10 }}>
            {broadcasts.map((b) => (
              <div key={b._id} className="flex gap" style={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <span><strong>{b.title}</strong>{' '}
                  <span className="badge">{b.audience === 'all' ? 'all customers' : 'one customer'}</span>
                  <span className="muted" style={{ fontSize: 12 }}> by {b.sentByEmail || 'admin'} · {fmtDate(b.at)}</span>
                </span>
                <span className="muted" style={{ fontSize: 13 }}>
                  {b.recipients} recipient(s) · {b.readCount} read
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Send notification</h3>
          <form onSubmit={send}>
            <Field label="Audience">
              <select className="select" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
                <option value="all">All active customers</option>
                <option value="one">One customer</option>
              </select>
            </Field>
            {form.audience === 'one' && (
              <Field label="Customer">
                <select className="select" required value={form.userId} onChange={(e) => setForm({ ...form, userId: e.target.value })}>
                  <option value="">Choose customer…</option>
                  {customers.map((c) => <option key={c._id} value={c._id}>{c.name} — {c.email}</option>)}
                </select>
              </Field>
            )}
            <Field label="Title *"><input className="input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. The Emerald Collection has arrived" /></Field>
            <Field label="Message *"><textarea className="textarea" rows={3} required value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
            <Field label="Link (optional)"><input className="input" value={form.href} onChange={(e) => setForm({ ...form, href: e.target.value })} placeholder="/collections" /></Field>
            <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? 'Sending…' : form.audience === 'all' ? 'Broadcast to all customers' : 'Send notification'}</button>
          </form>
        </section>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Recent notifications</h3>
          {loading ? <div className="skeleton" style={{ height: 180 }} />
            : !rows.length ? <Empty text="No notifications sent yet." />
            : (
              <div style={{ display: 'grid', gap: 12 }}>
                {rows.map((n) => (
                  <article key={n._id} style={{ borderBottom: '1px solid rgba(214,179,106,.15)', paddingBottom: 10 }}>
                    <div className="flex gap" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                      <strong>{n.title}</strong>
                      {n.read ? <Badge value="read" /> : <span className="badge badge-gold">unread</span>}
                      <span className="muted" style={{ fontSize: 12 }}>{n.userId?.name || ''} {n.userId?.email || ''} · {fmtDate(n.createdAt)}</span>
                    </div>
                    <p className="muted" style={{ margin: '6px 0 0' }}>{n.body}{n.href ? ` · ${n.href}` : ''}</p>
                  </article>
                ))}
              </div>
            )}
          <Pagination page={page} pages={pages} onPage={load} />
        </section>
      </div>
    </div>
  );
}
