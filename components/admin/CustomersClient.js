'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, toast, Badge, Empty, PageHead, Pagination, fmtDay } from './ui';
import { fmtPKR } from '@/lib/utils';

export default function CustomersClient() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [segment, setSegment] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (p = 1, query = q, seg = segment, st = status) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20 });
      if (query) qs.set('q', query);
      if (seg) qs.set('segment', seg);
      if (st) qs.set('status', st);
      const d = await api(`/api/admin/customers?${qs}`);
      setRows(d.rows); setTotal(d.total); setPages(d.pages); setPage(d.page);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [q, segment, status]);
  useEffect(() => { load(1, '', ''); }, []); // eslint-disable-line

  return (
    <div>
      <PageHead eyebrow="Sales" title="Customers" sub={`${total} customer(s) in this segment`} />
      <div className="card">
        <form className="adm-toolbar" onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input" placeholder="Search name, email, phone…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />
          <select className="select" value={segment} onChange={(e) => { setSegment(e.target.value); load(1, q, e.target.value); }} aria-label="Segment">
            <option value="">All customers</option>
            <option value="repeat">Repeat buyers (2+ orders)</option>
            <option value="no_orders">No orders yet</option>
            <option value="high_value">High value (PKR 500,000+ spent)</option>
          </select>
          <select className="select" value={status} onChange={(e) => { setStatus(e.target.value); load(1, q, segment, e.target.value); }} aria-label="Account status">
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="pending">Pending verification</option>
            <option value="suspended">Suspended</option>
          </select>
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
        </form>
        {loading ? <div className="skeleton" style={{ height: 200 }} />
          : !rows.length ? <Empty text="No customers in this segment yet." />
          : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Customer</th><th>Email</th><th>Phone</th><th>Orders</th><th>Total spent (LTV)</th><th>Last order</th><th>Marketing</th><th>Status</th><th>Joined</th><th /></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c._id}>
                    <td><Link href={`/admin/customers/${c._id}`} className="gold">{c.name}</Link><div className="muted" style={{ fontSize: 12 }}>{c.email}</div></td>
                    <td>{c.emailVerified
                      ? <span className="badge badge-verified">✓ Verified</span>
                      : c.status === 'pending'
                        ? <span className="badge badge-gold">Pending verification</span>
                        : <span className="badge badge-red">Not verified</span>}</td>
                    <td>{c.phone || '—'}</td><td>{c.orderCount}</td><td>{fmtPKR(c.totalSpent)}</td>
                    <td>{fmtDay(c.lastOrderAt)}</td>
                    <td>{c.marketingConsent ? <span className="badge badge-green">opted in</span> : <span className="badge">no</span>}</td>
                    <td>{c.status === 'pending'
                      ? <span className="badge badge-gold">Pending</span>
                      : <Badge value={c.status || 'active'} />}</td><td>{fmtDay(c.createdAt)}</td>
                    <td><Link href={`/admin/customers/${c._id}`} className="btn btn-ghost btn-sm">Open</Link></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>
    </div>
  );
}
