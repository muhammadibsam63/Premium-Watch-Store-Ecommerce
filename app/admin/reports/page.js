'use client';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAdminPage, useAdminData, adminApi, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel, Empty, PageHead, RangeTabs, PrintButton } from '@/components/admin/ui';
import { fmtPKR } from '@/lib/utils';
import ApiDownloadLink from '@/components/ApiDownloadLink';

function ReportsPage() {
  const { user, denied, loading } = useAdminPage('reports');
  const sp = useSearchParams();
  const range = ['7', '30', '90', 'all'].includes(sp?.get('range')) ? sp.get('range') : '30';
  const { data, loading: dataLoading, error } = useAdminData(
    () => adminApi(`/api/admin/reports?range=${range}`), [range], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="reports" role={user.role} />;
  if (error) return <AdminError error={error} />;
  const rows = data?.rows || [];
  const totals = data?.totals || { orders: 0, revenue: 0, discounts: 0, shipping: 0, cancelled: 0 };

  return (
    <div>
      <PageHead eyebrow="Overview" title="Reports & Analytics" sub="Daily sales from real orders. Revenue excludes cancelled and refunded orders. CSV exports are generated server-side; Print / Save PDF renders this page.">
        <RangeTabs range={range} base="/admin/reports" />
        <Link href="/admin/analytics" className="btn btn-ghost btn-sm">Analytics detail</Link>
        <PrintButton label="Print / Save PDF" />
      </PageHead>
      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat-card"><p className="muted">Revenue</p><h2>{fmtPKR(totals.revenue)}</h2></div>
        <div className="stat-card"><p className="muted">Orders</p><h2>{totals.orders}</h2></div>
        <div className="stat-card"><p className="muted">Discounts given</p><h2>{fmtPKR(totals.discounts)}</h2></div>
        <div className="stat-card"><p className="muted">Shipping collected</p><h2>{fmtPKR(totals.shipping)}</h2></div>
        <div className="stat-card"><p className="muted">Cancelled / refunded</p><h2>{totals.cancelled}</h2></div>
      </div>
      <section className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginTop: 0 }}>Generate report</h3>
        <p className="muted" style={{ fontSize: 14 }}>
          Server-generated CSV from live records for the selected period
          ({range === 'all' ? 'all time' : `last ${range} days`}); inventory and customers are current snapshots.
        </p>
        <div className="flex gap" style={{ flexWrap: 'wrap' }}>
          {[['sales', 'Sales by day CSV'], ['orders', 'Orders CSV'], ['customers', 'Customers CSV'], ['inventory', 'Inventory CSV']].map(([type, label]) => (
            <ApiDownloadLink key={type} className="btn btn-gold btn-sm"
              path={`/api/admin/reports?range=${range}&format=csv&type=${type}`}
              filename={`aureve-${type}-report.csv`}>{label}</ApiDownloadLink>
          ))}
          <PrintButton label="Order report — Print / Save PDF" className="btn btn-ghost btn-sm" />
        </div>
      </section>
      <section className="card invoice">
        <h3 style={{ marginTop: 0 }}>AUREVÉ — Sales by day ({range === 'all' ? 'all time' : `last ${range} days`})</h3>
        {!rows.length ? <Empty text="No orders in this period." /> : (
          <div className="table-wrap"><table className="tbl">
            <thead><tr><th>Day</th><th>Orders</th><th>Revenue</th><th>Discounts</th><th>Shipping</th><th>Cancelled</th><th>COD</th><th>Online</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.day}>
                  <td>{r.day}</td><td>{r.orders}</td><td>{fmtPKR(r.revenue)}</td><td>{fmtPKR(r.discounts)}</td>
                  <td>{fmtPKR(r.shipping)}</td><td>{r.cancelled}</td><td>{r.cod}</td><td>{r.online}</td>
                </tr>
              ))}
              <tr>
                <td><strong>Total</strong></td><td><strong>{totals.orders}</strong></td>
                <td><strong className="gold">{fmtPKR(totals.revenue)}</strong></td>
                <td><strong>{fmtPKR(totals.discounts)}</strong></td><td><strong>{fmtPKR(totals.shipping)}</strong></td>
                <td><strong>{totals.cancelled}</strong></td><td /><td />
              </tr>
            </tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <ReportsPage />
    </Suspense>
  );
}
