'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownRight, ArrowUpRight, Minus, ShoppingBag, PackageX,
  TriangleAlert, UserCheck, ClipboardList, ArrowRight,
} from 'lucide-react';
import { api, toast } from '@/components/admin/ui';
import { fmtPKR } from '@/lib/utils';

/* AUREVÉ COMMAND CENTER — Stream C dashboard.
   Every figure comes from /api/admin/dashboard (live Mongo aggregates,
   Asia/Karachi ranges, previous-period trends computed server-side).
   Layout: compact hero → KPI hierarchy (primary revenue / medium /
   secondary) → editorial chart + ranked top products → recent orders +
   customer activity → low stock + pending actions → collections /
   order status / inventory. No custom cursor. */

const RANGES = [['today', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['custom', 'Custom']];
const TZ = 'Asia/Karachi';

const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-GB', {
  day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ,
}) : '—');
const compactPKR = (n) => (Math.abs(n) >= 1000000 ? `PKR ${(n / 1000000).toFixed(1)}m`
  : Math.abs(n) >= 1000 ? `PKR ${Math.round(n / 1000)}k` : fmtPKR(n));

function relativeTime(d) {
  if (!d) return '—';
  const mins = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return fmtDateTime(d);
}

/* Real trend vs the previous equal-length period. No percentage is
   invented when the previous period was zero. */
