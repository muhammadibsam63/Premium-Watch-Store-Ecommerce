'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, toast, Empty, PageHead, Pagination } from './ui';
import { fmtKarachi, CUSTOMER_ACTIVITY_EVENTS } from '@/lib/utils';

export default function CustomerActivityClient() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [f, setF] = useState({ q: '', event: '', from: '', to: '' });

  const load = useCallback(async (p = 1, filters = f) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 30 });
      for (const k of ['q', 'event', 'from', 'to']) if (filters[k]) qs.set(k, filters[k]);
      const d = await api(`/api/admin/customer-activity?${qs}`);
      setRows(d.rows); setTotal(d.total); setPages(d.pages); setPage(d.page);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [f]);
  useEffect(() => { load(1); }, []); // eslint-disable-line

  const setFilter = (k, v, reload = true) => {
    const next = { ...f, [k]: v };
    setF(next);
    if (reload) load(1, next);
  };

  return (
    <div>
      <PageHead eyebrow="Customers" title="Customer Activity"
        sub={`${total} recorded event(s) — logins, registrations, verification, password resets and admin account actions. Times in Asia/Karachi. No online-presence tracking.`}>
        <Link href="/admin/users" className="btn btn-ghost btn-sm">Users</Link>
      </PageHead>
      <div className="card">
        <form className="usr-toolbar" onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input usr-search" placeholder="Search by customer name or email…"
            value={f.q} onChange={(e) => setFilter('q', e.target.value, false)}
            aria-label="Search activity by user" />
          <select className="select" value={f.event} aria-label="Event type"
            onChange={(e) => setFilter('event', e.target.value)}>
            <option value="">All events</option>
            {Object.entries(CUSTOMER_ACTIVITY_EVENTS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <label className="usr-date">From
            <input type="date" className="input" value={f.from} aria-label="From date"
              onChange={(e) => setFilter('from', e.target.value)} />
          </label>
          <label className="usr-date">To
            <input type="date" className="input" value={f.to} aria-label="To date"
              onChange={(e) => setFilter('to', e.target.value)} />
          </label>
          <button className="btn btn-gold btn-sm" type="submit" disabled={loading}>
            {loading ? 'Searching…' : 'Search'}
          </button>
        </form>

        {loading ? <div className="skeleton" style={{ height: 280 }} />
          : !rows.length ? <Empty text="No activity matches these filters yet." />
          : (
            <ul className="usr-timeline">
              {rows.map((a) => (
                <li key={a._id}>
                  <div className="usr-ev">
                    {CUSTOMER_ACTIVITY_EVENTS[a.event] || a.event}
                    {a.user
                      ? <> — <Link href={`/admin/users/${a.user._id}`} className="gold">{a.user.name}</Link></>
                      : a.email ? <> — {a.email}</> : null}
                  </div>
                  <div className="usr-ev-meta">
                    {fmtKarachi(a.createdAt)}
                    {a.email && a.user ? ` · ${a.email}` : ''}
                    {a.actorEmail ? ` · by ${a.actorEmail} (${String(a.actorRole || '').replace(/_/g, ' ')})` : ''}
                    {a.details ? ` · ${a.details}` : ''}
                    {a.ipHash ? ` · IP hash ${a.ipHash}` : ''}
                    {a.userAgent ? <><br />{a.userAgent}</> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>
    </div>
  );
}
