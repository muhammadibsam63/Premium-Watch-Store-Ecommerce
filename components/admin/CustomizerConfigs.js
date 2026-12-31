'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, toast, Empty, Pagination, fmtDate } from './ui';
import { fmtPKR } from '@/lib/utils';

/* Saved Build-Your-Watch configurations, shown under the customizer
   options editor. Read-only: configurations belong to customers/guests. */
export default function CustomizerConfigs() {
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (p = 1, query = q) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 10 });
      if (query) qs.set('q', query);
      const d = await api(`/api/admin/customizer/configs?${qs}`);
      setRows(d.rows); setStats(d.stats); setTotal(d.total);
      setPages(d.pages); setPage(d.page);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [q]);
  useEffect(() => { load(1, ''); }, []); // eslint-disable-line

  const selectionText = (sel) => {
    if (!sel || typeof sel !== 'object') return '—';
    const parts = Object.entries(sel)
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? (v?.label || v?.value || '') : v}`)
      .filter((x) => !x.endsWith(': '));
    return parts.length ? parts.join(' · ') : '—';
  };

  return (
    <section className="card" style={{ marginTop: 18 }}>
      <h3 style={{ marginTop: 0 }}>Saved configurations</h3>
      <p className="muted" style={{ marginTop: 0 }}>
        {stats
          ? `${stats.total} saved build(s) — ${stats.account} by signed-in customers, ${stats.guest} by guests · average ${fmtPKR(stats.avgPrice)}`
          : 'Builds customers saved in Build Your Watch.'}
      </p>
      <form className="adm-toolbar" onSubmit={(e) => { e.preventDefault(); load(1); }}>
        <input className="input" placeholder="Search by configuration name…"
          value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} />
        <button className="btn btn-ghost btn-sm" type="submit">Search</button>
        <span className="muted" style={{ fontSize: 13 }}>{total} configuration(s)</span>
      </form>
      {loading ? <div className="skeleton" style={{ height: 160 }} />
        : !rows.length ? <Empty text="No saved configurations yet." />
        : (
          <div className="table-wrap"><table className="tbl">
            <thead><tr><th>Name</th><th>Owner</th><th>Selections</th><th>Total price</th><th>Saved</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r._id}>
                <td><strong>{r.name || 'Custom build'}</strong></td>
                <td>{r.owner.type === 'account'
                  ? <>{r.owner.name}<div className="muted" style={{ fontSize: 12 }}>{r.owner.email}</div></>
                  : <span className="badge">guest</span>}</td>
                <td style={{ maxWidth: 380 }}><span className="muted" style={{ fontSize: 13 }}>{selectionText(r.selections)}</span></td>
                <td>{fmtPKR(r.totalPrice || 0)}</td>
                <td>{fmtDate(r.createdAt)}</td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
    </section>
  );
}
