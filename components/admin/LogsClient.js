'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, toast, Badge, Empty, PageHead, Pagination, fmtDate } from './ui';

export default function LogsClient() {
  const [tab, setTab] = useState('activity');
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (p = 1, type = tab, query = q) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 30, type });
      if (query) qs.set('q', query);
      const d = await api(`/api/admin/logs?${qs}`);
      setRows(d.rows); setTotal(d.total); setPages(d.pages); setPage(d.page);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [tab, q]);
  useEffect(() => { load(1, 'activity', ''); }, []); // eslint-disable-line

  return (
    <div>
      <PageHead eyebrow="System" title="Activity Logs" sub={`${total} entr${total === 1 ? 'y' : 'ies'} in this log`} />
      <div className="tabs" style={{ marginBottom: 16 }}>
        <button type="button" className={`tab ${tab === 'activity' ? 'active' : ''}`} onClick={() => { setTab('activity'); load(1, 'activity'); }}>Activity</button>
        <button type="button" className={`tab ${tab === 'email' ? 'active' : ''}`} onClick={() => { setTab('email'); load(1, 'email'); }}>Email log</button>
      </div>
      <div className="card">
        <form className="flex gap" style={{ marginBottom: 14 }} onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input" placeholder={tab === 'email' ? 'Search recipient, subject, template…' : 'Search actor, action, entity…'}
            value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 300 }} />
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
        </form>
        {loading ? <div className="skeleton" style={{ height: 200 }} />
          : !rows.length ? <Empty text="No log entries yet." />
          : tab === 'activity' ? (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r._id}>
                  <td>{fmtDate(r.createdAt)}</td>
                  <td>{r.actor}<div className="muted" style={{ fontSize: 12 }}>{String(r.actorRole || '').replace(/_/g, ' ')}</div></td>
                  <td><Badge value={r.action} /></td><td>{r.entity}</td><td>{r.details || '—'}</td>
                </tr>))}
              </tbody>
            </table></div>
          ) : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>When</th><th>To</th><th>Template</th><th>Subject</th><th>Status</th><th>Error</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r._id}>
                  <td>{fmtDate(r.createdAt)}</td><td>{r.to}</td><td>{r.template}</td><td>{r.subject}</td>
                  <td><Badge value={r.status} /></td><td>{r.error || '—'}</td>
                </tr>))}
              </tbody>
            </table></div>
          )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>
    </div>
  );
}
