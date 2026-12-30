'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, act, toast, Badge, Empty, PageHead, Pagination, downloadCSV, fmtDate } from './ui';
import { fmtPKR, ORDER_STATUSES } from '@/lib/utils';

export default function OrdersClient() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (p = 1, query = q, st = status) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20 });
      if (query) qs.set('q', query);
      if (st) qs.set('status', st);
      const d = await api(`/api/admin/orders?${qs}`);
      setRows(d.rows); setTotal(d.total); setPages(d.pages); setPage(d.page);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [q, status]);
  useEffect(() => { load(1, '', ''); }, []); // eslint-disable-line

  async function exportCSV() {
    const r = await act(setBusy, () => api('/api/admin/orders?limit=100&page=1'), null);
    if (!r) return;
    downloadCSV('aureve-orders.csv', [
      ['orderNumber', 'date', 'customer', 'email', 'phone', 'items', 'subtotal', 'discount', 'shipping', 'total', 'coupon', 'paymentMethod', 'paymentStatus', 'status', 'courier', 'tracking'],
      ...r.rows.map((o) => [o.orderNumber, o.createdAt, o.customer?.name, o.customer?.email, o.customer?.phone,
        (o.items || []).reduce((s, i) => s + i.qty, 0), o.subtotal, o.discount, o.shippingFee, o.total, o.couponCode || '',
        o.paymentMethod, o.paymentStatus, o.status, o.courier || '', o.trackingNumber || '']),
    ]);
    if (r.total > 100) toast(`Exported first 100 of ${r.total} orders`, 'error');
  }

  return (
    <div>
      <PageHead eyebrow="Sales" title="Orders" sub={`${total} order(s)`}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={exportCSV} disabled={busy}>{busy ? 'Exporting…' : 'Export CSV'}</button>
      </PageHead>
      <div className="card">
        <form className="adm-toolbar" onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input" placeholder="Search order no, customer, email, phone, tracking…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 300 }} />
          <select className="select" value={status} onChange={(e) => { setStatus(e.target.value); load(1, q, e.target.value); }} aria-label="Status filter">
            <option value="">All statuses</option>
            {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
          </select>
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
        </form>
        {loading ? <div className="skeleton" style={{ height: 220 }} />
          : !rows.length ? <Empty text="No orders yet. Orders placed on the storefront appear here." />
          : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th><th>Date</th><th /></tr></thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o._id}>
                    <td><Link href={`/admin/orders/${o._id}`} className="gold">{o.orderNumber}</Link></td>
                    <td>{o.customer?.name || '—'}<div className="muted" style={{ fontSize: 12 }}>{o.customer?.email || ''}</div></td>
                    <td>{(o.items || []).reduce((s, i) => s + i.qty, 0)}</td>
                    <td>{fmtPKR(o.total)}</td>
                    <td><Badge value={o.paymentStatus} /><div className="muted" style={{ fontSize: 12 }}>{o.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online'}</div></td>
                    <td><Badge value={o.status} /></td>
                    <td>{fmtDate(o.createdAt)}</td>
                    <td><Link href={`/admin/orders/${o._id}`} className="btn btn-ghost btn-sm">Open</Link></td>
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
