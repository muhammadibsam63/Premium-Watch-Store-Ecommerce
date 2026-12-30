import { adminPage } from '../_guard';
import Link from 'next/link';
import { DeniedPanel, Empty, PageHead, RangeTabs, PrintButton } from '@/components/admin/ui';
import { connectDB } from '@/lib/db';
import { Order } from '@/lib/models';
import { fmtPKR } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }) {
  const { user, denied } = await adminPage('reports');
  if (denied) return <DeniedPanel perm="reports" role={user.role} />;
  const sp = await searchParams;
  const range = ['7', '30', '90', 'all'].includes(sp?.range) ? sp.range : '30';
  await connectDB();
  const filter = range === 'all' ? {} : { createdAt: { $gte: new Date(Date.now() - Number(range) * 86400000) } };
  const orders = await Order.find(filter).select('total status paymentMethod discount shippingFee createdAt').lean();
  const byDay = new Map();
  for (const o of orders) {
    const day = new Date(o.createdAt).toISOString().slice(0, 10);
    const r = byDay.get(day) || { day, orders: 0, revenue: 0, discounts: 0, shipping: 0, cancelled: 0, cod: 0, online: 0 };
    r.orders++;
    if (['cancelled', 'refunded'].includes(o.status)) r.cancelled++;
    else { r.revenue += o.total || 0; r.discounts += o.discount || 0; r.shipping += o.shippingFee || 0; }
    if (o.paymentMethod === 'cod') r.cod++; else r.online++;
    byDay.set(day, r);
  }
  const rows = [...byDay.values()].sort((a, b) => b.day.localeCompare(a.day));
  const totals = rows.reduce((t, r) => ({
    orders: t.orders + r.orders, revenue: t.revenue + r.revenue, discounts: t.discounts + r.discounts,
    shipping: t.shipping + r.shipping, cancelled: t.cancelled + r.cancelled,
  }), { orders: 0, revenue: 0, discounts: 0, shipping: 0, cancelled: 0 });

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
            <a key={type} className="btn btn-gold btn-sm"
              href={`/api/admin/reports?range=${range}&format=csv&type=${type}`}>{label}</a>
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
