'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, act, toast, Badge, Empty, PageHead, Pagination, downloadCSV, fmtDay } from './ui';

export default function NewsletterClient() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [subscribed, setSubscribed] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (p = 1, query = q, st = status) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20 });
      if (query) qs.set('q', query);
      if (st) qs.set('status', st);
      const d = await api(`/api/admin/newsletter?${qs}`);
      setRows(d.rows); setTotal(d.total); setSubscribed(d.subscribed); setPages(d.pages); setPage(d.page);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [q, status]);
  useEffect(() => { load(1, '', ''); }, []); // eslint-disable-line

  async function toggle(row) {
    const next = row.status === 'subscribed' ? 'unsubscribed' : 'subscribed';
    const r = await act(setBusy, () => api(`/api/admin/newsletter/${row._id}`, { method: 'PATCH', body: { status: next } }), (res) => res.message);
    if (r) load(page);
  }
  async function remove(row) {
    if (!window.confirm(`Remove ${row.email} from the list?`)) return;
    const r = await act(setBusy, () => api(`/api/admin/newsletter/${row._id}`, { method: 'DELETE' }), (res) => res.message);
    if (r) load(page);
  }
  async function add(e) {
    e.preventDefault();
    const r = await act(setBusy, () => api('/api/admin/newsletter', { method: 'POST', body: { email } }), (res) => res.message);
    if (r) { setEmail(''); load(1); }
  }
  async function exportCSV() {
    const r = await act(setBusy, () => api('/api/admin/newsletter?limit=100&page=1'), null);
    if (!r) return;
    downloadCSV('aureve-newsletter.csv', [['email', 'status', 'joined'], ...r.rows.map((x) => [x.email, x.status, x.createdAt])]);
    if (r.total > 100) toast(`Exported first 100 of ${r.total} subscribers`, 'error');
  }

  return (
    <div>
      <PageHead eyebrow="Content" title="Newsletter" sub={`${subscribed} active subscriber(s) · ${total} in this view`}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={exportCSV} disabled={busy}>Export CSV</button>
      </PageHead>
      <div className="card">
        <div className="flex gap" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
          <form className="flex gap" onSubmit={(e) => { e.preventDefault(); load(1); }}>
            <input className="input" placeholder="Search email…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 220 }} />
            <select className="select" value={status} onChange={(e) => { setStatus(e.target.value); load(1, q, e.target.value); }} aria-label="Status filter">
              <option value="">All</option><option value="subscribed">Subscribed</option><option value="unsubscribed">Unsubscribed</option>
            </select>
            <button className="btn btn-ghost btn-sm" type="submit">Search</button>
          </form>
          <form className="flex gap" onSubmit={add} style={{ marginLeft: 'auto' }}>
            <input className="input" type="email" required placeholder="Add subscriber email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn btn-gold btn-sm" type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add'}</button>
          </form>
        </div>
        {loading ? <div className="skeleton" style={{ height: 180 }} />
          : !rows.length ? <Empty text="No subscribers yet." />
          : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Email</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r._id}>
                  <td>{r.email}</td><td><Badge value={r.status} /></td><td>{fmtDay(r.createdAt)}</td>
                  <td><div className="flex gap">
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => toggle(r)}>
                      {r.status === 'subscribed' ? 'Unsubscribe' : 'Resubscribe'}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => remove(r)}>Remove</button>
                  </div></td>
                </tr>))}
              </tbody>
            </table></div>
          )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>
    </div>
  );
}
