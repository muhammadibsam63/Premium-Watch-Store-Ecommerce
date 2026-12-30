import { adminPage, ser } from '../_guard';
import Link from 'next/link';
import { DeniedPanel, Empty, PageHead, RangeTabs, CsvButton, Badge } from '@/components/admin/ui';
import { connectDB } from '@/lib/db';
import { ActivityLog, AnalyticsEvent, Order, Coupon, Product, User } from '@/lib/models';
import { fmtPKR, ORDER_STATUSES } from '@/lib/utils';

export const dynamic = 'force-dynamic';
const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

export default async function Page({ searchParams }) {
  const { user, denied } = await adminPage('analytics');
  if (denied) return <DeniedPanel perm="analytics" role={user.role} />;
  const sp = await searchParams;
  const range = ['7', '30', '90', 'all'].includes(sp?.range) ? sp.range : '30';
  const since = range === 'all' ? null : new Date(Date.now() - Number(range) * 86400000);
  await connectDB();
  const evFilter = since ? { createdAt: { $gte: since } } : {};
  const [byType, topViewed, allOrders, coupons, customerCount, pendingCustomers, newCustomers, productCount,
    bestSellers, lowStock, recentActivity] = await Promise.all([
    AnalyticsEvent.aggregate([{ $match: evFilter }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
    AnalyticsEvent.aggregate([
      { $match: { ...evFilter, type: 'product_view', productSlug: { $ne: null } } },
      { $group: { _id: '$productSlug', views: { $sum: 1 } } }, { $sort: { views: -1 } }, { $limit: 10 },
    ]),
    Order.find(since ? { createdAt: { $gte: since } } : {}).select('total status couponCode createdAt').lean(),
    Coupon.find().select('code usedCount type value active').sort({ usedCount: -1 }).lean(),
    User.countDocuments({ role: 'customer', status: { $ne: 'pending' } }),
      User.countDocuments({ role: 'customer', status: 'pending' }),
    User.countDocuments({ role: 'customer', status: { $ne: 'pending' }, ...(since ? { createdAt: { $gte: since } } : {}) }),
    Product.countDocuments(),
    Product.find({ soldCount: { $gt: 0 } }).sort({ soldCount: -1 }).limit(6)
      .select('name slug soldCount price salePrice images stock').lean(),
    Product.find({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } })
      .sort({ stock: 1 }).limit(10).select('name slug sku stock lowStockThreshold').lean(),
    ActivityLog.find().sort({ createdAt: -1 }).limit(8).lean(),
  ]);
  const orders = allOrders.filter((o) => !['cancelled', 'refunded'].includes(o.status));
  const distribution = ORDER_STATUSES
    .map((status) => ({ status, count: allOrders.filter((o) => o.status === status).length }))
    .filter((r) => r.count > 0);
  const maxDist = Math.max(1, ...distribution.map((r) => r.count));
  const trend = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    trend.push({ day: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }), revenue: 0, orders: 0 });
  }
  const trendMap = new Map(trend.map((d) => [d.day, d]));
  for (const o of orders) {
    const row = trendMap.get(new Date(o.createdAt).toISOString().slice(0, 10));
    if (row) { row.revenue += o.total || 0; row.orders++; }
  }
  const maxTrend = Math.max(1, ...trend.map((d) => d.revenue));
  const events = Object.fromEntries(byType.map((r) => [r._id, r.count]));
  const views = events.product_view || events.page_view || 0;
  const revenue = orders.reduce((s, o) => s + (o.total || 0), 0);
  const names = topViewed.length ? await Product.find({ slug: { $in: topViewed.map((t) => t._id) } }).select('slug name').lean() : [];
  const nameMap = Object.fromEntries(names.map((p) => [p.slug, p.name]));
  const funnel = [
    ['Product / page views', views],
    ['Added to cart', events.add_to_cart || 0],
    ['Checkout started', events.checkout_start || 0],
    ['Orders completed', events.order_complete || 0],
  ];
  const maxFunnel = Math.max(1, ...funnel.map(([, v]) => v));
  const conversion = views ? ((events.order_complete || 0) / views * 100) : 0;

  return (
    <div>
      <PageHead eyebrow="Reports & Analytics" title="Analytics" sub="Real tracked events and orders. If a counter is zero, no such event has been recorded in this period.">
        <RangeTabs range={range} base="/admin/analytics" />
        <CsvButton filename={`aureve-analytics-${range}.csv`} rows={[
          ['metric', 'value'],
          ['range', range], ['views', views], ['add_to_cart', events.add_to_cart || 0],
          ['checkout_start', events.checkout_start || 0], ['order_complete', events.order_complete || 0],
          ['conversion_pct', conversion.toFixed(2)], ['revenue', revenue], ['orders', orders.length],
          ['aov', orders.length ? Math.round(revenue / orders.length) : 0],
          [], ['top_viewed_product', 'views'],
          ...topViewed.map((t) => [nameMap[t._id] || t._id, t.views]),
          [], ['coupon', 'used'],
          ...coupons.map((c) => [c.code, c.usedCount]),
        ]} />
      </PageHead>

      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat-card"><p className="muted">Views</p><h2>{views}</h2></div>
        <div className="stat-card"><p className="muted">Conversion (view → order)</p><h2>{conversion.toFixed(2)}%</h2></div>
        <div className="stat-card"><p className="muted">Revenue</p><h2>{fmtPKR(revenue)}</h2></div>
        <div className="stat-card"><p className="muted">Orders</p><h2>{orders.length}</h2></div>
        <div className="stat-card"><p className="muted">Average order value</p><h2>{orders.length ? fmtPKR(Math.round(revenue / orders.length)) : '—'}</h2></div>
        <div className="stat-card"><p className="muted">Orders with coupon</p><h2>{orders.filter((o) => o.couponCode).length}</h2></div>
        <div className="stat-card"><p className="muted">Customers</p><h2>{customerCount}</h2><p className="muted" style={{ fontSize: 12 }}>{newCustomers} joined in this period · {pendingCustomers} pending verification (excluded)</p></div>
        <div className="stat-card"><p className="muted">Products</p><h2>{productCount}</h2><p className="muted" style={{ fontSize: 12 }}>{lowStock.length} at/below low-stock threshold</p></div>
        <div className="stat-card"><p className="muted">All orders (incl. cancelled)</p><h2>{allOrders.length}</h2><p className="muted" style={{ fontSize: 12 }}>{allOrders.length - orders.length} cancelled/refunded</p></div>
      </div>

      <section className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginTop: 0 }}>Sales trend — last 14 days</h3>
        {!orders.length && <p className="muted">No valid orders in this period yet, so the trend is empty.</p>}
        <div className="adm-trend" role="img" aria-label="Revenue by day, last 14 days">
          {trend.map((d) => (
            <div key={d.day} className="adm-trend-col" title={`${d.label}: ${fmtPKR(d.revenue)} · ${d.orders} order(s)`}>
              <span className="adm-trend-val">{d.revenue ? `${Math.round(d.revenue / 1000)}k` : ''}</span>
              <span className="adm-trend-bar" style={{ height: `${Math.max(3, (d.revenue / maxTrend) * 100)}%` }} />
              <span className="adm-trend-label">{d.label}</span>
            </div>
          ))}
        </div>
      </section>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 18 }}>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Order distribution</h3>
          {!distribution.length ? <Empty text="No orders in this period." /> : distribution.map((r) => (
            <div key={r.status} style={{ marginBottom: 12 }}>
              <div className="flex" style={{ justifyContent: 'space-between' }}>
                <Badge value={r.status} /><strong>{r.count}</strong>
              </div>
              <div className="adm-bar-track"><div className="adm-bar-fill" style={{ width: `${Math.max(2, (r.count / maxDist) * 100)}%` }} /></div>
            </div>
          ))}
        </section>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Best sellers</h3>
          {!bestSellers.length ? <Empty text="No products have sold yet." /> : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Product</th><th>Sold</th><th>Price</th><th>Stock</th></tr></thead>
              <tbody>{ser(bestSellers).map((p) => (
                <tr key={p._id}><td>{p.name}</td><td>{p.soldCount}</td>
                  <td>{fmtPKR(p.salePrice || p.price)}</td><td>{p.stock}</td></tr>))}
              </tbody>
            </table></div>
          )}
        </section>
      </div>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 18 }}>
        <section className="card">
          <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Low stock</h3><Link href="/admin/inventory?level=low" className="gold">Inventory →</Link>
          </div>
          {!lowStock.length ? <Empty text="Nothing at or below its low-stock threshold." /> : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Product</th><th>SKU</th><th>Stock</th><th>Threshold</th></tr></thead>
              <tbody>{ser(lowStock).map((p) => (
                <tr key={p._id}><td>{p.name}</td><td>{p.sku}</td>
                  <td>{p.stock === 0 ? <span className="badge badge-red">out</span> : p.stock}</td>
                  <td>{p.lowStockThreshold}</td></tr>))}
              </tbody>
            </table></div>
          )}
        </section>
        <section className="card">
          <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Recent activity</h3><Link href="/admin/logs" className="gold">Activity Logs →</Link>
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

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 18 }}>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Funnel</h3>
          {funnel.map(([label, v]) => (
            <div key={label} style={{ marginBottom: 14 }}>
              <div className="flex" style={{ justifyContent: 'space-between' }}><span>{label}</span><strong>{v}</strong></div>
              <div className="adm-bar-track">
                <div className="adm-bar-fill" style={{ width: `${Math.max(1, (v / maxFunnel) * 100)}%` }} />
              </div>
            </div>
          ))}
          {Object.keys(events).length > 0 && (
            <p className="muted" style={{ fontSize: 13 }}>All event types: {Object.entries(events).map(([k, v]) => `${k} (${v})`).join(' · ')}</p>
          )}
        </section>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Most viewed products</h3>
          {!topViewed.length ? <Empty text="No product views tracked in this period." /> : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Product</th><th>Views</th></tr></thead>
              <tbody>{topViewed.map((t) => (
                <tr key={t._id}><td>{nameMap[t._id] || t._id}</td><td>{t.views}</td></tr>
              ))}</tbody>
            </table></div>
          )}
        </section>
      </div>

      <section className="card">
        <h3 style={{ marginTop: 0 }}>Coupon usage</h3>
        {!coupons.length ? <Empty text="No coupons created yet." /> : (
          <div className="table-wrap"><table className="tbl">
            <thead><tr><th>Code</th><th>Type</th><th>Value</th><th>Times used</th><th>Active</th></tr></thead>
            <tbody>{ser(coupons).map((c) => (
              <tr key={c._id}>
                <td>{c.code}</td><td><Badge value={c.type} /></td><td>{c.value}</td><td>{c.usedCount}</td>
                <td>{c.active ? <span className="badge badge-green">yes</span> : <span className="badge">no</span>}</td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
