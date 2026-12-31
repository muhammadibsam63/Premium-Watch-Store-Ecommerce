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
    bestSellers, lowStock, recentActivity, rangeCustomers, catalogue] = await Promise.all([
    AnalyticsEvent.aggregate([{ $match: evFilter }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
    AnalyticsEvent.aggregate([
      { $match: { ...evFilter, type: 'product_view', productSlug: { $ne: null } } },
      { $group: { _id: '$productSlug', views: { $sum: 1 } } }, { $sort: { views: -1 } }, { $limit: 10 },
    ]),
    Order.find(since ? { createdAt: { $gte: since } } : {}).select('total status couponCode createdAt items').lean(),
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
    User.find({ role: 'customer', status: { $ne: 'pending' }, ...(since ? { createdAt: { $gte: since } } : {}) })
      .select('createdAt').lean(),
    Product.find().select('slug name collectionSlug').lean(),
  ]);
  const orders = allOrders.filter((o) => !['cancelled', 'refunded'].includes(o.status));
  const distribution = ORDER_STATUSES
    .map((status) => ({ status, count: allOrders.filter((o) => o.status === status).length }))
    .filter((r) => r.count > 0);
  const maxDist = Math.max(1, ...distribution.map((r) => r.count));
  const events = Object.fromEntries(byType.map((r) => [r._id, r.count]));
  const views = events.product_view || 0;
  const revenue = orders.reduce((s, o) => s + (o.total || 0), 0);
  const names = topViewed.length ? await Product.find({ slug: { $in: topViewed.map((t) => t._id) } }).select('slug name').lean() : [];
  const nameMap = Object.fromEntries(names.map((p) => [p.slug, p.name]));
  const funnel = [
    ['Product views', views],
    ['Added to cart', events.add_to_cart || 0],
    ['Checkout started', events.checkout_start || 0],
    ['Orders completed', events.order_complete || 0],
  ];
  const maxFunnel = Math.max(1, ...funnel.map(([, v]) => v));
  /* Conversion is shown ONLY from genuinely collected events:
     product_view (ProductDetail) and order_complete (checkout, server).
     With no views, or orders that predate event capture, the honest
     state is "collecting data" — never an invented percentage. */
  const orderEvents = events.order_complete || 0;
  const conversionReady = views > 0 && (orderEvents > 0 || orders.length === 0);
  const conversion = conversionReady ? (orderEvents / views * 100) : null;

  /* Range-aware buckets: daily for 7/30, weekly for 90, monthly for all. */
  const bucketMs = range === 'all' ? null : range === '90' ? 7 * 86400000 : 86400000;
  const bucketOf = (d) => {
    const x = new Date(d);
    if (!bucketMs) return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
    const start = since ? since.getTime() : 0;
    return String(Math.floor((x.getTime() - start) / bucketMs));
  };
  const bucketLabel = (key) => {
    if (!bucketMs) {
      const [y, m] = key.split('-');
      return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
    }
    const d = new Date(since.getTime() + Number(key) * bucketMs);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  };
  const bucketMap = new Map();
  const bucket = (d) => {
    const k = bucketOf(d);
    if (!bucketMap.has(k)) bucketMap.set(k, { key: k, label: bucketLabel(k), revenue: 0, orders: 0, customers: 0 });
    return bucketMap.get(k);
  };
  if (bucketMs && since) {
    const n = Math.ceil((Date.now() - since.getTime()) / bucketMs);
    for (let i = 0; i < n; i++) bucket(new Date(since.getTime() + i * bucketMs));
  }
  for (const o of orders) { const b = bucket(o.createdAt); b.revenue += o.total || 0; b.orders++; }
  for (const c of rangeCustomers) bucket(c.createdAt).customers++;
  const series = [...bucketMap.values()].sort((a, b) => (bucketMs ? Number(a.key) - Number(b.key) : a.key.localeCompare(b.key)));
  const maxSeriesRevenue = Math.max(1, ...series.map((d) => d.revenue));
  const maxSeriesOrders = Math.max(1, ...series.map((d) => d.orders));
  const maxSeriesCustomers = Math.max(1, ...series.map((d) => d.customers));
  let cumulativeCustomers = customerCount - newCustomers;
  for (const d of series) { cumulativeCustomers += d.customers; d.cumulative = cumulativeCustomers; }

  /* Top products + collection performance from real order lines. */
  const slugInfo = Object.fromEntries(catalogue.map((p) => [p.slug, p]));
  const productAgg = new Map(); const collectionAgg = new Map();
  for (const o of orders) for (const it of o.items || []) {
    const qty = it.qty || 0; const rev = (it.unitPrice || 0) * qty;
    const key = it.slug || it.name || 'unknown';
    const pa = productAgg.get(key) || { slug: key, name: it.name || slugInfo[key]?.name || key, qty: 0, revenue: 0 };
    pa.qty += qty; pa.revenue += rev; productAgg.set(key, pa);
    const col = slugInfo[key]?.collectionSlug || 'Unassigned';
    const ca = collectionAgg.get(col) || { collection: col, qty: 0, revenue: 0, orders: new Set() };
    ca.qty += qty; ca.revenue += rev; ca.orders.add(String(o._id)); collectionAgg.set(col, ca);
  }
  const viewsBySlug = Object.fromEntries(topViewed.map((v) => [v._id, v.views]));
  const topProducts = [...productAgg.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 8);
  const collectionPerf = [...collectionAgg.values()]
    .map((c) => ({ ...c, orderCount: c.orders.size }))
    .sort((a, b) => b.revenue - a.revenue);
  const maxCollectionRevenue = Math.max(1, ...collectionPerf.map((c) => c.revenue));

  return (
    <div>
      <PageHead eyebrow="HOUSE CONSOLE · Reports & Analytics" title="Analytics" sub="Real tracked events and orders. If a counter is zero, no such event has been recorded in this period.">
        <RangeTabs range={range} base="/admin/analytics" />
        <CsvButton filename={`aureve-analytics-${range}.csv`} rows={[
          ['metric', 'value'],
          ['range', range], ['views', views], ['add_to_cart', events.add_to_cart || 0],
          ['checkout_start', events.checkout_start || 0], ['order_complete', events.order_complete || 0],
          ['conversion_pct', conversion == null ? 'collecting data' : conversion.toFixed(2)], ['revenue', revenue], ['orders', orders.length],
          ['aov', orders.length ? Math.round(revenue / orders.length) : 0],
          [], ['top_viewed_product', 'views'],
          ...topViewed.map((t) => [nameMap[t._id] || t._id, t.views]),
          [], ['coupon', 'used'],
          ...coupons.map((c) => [c.code, c.usedCount]),
        ]} />
      </PageHead>

      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat-card"><p className="muted">Views</p><h2>{views}</h2></div>
        <div className="stat-card"><p className="muted">Conversion (product view → order)</p>
          {conversion == null
            ? <><h2 className="hc-collecting">Collecting data</h2>
                <p className="muted" style={{ fontSize: 12 }}>{views === 0
                  ? 'No product-view events recorded in this period yet.'
                  : 'Orders exist but no order-complete events were captured in this period, so no rate is shown.'}</p></>
            : <><h2>{conversion.toFixed(2)}%</h2>
                <p className="muted" style={{ fontSize: 12 }}>{orderEvents} order-complete event(s) ÷ {views} product views, both tracked live.</p></>}
        </div>
        <div className="stat-card"><p className="muted">Revenue</p><h2>{fmtPKR(revenue)}</h2></div>
        <div className="stat-card"><p className="muted">Orders</p><h2>{orders.length}</h2></div>
        <div className="stat-card"><p className="muted">Average order value</p><h2>{orders.length ? fmtPKR(Math.round(revenue / orders.length)) : '—'}</h2></div>
        <div className="stat-card"><p className="muted">Orders with coupon</p><h2>{orders.filter((o) => o.couponCode).length}</h2></div>
        <div className="stat-card"><p className="muted">Customers</p><h2>{customerCount}</h2><p className="muted" style={{ fontSize: 12 }}>{newCustomers} joined in this period · {pendingCustomers} pending verification (excluded)</p></div>
        <div className="stat-card"><p className="muted">Products</p><h2>{productCount}</h2><p className="muted" style={{ fontSize: 12 }}>{lowStock.length} at/below low-stock threshold</p></div>
        <div className="stat-card"><p className="muted">All orders (incl. cancelled)</p><h2>{allOrders.length}</h2><p className="muted" style={{ fontSize: 12 }}>{allOrders.length - orders.length} cancelled/refunded</p></div>
      </div>

      <section className="card hc-chart-card" style={{ marginBottom: 18 }}>
        <div className="hc-chart-head">
          <div>
            <p className="hc-eyebrow">Revenue · Orders</p>
            <h3 style={{ margin: 0 }}>House performance</h3>
          </div>
          <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>
            {range === 'all' ? 'Monthly, all time' : range === '90' ? 'Weekly, last 90 days' : `Daily, last ${range} days`}
            {' '}· valid orders only (cancelled/refunded excluded)
          </p>
        </div>
        {!orders.length
          ? <Empty text="No valid orders in this period yet — the chart will draw itself from real orders." />
          : (
            <div className="hc-bars" role="img" aria-label="Revenue and orders over the selected period">
              {series.map((d) => (
                <div key={d.key} className="hc-bar-col" tabIndex={0}
                  data-tip={`${d.label} — ${fmtPKR(d.revenue)} · ${d.orders} order(s) · ${d.customers} new customer(s)`}>
                  <span className="hc-bar-orders" style={{ height: `${Math.max(2, (d.orders / maxSeriesOrders) * 55)}%` }} />
                  <span className="hc-bar-revenue" style={{ height: `${Math.max(2, (d.revenue / maxSeriesRevenue) * 100)}%` }} />
                  <span className="hc-bar-label">{d.label}</span>
                </div>
              ))}
            </div>
          )}
        <p className="hc-legend"><span className="hc-swatch is-revenue" /> Revenue
          <span className="hc-swatch is-orders" /> Orders (scaled to its own peak)</p>
      </section>

      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 18 }}>
        <section className="card hc-chart-card">
          <p className="hc-eyebrow">Customers</p>
          <h3 style={{ marginTop: 0 }}>Customer growth</h3>
          {!rangeCustomers.length
            ? <Empty text="No new verified customers registered in this period." />
            : (
              <div className="hc-bars is-short" role="img" aria-label="New customers over the selected period">
                {series.map((d) => (
                  <div key={d.key} className="hc-bar-col" tabIndex={0}
                    data-tip={`${d.label} — ${d.customers} new · ${d.cumulative} total verified customers`}>
                    <span className="hc-bar-customers" style={{ height: `${Math.max(2, (d.customers / maxSeriesCustomers) * 100)}%` }} />
                    <span className="hc-bar-label">{d.label}</span>
                  </div>
                ))}
              </div>
            )}
          <p className="muted" style={{ fontSize: 12.5 }}>
            {newCustomers} joined in this period · {customerCount} verified customers in total
            {pendingCustomers ? ` · ${pendingCustomers} pending verification (excluded)` : ''}
          </p>
        </section>
        <section className="card hc-chart-card">
          <p className="hc-eyebrow">Collections</p>
          <h3 style={{ marginTop: 0 }}>Collection performance</h3>
          {!collectionPerf.length
            ? <Empty text="No order lines in this period, so no collection has revenue yet." />
            : collectionPerf.map((c) => (
              <div key={c.collection} className="hc-col-row" tabIndex={0}
                data-tip={`${c.collection} — ${fmtPKR(c.revenue)} · ${c.qty} piece(s) · ${c.orderCount} order(s)`}>
                <div className="flex" style={{ justifyContent: 'space-between', gap: 12 }}>
                  <span className="hc-col-name">{c.collection}</span>
                  <strong>{fmtPKR(c.revenue)}</strong>
                </div>
                <div className="adm-bar-track"><div className="adm-bar-fill hc-fill" style={{ width: `${Math.max(2, (c.revenue / maxCollectionRevenue) * 100)}%` }} /></div>
                <p className="muted" style={{ fontSize: 12, margin: '4px 0 0' }}>{c.qty} piece(s) · {c.orderCount} order(s) in this period</p>
              </div>
            ))}
        </section>
      </div>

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
          <h3 style={{ marginTop: 0 }}>Top products — this period</h3>
          {!topProducts.length ? <Empty text="No products sold in this period yet." /> : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Product</th><th>Sold</th><th>Revenue</th><th>Views</th></tr></thead>
              <tbody>{topProducts.map((p) => (
                <tr key={p.slug}><td>{p.name}</td><td>{p.qty}</td>
                  <td>{fmtPKR(p.revenue)}</td><td>{viewsBySlug[p.slug] ?? '—'}</td></tr>))}
              </tbody>
            </table></div>
          )}
          <p className="muted" style={{ fontSize: 12 }}>Sold and revenue come from real order lines in the selected period; views are tracked product-view events.</p>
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
          {views === 0 && orderEvents === 0 && (
            <p className="muted" style={{ fontSize: 13 }}>Collecting data — product views, cart adds, checkout starts and completed orders are tracked live; this funnel fills as shoppers use the store.</p>
          )}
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