function Trend({ current, previous, label = 'vs previous period', dark = false }) {
  if (previous == null) return null;
  if (!previous && !current) {
    return <span className={`cc-trend is-flat${dark ? ' on-dark' : ''}`}><Minus size={13} />No change {label}</span>;
  }
  if (!previous) {
    return <span className={`cc-trend is-up${dark ? ' on-dark' : ''}`}><ArrowUpRight size={13} />New this period · none {label}</span>;
  }
  const pct = ((current - previous) / previous) * 100;
  const flat = Math.abs(pct) < 0.05;
  const up = pct > 0;
  return (
    <span className={`cc-trend ${flat ? 'is-flat' : up ? 'is-up' : 'is-down'}${dark ? ' on-dark' : ''}`}>
      {flat ? <Minus size={13} /> : up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      {flat ? '0%' : `${up ? '+' : ''}${pct.toFixed(1)}%`} {label}
    </span>
  );
}

const STATUS_TONE = {
  delivered: 'green', paid: 'green', active: 'green', published: 'green',
  pending: 'gold', confirmed: 'gold', processing: 'gold', packed: 'gold',
  shipped: 'blue', out_for_delivery: 'blue',
  cancelled: 'red', refunded: 'red', returned: 'red', suspended: 'red',
};
function StatusBadge({ value }) {
  const v = String(value ?? '—');
  return <span className={`cc-badge is-${STATUS_TONE[v] || 'muted'}`}>{v.replace(/_/g, ' ')}</span>;
}

/* Editorial chart — thin emerald line, champagne peak/end accents,
   minimal grid, premium hover tooltip. Metric toggle lives above it. */
function EditorialChart({ points, metric }) {
  const [hover, setHover] = useState(null);
  const wrapRef = useRef(null);
  const W = 880; const H = 260; const PL = 10; const PR = 14; const PT = 22; const PB = 32;
  const values = points.map((p) => (metric === 'aov'
    ? (p.orders ? Math.round(p.revenue / p.orders) : 0)
    : p[metric] || 0));
  const max = Math.max(1, ...values);
  const peak = values.indexOf(Math.max(...values));
  const x = (i) => PL + (points.length <= 1 ? (W - PL - PR) / 2 : (i / (points.length - 1)) * (W - PL - PR));
  const y = (v) => PT + (1 - v / max) * (H - PT - PB);
  const format = metric === 'orders' ? (n) => `${n} order${n === 1 ? '' : 's'}` : compactPKR;

  /* Light Catmull-Rom smoothing for an editorial curve. */
  const line = useMemo(() => {
    const pts = values.map((v, i) => [x(i), y(v)]);
    if (pts.length < 3) return pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i]; const p1 = pts[i];
      const p2 = pts[i + 1]; const p3 = pts[i + 2] || p2;
      const clampY = (v) => Math.min(H - PB, Math.max(PT, v));
      const c1x = p1[0] + (p2[0] - p0[0]) / 6; const c1y = clampY(p1[1] + (p2[1] - p0[1]) / 6);
      const c2x = p2[0] - (p3[0] - p1[0]) / 6; const c2y = clampY(p2[1] - (p3[1] - p1[1]) / 6);
      d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, metric]);
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - PB} L${x(0).toFixed(1)},${H - PB} Z`;
  const labelEvery = Math.max(1, Math.ceil(points.length / 7));

  function onMove(e) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || points.length < 2) return;
    const ratio = (e.clientX - rect.left) / rect.width;
    const i = Math.round(ratio * (points.length - 1));
    setHover(Math.min(points.length - 1, Math.max(0, i)));
  }

  const hoverPoint = hover != null ? points[hover] : null;
  return (
    <div className="cc-chart-wrap" ref={wrapRef} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      <svg className="cc-chart" viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`${metric === 'aov' ? 'Average order value' : metric} chart, peak ${format(Math.max(...values))}`}>
        <defs>
          <linearGradient id="cc-chart-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(7,59,46,.22)" />
            <stop offset="55%" stopColor="rgba(201,168,92,.12)" />
            <stop offset="100%" stopColor="rgba(201,168,92,0)" />
          </linearGradient>
        </defs>
        {[0.5, 1].map((f) => (
          <g key={f}>
            <line x1={PL} y1={y(max * f)} x2={W - PR} y2={y(max * f)} className="cc-grid-line" />
            <text x={PL} y={y(max * f) - 5} className="cc-axis">{format(Math.round(max * f))}</text>
          </g>
        ))}
        <path d={area} fill="url(#cc-chart-fill)" />
        <path d={line} fill="none" className="cc-line" />
        {hover != null && (
          <line x1={x(hover)} y1={PT - 6} x2={x(hover)} y2={H - PB} className="cc-hover-line" />
        )}
        {values[peak] > 0 && (
          <circle cx={x(peak)} cy={y(values[peak])} r="4.5" className="cc-dot-peak" />
        )}
        <circle cx={x(points.length - 1)} cy={y(values[values.length - 1])} r="4" className="cc-dot-end" />
        {hover != null && (
          <circle cx={x(hover)} cy={y(values[hover])} r="5" className="cc-dot-hover" />
        )}
        {points.map((p, i) => (i % labelEvery === 0 || i === points.length - 1) && (
          <text key={p.key} x={x(i)} y={H - 9} textAnchor="middle" className="cc-axis">{p.label}</text>
        ))}
        <line x1={PL} y1={H - PB} x2={W - PR} y2={H - PB} className="cc-baseline" />
      </svg>
      {hoverPoint && (
        <div className="cc-tooltip" style={{ left: `${Math.min(88, Math.max(12, (hover / Math.max(1, points.length - 1)) * 100))}%` }}>
          <span>{hoverPoint.label}</span>
          <strong>{metric === 'orders' ? format(values[hover]) : fmtPKR(values[hover])}</strong>
          <em>{fmtPKR(hoverPoint.revenue)} · {hoverPoint.orders} order{hoverPoint.orders === 1 ? '' : 's'}</em>
        </div>
      )}
    </div>
  );
}

function Donut({ segments, total }) {
  const R = 52; const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <svg className="cc-donut" width="128" height="128" viewBox="0 0 128 128" role="img" aria-label="Inventory health">
      <circle cx="64" cy="64" r={R} fill="none" stroke="rgba(120,95,40,.14)" strokeWidth="13" />
      {total > 0 && segments.filter((s) => s.value > 0).map((s) => {
        const frac = s.value / total;
        const el = (
          <circle key={s.label} cx="64" cy="64" r={R} fill="none" stroke={s.color} strokeWidth="13"
            strokeDasharray={`${Math.max(0, frac * C - 2)} ${C}`} strokeDashoffset={-offset * C}
            transform="rotate(-90 64 64)"><title>{`${s.label}: ${s.value}`}</title></circle>
        );
        offset += frac;
        return el;
      })}
      <text x="64" y="61" textAnchor="middle" className="cc-donut-num">{total}</text>
      <text x="64" y="79" textAnchor="middle" className="cc-donut-cap">PRODUCTS</text>
    </svg>
  );
}

function Skeletons() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <div className="cc-kpis">
        <div className="skeleton cc-skel cc-skel-revenue" />
        <div className="cc-kpi-side">
          <div className="cc-kpi-medium-row">
            {Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton cc-skel" />)}
          </div>
          <div className="cc-kpi-secondary-row">
            {Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton cc-skel cc-skel-sm" />)}
          </div>
        </div>
      </div>
      <div className="cc-row">
        <div className="skeleton cc-skel cc-span-8" style={{ minHeight: 320 }} />
        <div className="skeleton cc-skel cc-span-4" style={{ minHeight: 320 }} />
      </div>
      <div className="cc-row">
        <div className="skeleton cc-skel cc-span-7" style={{ minHeight: 260 }} />
        <div className="skeleton cc-skel cc-span-5" style={{ minHeight: 260 }} />
      </div>
    </div>
  );
}

export default function DashboardClient({ userName, role }) {
  const [range, setRange] = useState('30');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [metric, setMetric] = useState('revenue');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());
  const seq = useRef(0);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async (r, f, t) => {
    const mine = ++seq.current;
    setLoading(true); setError('');
    try {
      const qs = new URLSearchParams({ range: r });
      if (r === 'custom') { qs.set('from', f); qs.set('to', t); }
      const d = await api(`/api/admin/dashboard?${qs}`);
      if (seq.current !== mine) return;
      setData(d);
    } catch (e) {
      if (seq.current !== mine) return;
      setError(e.message || 'Could not load the dashboard');
      toast(e.message || 'Could not load the dashboard', 'error');
    } finally {
      if (seq.current === mine) setLoading(false);
    }
  }, []);

  useEffect(() => { load('30', '', ''); }, [load]);

  function pickRange(r) {
    setRange(r);
    if (r !== 'custom') load(r, '', '');
    else if (from && to) load('custom', from, to);
  }
  function applyCustom(e) {
    e.preventDefault();
    if (!from || !to) return toast('Choose both a start and an end date', 'error');
    if (from > to) return toast('Start date must be on or before the end date', 'error');
    load('custom', from, to);
  }

  /* Time-aware greeting + date, always Asia/Karachi. */
  const pktHour = now ? Number(new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric', hour12: false, timeZone: TZ,
  }).format(now)) % 24 : null;
  const greeting = pktHour == null ? 'Welcome'
    : pktHour < 12 ? 'Good morning' : pktHour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = String(userName || 'Muhammad').trim().split(/\s+/)[0] || 'Muhammad';
  const dateLabel = now ? new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', timeZone: TZ,
  }).format(now).toUpperCase() : '—';

  const s = data?.stats;
  const prev = s?.previous;
  const inv = data?.inventory;
  const rangeLabel = data?.range?.label || 'Last 30 days';
  const hasSeries = (data?.series || []).some((p) => p.revenue > 0 || p.orders > 0);
  const maxColl = Math.max(1, ...(data?.salesByCollection || []).map((r) => r.revenue));
  const donutSegments = inv ? [
    { label: 'Healthy stock', value: inv.healthy, color: '#073B2E' },
    { label: 'Low stock', value: inv.lowStock, color: '#C9A85C' },
    { label: 'Out of stock', value: inv.outOfStock, color: '#B0493F' },
  ] : [];

  const statement = !data
    ? 'Loading live store performance…'
    : s.validOrders > 0
      ? `${fmtPKR(s.revenue)} from ${s.validOrders} valid order${s.validOrders === 1 ? '' : 's'} in ${rangeLabel.toLowerCase()}`
        + `${prev ? `, against ${fmtPKR(prev.revenue)} in the previous period` : ''}`
        + `${s.pendingOrders ? ` — ${s.pendingOrders} order${s.pendingOrders === 1 ? '' : 's'} awaiting fulfilment.` : ' — fulfilment queue is clear.'}`
      : `No valid orders in ${rangeLabel.toLowerCase()} yet. ${s.published} product${s.published === 1 ? '' : 's'} live in the store`
        + `${s.pendingOrders ? `, ${s.pendingOrders} order${s.pendingOrders === 1 ? '' : 's'} awaiting fulfilment.` : '.'}`;

  const pendingActions = s ? [
    { icon: ClipboardList, count: s.pendingOrders, label: 'orders awaiting fulfilment', href: '/admin/orders', cta: 'Review orders' },
    { icon: PackageX, count: s.outOfStock, label: 'products out of stock', href: '/admin/products?stock=out', cta: 'Restock' },
    { icon: TriangleAlert, count: s.lowStock, label: 'products at low stock', href: '/admin/products?stock=low', cta: 'View low stock' },
    { icon: UserCheck, count: s.pendingVerificationCustomers ?? s.pendingCustomers ?? 0, label: 'customers pending verification', href: '/admin/users', cta: 'View users' },
  ] : [];
  const openActions = pendingActions.filter((a) => a.count > 0);

  return (
    <div className="bi cc">
      {/* ── Compact command hero ── */}
      <section className="cc-hero">
        <div className="cc-hero-main">
          <p className="cc-eyebrow">AUREVÉ · HOUSE CONSOLE — COMMAND CENTER</p>
          <h1>{greeting}, {firstName}.</h1>
          <p className="cc-statement">{statement}</p>
        </div>
        <div className="cc-hero-side" aria-label="Store status">
          <p className="cc-date">{dateLabel}</p>
          <p className="cc-tz">Asia/Karachi</p>
          <p className="cc-status"><i className="is-live" aria-hidden="true" />Live Store</p>
          <p className="cc-status">
            <i className={error && !data ? 'is-down' : 'is-live'} aria-hidden="true" />
            {error && !data ? 'Attention' : data ? 'Operational' : 'Connecting'}
          </p>
        </div>
        <div className="cc-range" role="group" aria-label="Date range filter">
          <div className="bi-range-tabs">
            {RANGES.map(([v, l]) => (
              <button key={v} type="button" className={range === v ? 'active' : ''}
                aria-pressed={range === v} disabled={loading} onClick={() => pickRange(v)}>
                {loading && range === v ? 'Loading…' : l}
              </button>
            ))}
          </div>
          {range === 'custom' && (
            <form className="bi-custom" onSubmit={applyCustom}>
              <label>From<input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} required /></label>
              <label>To<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} required /></label>
              <button type="submit" className="btn btn-gold btn-sm" disabled={loading} style={{ minHeight: 42 }}>
                {loading ? 'Applying…' : 'Apply range'}
              </button>
            </form>
          )}
          <p className="cc-range-note">
            {rangeLabel}{data?.range ? ` · ${data.range.from} → ${data.range.to}` : ''} · revenue excludes cancelled/refunded
          </p>
        </div>
      </section>

      {error && !data && (
        <div className="bi-error" role="alert">
          <strong>Dashboard could not load:</strong> {error}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => load(range, from, to)}>Retry</button>
        </div>
      )}

      {loading && !data ? <Skeletons /> : data && (
        <div className={`bi-rise${loading ? ' cc-refreshing' : ''}`} aria-busy={loading}>
          {/* ── KPI hierarchy ── */}
          <div className="cc-kpis">
            <article className="cc-kpi-revenue">
              <p className="cc-kpi-label">Revenue · {rangeLabel}</p>
              <p className="cc-revenue-value">{fmtPKR(s.revenue)}</p>
              <Trend current={s.revenue} previous={prev?.revenue} dark />
              <p className="cc-kpi-foot">
                AOV {fmtPKR(s.aov)} · {s.validOrders} valid orders · all-time {fmtPKR(s.revenueAllTime ?? s.revenue)}
              </p>
            </article>
            <div className="cc-kpi-side">
              <div className="cc-kpi-medium-row">
                <article className="cc-kpi-medium">
                  <p className="cc-kpi-label">Orders</p>
                  <p className="cc-kpi-value">{s.totalOrders}</p>
                  <Trend current={s.totalOrders} previous={prev?.totalOrders} />
                  <p className="cc-kpi-hint">{s.delivered} delivered · {s.cancelled} cancelled</p>
                </article>
                <article className="cc-kpi-medium">
                  <p className="cc-kpi-label">Customers</p>
                  <p className="cc-kpi-value">{s.totalCustomers}</p>
                  <Trend current={s.newCustomers} previous={prev?.newCustomers} label="new vs previous period" />
                  <p className="cc-kpi-hint">+{s.newCustomers} new in range</p>
                </article>
                <article className="cc-kpi-medium">
                  <p className="cc-kpi-label">Products</p>
                  <p className="cc-kpi-value">{s.totalProducts}</p>
                  <p className="cc-kpi-hint cc-kpi-hint-strong">{s.published} published · {s.draft} draft</p>
                  <p className="cc-kpi-hint">{s.featured} featured · {s.archived} archived</p>
                </article>
              </div>
              <div className="cc-kpi-secondary-row">
                {[
                  ['Pending Orders', s.pendingOrders, '/admin/orders', s.pendingOrders ? 'needs fulfilment' : 'queue clear'],
                  ['Low Stock', s.lowStock, '/admin/products?stock=low', 'at/below threshold'],
                  ['Published', s.published, '/admin/products?status=published', 'live in store'],
                  ['Out of Stock', s.outOfStock, '/admin/products?stock=out', 'zero units'],
                ].map(([label, value, href, hint]) => (
                  <Link key={label} href={href} className="cc-kpi-secondary">
                    <span className="cc-kpi-label">{label}</span>
                    <strong>{value}</strong>
                    <span className="cc-kpi-hint">{hint}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* ── Revenue chart + top products ── */}
          <div className="cc-row">
            <section className="bi-panel cc-span-8">
              <div className="bi-panel-head">
                <div>
                  <h3>Revenue</h3>
                  <p className="bi-panel-sub">{rangeLabel} · valid orders only</p>
                </div>
                <div className="cc-metric-toggle" role="group" aria-label="Chart metric">
                  {[['revenue', 'Revenue'], ['orders', 'Orders'], ['aov', 'AOV']].map(([v, l]) => (
                    <button key={v} type="button" className={metric === v ? 'active' : ''}
                      aria-pressed={metric === v} onClick={() => setMetric(v)}>{l}</button>
                  ))}
                </div>
              </div>
              <p className="cc-chart-total">
                {metric === 'revenue' ? fmtPKR(s.revenue)
                  : metric === 'orders' ? `${s.validOrders} valid orders`
                    : `${fmtPKR(s.aov)} average order`}
                {metric === 'revenue' && <Trend current={s.revenue} previous={prev?.revenue} />}
                {metric === 'orders' && <Trend current={s.validOrders} previous={prev?.validOrders} />}
                {metric === 'aov' && <Trend current={s.aov} previous={prev?.aov} />}
              </p>
              {!hasSeries
                ? <div className="bi-empty">No valid orders in this period yet, so the chart is honestly empty.</div>
                : <EditorialChart points={data.series} metric={metric} />}
            </section>

            <section className="bi-panel cc-span-4">
              <div className="bi-panel-head">
                <div><h3>Top products</h3><p className="bi-panel-sub">Units sold · {rangeLabel}</p></div>
                <Link href="/admin/products?sort=sold_desc">Catalogue <ArrowRight size={13} /></Link>
              </div>
              {!data.bestSellers.length
                ? <div className="bi-empty">No products sold in this period yet.</div>
                : (
                  <ol className="cc-ranked">
                    {data.bestSellers.slice(0, 5).map((p, i) => (
                      <li key={p.slug}>
                        <span className="cc-rank">{String(i + 1).padStart(2, '0')}</span>
                        {p.image
                          ? <img src={p.image} alt="" />
                          : <span className="bi-thumb-none cc-rank-thumb">AUREVÉ</span>}
                        <span className="cc-rank-main">
                          <strong>{p.name}</strong>
                          <span>{p.price != null ? fmtPKR(p.price) : '—'} · {p.stock == null ? 'removed' : `${p.stock} in stock`}</span>
                        </span>
                        <span className="cc-rank-side">
                          <strong>{p.units} sold</strong>
                          <span>{compactPKR(p.revenue)}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
            </section>
          </div>

          {/* ── Recent orders + customer activity ── */}
          <div className="cc-row">
            <section className="bi-panel cc-span-7">
              <div className="bi-panel-head">
                <div><h3>Recent orders</h3><p className="bi-panel-sub">Latest in {rangeLabel.toLowerCase()}</p></div>
                <Link href="/admin/orders">All orders <ArrowRight size={13} /></Link>
              </div>
              {!data.recentOrders.length
                ? <div className="bi-empty">No orders in this period.</div>
                : (
                  <div className="cc-orders">
                    {data.recentOrders.slice(0, 6).map((o) => (
                      <Link key={o.id} href={`/admin/orders/${o.id}`} className="cc-order-row">
                        <span className="cc-order-id">{o.orderNumber}</span>
                        <span className="cc-order-main">
                          <strong>{o.customer}</strong>
                          <span>{o.product || `${o.items} item(s)`}</span>
                        </span>
                        <span className="cc-order-amount">{fmtPKR(o.total)}</span>
                        <StatusBadge value={o.status} />
                        <time className="cc-order-time" dateTime={o.createdAt} title={`${fmtDateTime(o.createdAt)} PKT`}>
                          {relativeTime(o.createdAt)}
                        </time>
                      </Link>
                    ))}
                  </div>
                )}
            </section>

            <section className="bi-panel cc-span-5">
              <div className="bi-panel-head">
                <div><h3>Customer activity</h3><p className="bi-panel-sub">+{s.newCustomers} new · {s.activeCustomers ?? '—'} active</p></div>
                <Link href="/admin/customer-activity">Activity <ArrowRight size={13} /></Link>
              </div>
              {!data.recentRegistrations.length
                ? <div className="bi-empty">No customer registrations in this period.</div>
                : (
                  <div className="cc-activity">
                    {data.recentRegistrations.slice(0, 4).map((u) => (
                      <div key={u.id} className="cc-activity-row">
                        <span className="cc-avatar" aria-hidden="true">
                          {String(u.name || 'C').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
                        </span>
                        <span className="cc-activity-main">
                          <strong>{u.name}</strong>
                          <span>{u.email}</span>
                        </span>
                        <span className="cc-activity-side">
                          <StatusBadge value={u.status === 'pending' ? 'pending' : 'active'} />
                          <time title={`${fmtDateTime(u.createdAt)} PKT`}>{relativeTime(u.createdAt)}</time>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              {data.recentActivity?.length > 0 && (
                <>
                  <p className="cc-mini-head">Latest admin activity</p>
                  <div className="cc-activity">
                    {data.recentActivity.slice(0, 3).map((a) => (
                      <div key={a.id} className="cc-activity-row is-quiet">
                        <span className="cc-activity-main">
                          <strong>{String(a.action || '').replace(/-/g, ' ')}{a.entity ? ` · ${a.entity}` : ''}</strong>
                          <span>{a.details || a.actor}</span>
                        </span>
                        <time className="cc-order-time" title={`${fmtDateTime(a.createdAt)} PKT`}>{relativeTime(a.createdAt)}</time>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>

          {/* ── Low stock + pending actions ── */}
          <div className="cc-row">
            <section className="bi-panel cc-span-7">
              <div className="bi-panel-head">
                <div>
                  <h3>Low stock</h3>
                  <p className="bi-panel-sub">{inv.lowStock} low · {inv.outOfStock} out · {inv.units} units in stock</p>
                </div>
                <Link href="/admin/inventory">Inventory <ArrowRight size={13} /></Link>
              </div>
              {!inv.attention.length
                ? <div className="bi-empty">Every product is above its low-stock threshold.</div>
                : (
                  <div className="cc-orders">
                    {inv.attention.slice(0, 5).map((p) => (
                      <Link key={p.id} href={`/admin/products/${p.id}`} className="cc-stock-row">
                        {p.image
                          ? <img src={p.image} alt="" />
                          : <span className="bi-thumb-none cc-rank-thumb">AUREVÉ</span>}
                        <span className="cc-order-main">
                          <strong>{p.name}</strong>
                          <span>{p.sku} · threshold {p.lowStockThreshold} · {p.status}</span>
                        </span>
                        {p.stock <= 0
                          ? <span className="cc-badge is-red">out of stock</span>
                          : <span className="cc-badge is-gold">{p.stock} left</span>}
                      </Link>
                    ))}
                  </div>
                )}
            </section>

            <section className="bi-panel cc-span-5">
              <div className="bi-panel-head">
                <div><h3>Pending actions</h3><p className="bi-panel-sub">What needs the house today</p></div>
              </div>
              {!openActions.length
                ? <div className="bi-empty">All clear — no pending orders, stock alerts or verifications.</div>
                : (
                  <div className="cc-actions">
                    {openActions.map(({ icon: Icon, count, label, href, cta }) => (
                      <Link key={label} href={href} className="cc-action-row">
                        <span className="cc-action-ico"><Icon size={16} /></span>
                        <span className="cc-activity-main">
                          <strong>{count} {label}</strong>
                          <span>{cta}</span>
                        </span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                )}
              <p className="cc-actions-foot">
                <ShoppingBag size={13} aria-hidden="true" />
                {s.completedOrders ?? s.delivered} orders delivered all-time · {s.ordersAllTime ?? s.totalOrders} ever placed
              </p>
            </section>
          </div>

          {/* ── Collections / order status / inventory ── */}
          <div className="cc-row cc-row-3">
            <section className="bi-panel cc-span-4">
              <div className="bi-panel-head">
                <div><h3>Sales by collection</h3><p className="bi-panel-sub">Order-line revenue · {rangeLabel}</p></div>
              </div>
              {!data.salesByCollection.length
                ? <div className="bi-empty">No sales in this period yet.</div>
                : (
                  <div className="bi-bars">
                    {data.salesByCollection.slice(0, 5).map((r) => (
                      <div key={r.slug} className="bi-bar-row">
                        <div className="bi-bar-meta"><span>{r.name}</span><span>{fmtPKR(r.revenue)} · {r.units} unit(s)</span></div>
                        <div className="bi-bar-track"><div className="bi-bar-fill" style={{ width: `${Math.max(2, (r.revenue / maxColl) * 100)}%` }} /></div>
                      </div>
                    ))}
                  </div>
                )}
            </section>

            <section className="bi-panel cc-span-4">
              <div className="bi-panel-head">
                <div><h3>Orders by status</h3><p className="bi-panel-sub">{rangeLabel}</p></div>
                <Link href="/admin/orders">Orders <ArrowRight size={13} /></Link>
              </div>
              {!data.orderDistribution.length
                ? <div className="bi-empty">No orders were placed in this period.</div>
                : (
                  <div className="bi-bars">
                    {data.orderDistribution.slice(0, 5).map((r) => (
                      <div key={r.status} className="bi-bar-row">
                        <div className="bi-bar-meta">
                          <StatusBadge value={r.status} />
                          <span>{r.count} order(s) · {fmtPKR(r.revenue)}</span>
                        </div>
                        <div className="bi-bar-track">
                          <div className="bi-bar-fill" style={{ width: `${Math.max(2, (r.count / Math.max(1, s.totalOrders)) * 100)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
            </section>

            <section className="bi-panel cc-span-4">
              <div className="bi-panel-head">
                <div>
                  <h3>Inventory health</h3>
                  <p className="bi-panel-sub">Value {fmtPKR(inv.inventoryValue)} at selling price</p>
                </div>
                <Link href="/admin/inventory">Inventory <ArrowRight size={13} /></Link>
              </div>
              <div className="cc-donut-wrap">
                <Donut segments={donutSegments} total={inv.total} />
                <div className="bi-donut-legend">
                  {donutSegments.map((seg) => (
                    <div key={seg.label}>
                      <span><i style={{ background: seg.color }} />{seg.label}</span>
                      <strong>{seg.value}{inv.total ? ` (${Math.round((seg.value / inv.total) * 100)}%)` : ''}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

          <p className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            Signed in as {String(role || '').replace(/_/g, ' ')}. Revenue and sold quantities exclude cancelled and refunded orders.
          </p>
        </div>
      )}
    </div>
  );
}
