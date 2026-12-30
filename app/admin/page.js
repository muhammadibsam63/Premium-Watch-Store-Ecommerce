import Link from 'next/link';
import { connectDB } from '@/lib/db';
import { Order, User, Product, ActivityLog, Collection } from '@/lib/models';
import { fmtPKR } from '@/lib/utils';
import { adminPage, ser } from './_guard';
import { Badge, Empty, PageHead, RangeTabs } from '@/components/admin/ui';
const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

export const dynamic = 'force-dynamic';

export default async function AdminDashboard({ searchParams }) {
  const { user, denied } = await adminPage('dashboard');
  if (denied) return <p className="card" style={{ margin: 40 }}>Your role ({user.role.replace(/_/g, ' ')}) cannot access the dashboard.</p>;
  const sp = await searchParams;
  const range = ['7', '30', '90', 'all'].includes(sp?.range) ? sp.range : '30';
  const since = range === 'all' ? null : new Date(Date.now() - Number(range) * 86400000);
  await connectDB();
  const dateFilter = since ? { createdAt: { $gte: since } } : {};

  const [orders, customerCount, pendingCustomers, productCount, lowStock, outOfStock, recentOrders, recentActivity, bestSellers, collections] = await Promise.all([
    Order.find(dateFilter).select('total status createdAt items').lean(),
    User.countDocuments({ role: 'customer', status: { $ne: 'pending' } }),
    User.countDocuments({ role: 'customer', status: 'pending' }),
    Product.countDocuments(),
    Product.countDocuments({ $expr: { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', '$lowStockThreshold'] }] } }),
    Product.countDocuments({ stock: 0 }),
    Order.find().sort({ createdAt: -1 }).limit(8).lean(),
    ActivityLog.find().sort({ createdAt: -1 }).limit(8).lean(),
    Product.find({ soldCount: { $gt: 0 } }).sort({ soldCount: -1 }).limit(6).select('name slug soldCount price salePrice images').lean(),
    Collection.find().select('name slug').lean(),
  ]);

  const valid = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status));
  const revenue = valid.reduce((s, o) => s + (o.total || 0), 0);
  const aov = valid.length ? Math.round(revenue / valid.length) : 0;
  const count = (st) => orders.filter((o) => o.status === st).length;
  const pending = count('pending') + count('confirmed') + count('processing') + count('packed');
  const completed = count('delivered');
  const cancelled = count('cancelled');

  // Revenue by day, last 14 days (real orders only)
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    days.push({ key: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }), revenue: 0, orders: 0 });
  }
  const dayMap = new Map(days.map((d) => [d.key, d]));
  for (const o of valid) {
    const key = new Date(o.createdAt).toISOString().slice(0, 10);
    const row = dayMap.get(key);
    if (row) { row.revenue += o.total || 0; row.orders++; }
  }
  const maxRev = Math.max(1, ...days.map((d) => d.revenue));
  const W = 840, H = 220, PAD = 8, bw = (W - PAD * 2) / days.length;

  // Sales by collection (from order line slugs → product collection)
  const lineSlugs = [...new Set(valid.flatMap((o) => (o.items || []).map((i) => i.slug).filter(Boolean)))];
  const slugProducts = lineSlugs.length ? await Product.find({ slug: { $in: lineSlugs } }).select('slug collectionSlug').lean() : [];
  const slugToCollection = Object.fromEntries(slugProducts.map((p) => [p.slug, p.collectionSlug || 'Uncategorised']));
  const collName = Object.fromEntries(collections.map((c) => [c.slug, c.name]));
  const byCollection = new Map();
  for (const o of valid) for (const i of o.items || []) {
    const key = i.customConfig ? 'Custom builds' : (collName[slugToCollection[i.slug]] || slugToCollection[i.slug] || 'Other');
    const r = byCollection.get(key) || { name: key, revenue: 0, units: 0 };
    r.revenue += (i.unitPrice || 0) * (i.qty || 0); r.units += i.qty || 0;
    byCollection.set(key, r);
  }
  const collectionRows = [...byCollection.values()].sort((a, b) => b.revenue - a.revenue);
  const maxColl = Math.max(1, ...collectionRows.map((r) => r.revenue));

  const stats = [
    ['Revenue', fmtPKR(revenue), `${range === 'all' ? 'all time' : `last ${range} days`}, excl. cancelled/refunded`],
    ['Orders', orders.length, `${pending} in progress · ${completed} delivered · ${cancelled} cancelled`],
    ['Average order value', fmtPKR(aov), 'across valid orders'],
    ['Customers', customerCount, pendingCustomers ? `registered accounts · ${pendingCustomers} pending verification` : 'registered accounts'],
    ['Products', productCount, `${lowStock} low stock · ${outOfStock} out of stock`],
    ['Pending fulfilment', pending, 'pending → packed'],
  ];

  return (
    <div>
      <PageHead eyebrow="Control Center" title="Dashboard" sub={`Welcome back, ${user.name}. Real figures from the live database — nothing estimated.`}>
        <RangeTabs range={range} base="/admin" />
      </PageHead>

      <div className="stat-grid" style={{ marginBottom: 18 }}>
        {stats.map(([label, value, hint]) => (
          <div key={label} className="stat-card">
            <p className="muted" style={{ margin: 0 }}>{label}</p>
            <h2 style={{ margin: '6px 0' }}>{value}</h2>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>{hint}</p>
          </div>
        ))}
      </div>

      {(lowStock > 0 || outOfStock > 0) && (
        <p className="card adm-alert" style={{ marginBottom: 18 }}>
          ⚠ Inventory attention: <strong>{outOfStock}</strong> product(s) out of stock, <strong>{lowStock}</strong> at or below their low-stock threshold.{' '}
          <Link href="/admin/inventory?level=low" className="gold">Review inventory →</Link>
        </p>
      )}

      <section className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginTop: 0 }}>Revenue — last 14 days</h3>
        {valid.length === 0 && <p className="muted">No valid orders in this period yet, so the chart is empty.</p>}
        <svg className="adm-chart" viewBox={`0 0 ${W} ${H + 34}`} role="img" aria-label="Revenue by day bar chart">
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <line key={f} x1={PAD} y1={H - (H - 30) * f} x2={W - PAD} y2={H - (H - 30) * f}
              stroke="rgba(120,95,40,.18)" strokeDasharray="3 5" />
          ))}
          {days.map((d, i) => {
            const h = Math.max(2, (d.revenue / maxRev) * (H - 30));
            const x = PAD + i * bw;
            return (
              <g key={d.key}>
                <title>{`${d.label}: ${fmtPKR(d.revenue)} · ${d.orders} order(s)`}</title>
                <rect x={x + 3} y={H - h} width={bw - 6} height={h} rx={3} fill="url(#goldGrad)" opacity={d.revenue ? 1 : 0.25} />
                {d.revenue > 0 && <text x={x + bw / 2} y={H - h - 6} textAnchor="middle" fontSize="10" fill="#8A6D2F">{Math.round(d.revenue / 1000)}k</text>}
                <text x={x + bw / 2} y={H + 18} textAnchor="middle" fontSize="10" fill="#6E7568">{d.label}</text>
              </g>
            );
          })}
          <defs>
            <linearGradient id="goldGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E8CC91" /><stop offset="100%" stopColor="#A98B50" />
            </linearGradient>
          </defs>
          <line x1={PAD} y1={H} x2={W - PAD} y2={H} stroke="rgba(120,95,40,.4)" />
        </svg>
      </section>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 18 }}>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Sales by collection</h3>
          {!collectionRows.length ? <Empty text="No sales in this period yet." /> : collectionRows.map((r) => (
            <div key={r.name} style={{ marginBottom: 14 }}>
              <div className="flex" style={{ justifyContent: 'space-between' }}>
                <span>{r.name}</span><span className="muted">{fmtPKR(r.revenue)} · {r.units} unit(s)</span>
              </div>
              <div className="adm-bar-track">
                <div className="adm-bar-fill" style={{ width: `${Math.max(2, (r.revenue / maxColl) * 100)}%` }} />
              </div>
            </div>
          ))}
        </section>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Best sellers</h3>
          {!bestSellers.length ? <Empty text="No products have sold yet." /> : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Product</th><th>Sold</th><th>Price</th></tr></thead>
              <tbody>{ser(bestSellers).map((p) => (
                <tr key={p._id}>
                  <td><div className="flex gap" style={{ alignItems: 'center' }}>
                    {p.images?.[0]?.url && <img src={p.images[0].url} alt="" style={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 6 }} />}
                    <span>{p.name}</span></div></td>
                  <td>{p.soldCount}</td><td>{fmtPKR(p.salePrice || p.price)}</td>
                </tr>))}
              </tbody>
            </table></div>
          )}
        </section>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="card">
          <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Recent orders</h3><Link href="/admin/orders" className="gold">All orders →</Link>
          </div>
          {!recentOrders.length ? <Empty text="No orders yet." /> : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
              <tbody>{ser(recentOrders).map((o) => (
                <tr key={o._id}>
                  <td><Link href={`/admin/orders/${o._id}`} className="gold">{o.orderNumber}</Link></td>
                  <td>{o.customer?.name || '—'}</td><td>{fmtPKR(o.total)}</td><td><Badge value={o.status} /></td>
                </tr>))}
              </tbody>
            </table></div>
          )}
        </section>
        <section className="card">
          <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Recent activity</h3><Link href="/admin/logs" className="gold">All logs →</Link>
          </div>
          {!recentActivity.length ? <Empty text="No admin activity recorded yet." /> : (
            <div className="adm-activity">
              {ser(recentActivity).map((a) => (
                <p key={a._id} className="adm-activity-item" style={{ margin: 0 }}>
                  <Badge value={a.action} /> <strong>{a.entity}</strong>{a.details ? ` — ${a.details}` : ''}
                  <span className="muted" style={{ display: 'block', fontSize: 12 }}>{a.actor} · {fmtDate(a.createdAt)}</span>
                </p>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
