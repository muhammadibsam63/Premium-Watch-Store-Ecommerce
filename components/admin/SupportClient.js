'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, act, toast, Badge, Empty, Field, PageHead, Pagination, fmtDate } from './ui';

export default function SupportClient() {
  const [rows, setRows] = useState([]);
  const [staff, setStaff] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [replies, setReplies] = useState({});

  const load = useCallback(async (p = 1, query = q, st = status) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20 });
      if (query) qs.set('q', query);
      if (st) qs.set('status', st);
      const d = await api(`/api/admin/support?${qs}`);
      setRows(d.rows); setStaff(d.staff || []); setTotal(d.total); setPages(d.pages); setPage(d.page);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [q, status]);
  useEffect(() => { load(1, '', ''); }, []); // eslint-disable-line

  async function patch(m, payload) {
    const r = await act(setBusy, () => api(`/api/admin/support/${m._id}`, { method: 'PATCH', body: payload }), (res) => res.message);
    if (r?.row) setRows((s) => s.map((x) => x._id === m._id ? r.row : x));
  }
  async function remove(m) {
    if (!window.confirm('Delete this message permanently?')) return;
    const r = await act(setBusy, () => api(`/api/admin/support/${m._id}`, { method: 'DELETE' }), (res) => res.message);
    if (r) load(page);
  }

  return (
    <div>
      <PageHead eyebrow="Content" title="Support Messages" sub={`${total} message(s). Replies are emailed when the email service is configured; otherwise the reply is saved and that is reported honestly.`} />
      <div className="card">
        <form className="flex gap" style={{ flexWrap: 'wrap', marginBottom: 14 }} onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input" placeholder="Search name, email, subject, order…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 280 }} />
          <select className="select" value={status} onChange={(e) => { setStatus(e.target.value); load(1, q, e.target.value); }} aria-label="Status filter">
            <option value="">All statuses</option>
            {['new', 'assigned', 'replied', 'resolved', 'archived'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
        </form>
        {loading ? <div className="skeleton" style={{ height: 200 }} />
          : !rows.length ? <Empty text="No support messages. The inbox is clear." />
          : (
            <div style={{ display: 'grid', gap: 12 }}>
              {rows.map((m) => (
                <article key={m._id} className="card" style={{ padding: 16 }}>
                  <div className="flex gap" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                    <strong>{m.subject || '(no subject)'}</strong><Badge value={m.status} />
                    <span className="muted" style={{ fontSize: 13 }}>
                      {m.name || 'Guest'} · {m.email || 'no email'}{m.phone ? ` · ${m.phone}` : ''}
                      {m.orderNumber ? ` · Order ${m.orderNumber}` : ''} · {fmtDate(m.createdAt)}
                      {m.assignedTo ? ` · assigned to ${m.assignedTo}` : ''}
                    </span>
                    <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }}
                      onClick={() => setOpenId(openId === m._id ? null : m._id)}>
                      {openId === m._id ? 'Close' : 'Open'}
                    </button>
                  </div>
                  <p style={{ margin: '10px 0', whiteSpace: 'pre-wrap' }}>{m.message}</p>
                  {m.reply && <p style={{ margin: '8px 0' }}><span className="gold">Reply:</span> {m.reply}</p>}
                  {openId === m._id && (
                    <div style={{ marginTop: 12 }}>
                      <div className="form-grid">
                        <Field label="Assign to">
                          <select className="select" value={m.assignedTo || ''} disabled={busy}
                            onChange={(e) => e.target.value && patch(m, { assignedTo: e.target.value })}>
                            <option value="">— Unassigned —</option>
                            {staff.map((s) => <option key={s._id} value={s.email}>{s.name} ({s.role.replace(/_/g, ' ')})</option>)}
                          </select>
                        </Field>
                      </div>
                      <Field label="Reply to customer">
                        <textarea className="textarea" rows={4} value={replies[m._id] ?? m.reply ?? ''}
                          onChange={(e) => setReplies((s) => ({ ...s, [m._id]: e.target.value }))} />
                      </Field>
                      <div className="flex gap" style={{ flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-gold btn-sm" disabled={busy || !(replies[m._id] || '').trim()}
                          onClick={() => patch(m, { reply: replies[m._id] })}>{busy ? 'Sending…' : 'Send reply'}</button>
                        {m.status !== 'resolved' && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => patch(m, { status: 'resolved' })}>Resolve</button>}
                        {m.status !== 'archived' && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => patch(m, { status: 'archived' })}>Archive</button>}
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => remove(m)}>Delete</button>
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>
    </div>
  );
}
