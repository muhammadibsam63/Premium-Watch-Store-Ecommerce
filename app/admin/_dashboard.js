'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api, toast, Badge, PageHead } from '@/components/admin/ui';
import { fmtPKR } from '@/lib/utils';

const RANGES = [['today', 'Today'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['custom', 'Custom']];
const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', {
  day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi',
}) : '—');
const compactPKR = (n) => (Math.abs(n) >= 1000000 ? `PKR ${(n / 1000000).toFixed(1)}m`
  : Math.abs(n) >= 1000 ? `PKR ${Math.round(n / 1000)}k` : fmtPKR(n));

/* Premium SVG area+line chart (no chart dependency). */
function AreaChart({ points, valueKey, format, color = '#A98B50', fill = 'rgba(201,168,92,.28)', label }) {
  const W = 860; const H = 240; const PADL = 8; const PADR = 8; const PADT = 18; const PADB = 30;
  const max = Math.max(1, ...points.map((p) => p[valueKey] || 0));
  const x = (i) => PADL + (points.length <= 1 ? (W - PADL - PADR) / 2 : (i / (points.length - 1)) * (W - PADL - PADR));
  const y = (v) => PADT + (1 - v / max) * (H - PADT - PADB);
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p[valueKey] || 0).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - PADB} L${x(0).toFixed(1)},${H - PADB} Z`;
  const labelEvery = Math.max(1, Math.ceil(points.length / 8));
  const gid = `bi-grad-${valueKey}`;
  return (
    <svg className="bi-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fill} /><stop offset="100%" stopColor="rgba(201,168,92,0)" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <g key={f}>
          <line x1={PADL} y1={y(max * f)} x2={W - PADR} y2={y(max * f)} stroke="rgba(120,95,40,.18)" strokeDasharray="3 5" />
          <text x={PADL + 2} y={y(max * f) - 4} fontSize="10" fill="#8a7a52">{format(Math.round(max * f))}</text>
        </g>
      ))}
      <path d={area} fill={`url(#${gid})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <g key={p.key}>
          <circle cx={x(i)} cy={y(p[valueKey] || 0)} r={points.length > 40 ? 2 : 3.5}
            fill="#FFFDF7" stroke={color} strokeWidth="2">
            <title>{`${p.label}: ${format(p[valueKey] || 0)}`}</title>
          </circle>
          {i % labelEvery === 0 && (
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#6E7568">{p.label}</text>
          )}
        </g>
      ))}
      <line x1={PADL} y1={H - PADB} x2={W - PADR} y2={H - PADB} stroke="rgba(120,95,40,.4)" />
    </svg>
  );
}

function BarChart({ points, valueKey, label }) {
  const W = 860; const H = 220; const PAD = 8; const PADB = 30; const PADT = 22;
  const max = Math.max(1, ...points.map((p) => p[valueKey] || 0));
  const bw = (W - PAD * 2) / Math.max(1, points.length);
  const labelEvery = Math.max(1, Math.ceil(points.length / 8));
  return (
    <svg className="bi-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <linearGradient id="bi-bar-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#DEC78E" /><stop offset="55%" stopColor="#A98B50" /><stop offset="100%" stopColor="#073B2E" />
        </linearGradient>
      </defs>
      {[0.5, 1].map((f) => (
        <line key={f} x1={PAD} y1={PADT + (1 - f) * (H - PADT - PADB)} x2={W - PAD}
          y2={PADT + (1 - f) * (H - PADT - PADB)} stroke="rgba(120,95,40,.18)" strokeDasharray="3 5" />
      ))}
      {points.map((p, i) => {
        const v = p[valueKey] || 0;
        const h = Math.max(v ? 4 : 2, (v / max) * (H - PADT - PADB));
        const bx = PAD + i * bw;
        return (
          <g key={p.key}>
            <title>{`${p.label}: ${v} order(s)`}</title>
            <rect x={bx + Math.min(3, bw * 0.15)} y={H - PADB - h} width={Math.max(2, bw - Math.min(6, bw * 0.3))}
              height={h} rx="3" fill="url(#bi-bar-grad)" opacity={v ? 1 : 0.22} />
            {v > 0 && points.length <= 31 && (
              <text x={bx + bw / 2} y={H - PADB - h - 5} textAnchor="middle" fontSize="10" fill="#75602F">{v}</text>
            )}
            {i % labelEvery === 0 && (
              <text x={bx + bw / 2} y={H - 8} textAnchor="middle" fontSize="10" fill="#6E7568">{p.label}</text>
            )}
          </g>
        );
      })}
      <line x1={PAD} y1={H - PADB} x2={W - PAD} y2={H - PADB} stroke="rgba(120,95,40,.4)" />
    </svg>
  );
}

function Donut({ segments, total }) {
  const R = 62; const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <svg className="bi-donut" width="156" height="156" viewBox="0 0 156 156" role="img" aria-label="Inventory health donut chart">
      <circle cx="78" cy="78" r={R} fill="none" stroke="rgba(120,95,40,.14)" strokeWidth="17" />
      {total > 0 && segments.filter((s) => s.value > 0).map((s) => {
        const frac = s.value / total;
        const el = (
          <circle key={s.label} cx="78" cy="78" r={R} fill="none" stroke={s.color} strokeWidth="17"
            strokeDasharray={`${Math.max(0, frac * C - 2)} ${C}`} strokeDashoffset={-offset * C}
            transform="rotate(-90 78 78)" strokeLinecap="butt">
            <title>{`${s.label}: ${s.value}`}</title>
          </circle>
        );
        offset += frac;
        return el;
      })}
      <text x="78" y="74" textAnchor="middle" fontSize="26" fontWeight="600" fill="#05291F"
        style={{ fontFamily: 'var(--font-head)' }}>{total}</text>
      <text x="78" y="94" textAnchor="middle" fontSize="10" letterSpacing="2" fill="#6E7568">PRODUCTS</text>
    </svg>
  );
}

function Skeletons() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <div className="bi-stats">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton bi-skel" />)}</div>
      <div className="bi-grid is-wide">
        <div className="skeleton bi-skel" style={{ minHeight: 300 }} />
        <div className="skeleton bi-skel" style={{ minHeight: 300 }} />
      </div>
      <div className="bi-grid">
        <div className="skeleton bi-skel" style={{ minHeight: 240 }} />
        <div className="skeleton bi-skel" style={{ minHeight: 240 }} />
      </div>
    </div>
  );
}

export default function DashboardClient({ userName, role }) {
  const [range, setRange] = useState('30');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const seq = useRef(0);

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

  const s = data?.stats;
  const inv = data?.inventory;
  const rangeLabel = data?.range?.label || 'Last 30 days';
  const hasSales = (data?.series || []).some((p) => p.revenue > 0);
  const hasOrders = (data?.series || []).some((p) => p.orders > 0);
  const maxColl = Math.max(1, ...(data?.salesByCollection || []).map((r) => r.revenue));
  const donutSegments = inv ? [
    { label: 'Healthy stock', value: inv.healthy, color: '#073B2E' },
    { label: 'Low stock', value: inv.lowStock, color: '#C9A85C' },
    { label: 'Out of stock', value: inv.outOfStock, color: '#B0493F' },
  ] : [];

  const statCards = s ? [
    { label: 'Total Revenue', value: fmtPKR(s.revenue), hint: `${rangeLabel} · excl. cancelled/refunded · AOV ${fmtPKR(s.aov)}`, dark: true },
    { label: 'Total Orders', value: s.totalOrders, hint: `${rangeLabel} · ${s.validOrders} valid · ${s.delivered} delivered · ${s.cancelled} cancelled` },
    { label: 'Total Customers', value: s.totalCustomers, hint: `registered accounts · +${s.newCustomers} in range${s.pendingCustomers ? ` · ${s.pendingCustomers} pending verification` : ''}` },
    { label: 'Total Products', value: s.totalProducts, hint: `current catalogue · ${s.draft} draft · ${s.featured} featured` },
    { label: 'Pending Orders', value: s.pendingOrders, hint: `currently awaiting fulfilment · ${s.pendingInRange} from this range`, href: '/admin/orders', linkText: 'Review orders →' },
    { label: 'Low Stock', value: s.lowStock, hint: 'at/below threshold, still in stock', href: '/admin/products?stock=low', linkText: 'View products →' },
    { label: 'Published', value: s.published, hint: `live in the store · ${s.archived} archived`, href: '/admin/products?status=published', linkText: 'View published →' },
    { label: 'Out of Stock', value: s.outOfStock, hint: 'zero units available', href: '/admin/products?stock=out', linkText: 'Restock →' },
    { label: 'Registered Customers', value: s.registeredCustomers ?? s.totalCustomers, hint: `${s.verifiedCustomers ?? 0} email-verified · ${s.pendingVerificationCustomers ?? s.pendingCustomers} pending verification`, href: '/admin/users', linkText: 'Users →' },
    { label: 'Active Customers', value: s.activeCustomers ?? '—', hint: `${s.suspendedCustomers ?? 0} suspended · ${s.deletedCustomers ?? 0} deleted (anonymized)`, href: '/admin/users?status=active', linkText: 'View active →' },
    { label: 'Completed Orders', value: s.completedOrders ?? s.delivered, hint: `delivered, all time · ${s.ordersAllTime ?? s.totalOrders} orders ever placed`, href: '/admin/orders?status=delivered', linkText: 'Delivered →' },
    { label: 'Revenue (All Time)', value: fmtPKR(s.revenueAllTime ?? s.revenue), hint: 'excl. cancelled/refunded · range figure above follows the filter', href: '/admin/reports', linkText: 'Reports →' },
  ] : [];

  return (
    <div className="bi">
      <PageHead eyebrow="Control Center" title="Dashboard"
        sub={`Welcome back, ${userName}. Real figures from the live database — nothing estimated.`} />

      <div className="bi-range" role="group" aria-label="Date range filter">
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
        <p className="bi-range-note">
          Showing <strong>{rangeLabel}</strong>{data?.range ? ` (${data.range.from} → ${data.range.to}, Asia/Karachi)` : ''}.
          Revenue, orders, growth, collections and best sellers follow this range;
          product and pending-order cards are the current live snapshot.
        </p>
      </div>

      {error && !data && (
        <div className="bi-error" role="alert">
          <strong>Dashboard could not load:</strong> {error}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => load(range, from, to)}>Retry</button>
        </div>
      )}

      {loading && !data ? <Skeletons /> : data && (
        <div className="bi-rise" aria-busy={loading}>
          <div className="bi-stats">
            {statCards.map((c) => (
              <div key={c.label} className={`bi-stat${c.dark ? ' is-dark' : ''}`}>
                <p className="bi-stat-label">{c.label}</p>
                <p className="bi-stat-value">{c.value}</p>
                <p className="bi-stat-hint">{c.hint}{c.href && <> · <Link className="bi-stat-link" href={c.href}>{c.linkText}</Link></>}</p>
              </div>
            ))}
          </div>

          {(s.outOfStock > 0 || s.lowStock > 0) && (
            <p className="card adm-alert" style={{ marginBottom: 18 }}>
              Inventory attention: <strong>{s.outOfStock}</strong> product(s) out of stock,{' '}
              <strong>{s.lowStock}</strong> at or below their low-stock threshold.{' '}
              <Link href="/admin/products?stock=low" className="gold">Review in Products →</Link>
            </p>
          )}

          <div className="bi-grid is-wide">
            <section className="bi-panel">
              <div className="bi-panel-head">
                <div><h3>Revenue overview</h3><p className="bi-panel-sub">{rangeLabel} · valid orders only</p></div>
                <strong>{fmtPKR(s.revenue)}</strong>
              </div>
              {!hasSales
                ? <div className="bi-empty">No valid orders in this period yet, so the revenue chart is honestly empty.</div>
                : <AreaChart points={data.series} valueKey="revenue" format={compactPKR} label="Revenue overview chart" />}
            </section>

            <section className="bi-panel">
              <div className="bi-panel-head">
                <div><h3>Orders overview</h3><p className="bi-panel-sub">{rangeLabel} · by status</p></div>
                <Link href="/admin/orders">All orders →</Link>
              </div>
              {!data.orderDistribution.length
                ? <div className="bi-empty">No orders were placed in this period.</div>
                : (
                  <div className="bi-bars">
                    {data.orderDistribution.map((r) => (
                      <div key={r.status} className="bi-bar-row">
                        <div className="bi-bar-meta">
                          <Badge value={r.status} />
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
          </div>

          <div className="bi-grid is-wide">
            <section className="bi-panel">
              <div className="bi-panel-head">
                <div><h3>Orders per {range === 'today' ? 'hour' : 'day'}</h3><p className="bi-panel-sub">Valid orders · {rangeLabel}</p></div>
                <strong>{s.validOrders} valid</strong>
              </div>
              {!hasOrders
                ? <div className="bi-empty">No valid orders in this period yet.</div>
                : <BarChart points={data.series} valueKey="orders" label="Orders overview chart" />}
            </section>

            <section className="bi-panel">
              <div className="bi-panel-head">
                <div><h3>Customer growth</h3><p className="bi-panel-sub">Registered customers, cumulative</p></div>
                <strong>+{s.newCustomers} new</strong>
              </div>
              <AreaChart points={data.series} valueKey="cumulativeCustomers" format={(n) => String(n)}
                color="#073B2E" fill="rgba(7,59,46,.2)" label="Customer growth chart" />
              <div className="bi-legend"><span><i style={{ background: '#073B2E' }} />Cumulative registered customers</span></div>
            </section>
          </div>

          <div className="bi-grid">
            <section className="bi-panel">
              <div className="bi-panel-head">
                <div><h3>Sales by collection</h3><p className="bi-panel-sub">Order-line revenue · {rangeLabel}</p></div>
              </div>
              {!data.salesByCollection.length
                ? <div className="bi-empty">No sales in this period yet.</div>
                : (
                  <div className="bi-bars">
                    {data.salesByCollection.map((r) => (
                      <div key={r.slug} className="bi-bar-row">
                        <div className="bi-bar-meta"><span>{r.name}</span><span>{fmtPKR(r.revenue)} · {r.units} unit(s)</span></div>
                        <div className="bi-bar-track"><div className="bi-bar-fill" style={{ width: `${Math.max(2, (r.revenue / maxColl) * 100)}%` }} /></div>
                      </div>
                    ))}
                  </div>
                )}
            </section>

            <section className="bi-panel">
              <div className="bi-panel-head">
                <div><h3>Best-selling products</h3><p className="bi-panel-sub">Units from real order lines · {rangeLabel}</p></div>
                <Link href="/admin/products?sort=sold_desc">Catalogue →</Link>
              </div>
              {!data.bestSellers.length
                ? <div className="bi-empty">No products sold in this period yet.</div>
                : (
                  <div className="bi-list">
                    {data.bestSellers.map((p) => (
                      <div key={p.slug} className="bi-list-row">
                        {p.image ? <img src={p.image} alt="" /> : <span className="bi-thumb-none" style={{ width: 42, height: 42 }}>AUREVÉ</span>}
                        <div className="bi-list-main">
                          <strong>{p.name}</strong>
                          <span>{p.sku || p.slug} · {p.stock == null ? 'no longer in catalogue' : `${p.stock} in stock`} · {p.status}</span>
                        </div>
                        <div className="bi-list-side"><strong>{p.units} sold</strong><span>{fmtPKR(p.revenue)}</span></div>
                      </div>
                    ))}
                  </div>
                )}
            </section>
          </div>

          <div className="bi-grid">
            <section className="bi-panel">
              <div className="bi-panel-head">
                <div><h3>Recent orders</h3><p className="bi-panel-sub">Latest in {rangeLabel.toLowerCase()}</p></div>
                <Link href="/admin/orders">All orders →</Link>
              </div>
              {!data.recentOrders.length
                ? <div className="bi-empty">No orders in this period.</div>
                : (
                  <div className="bi-list">
                    {data.recentOrders.map((o) => (
                      <div key={o.id} className="bi-list-row">
                        <div className="bi-list-main">
                          <strong><Link href={`/admin/orders/${o.id}`} className="gold">{o.orderNumber}</Link> · {o.customer}</strong>
                          <span>{o.items} item(s) · {fmtDate(o.createdAt)} PKT</span>
                        </div>
                        <div className="bi-list-side"><strong>{fmtPKR(o.total)}</strong><Badge value={o.status} /></div>
                      </div>
                    ))}
                  </div>
                )}
            </section>

            <section className="bi-panel">
              <div className="bi-panel-head">
                <div><h3>Recent registrations</h3><p className="bi-panel-sub">New customer accounts · {rangeLabel}</p></div>
                <Link href="/admin/users">Users →</Link>
              </div>
              {!data.recentRegistrations.length
                ? <div className="bi-empty">No customer registrations in this period.</div>
                : (
                  <div className="bi-list">
                    {data.recentRegistrations.map((u) => (
                      <div key={u.id} className="bi-list-row">
                        <div className="bi-list-main">
                          <strong>{u.name}</strong>
                          <span>{u.email} · {fmtDate(u.createdAt)} PKT</span>
                        </div>
                        <div className="bi-list-side">
                          <Badge value={u.status === 'pending' ? 'pending' : 'active'} />
                          <span>{u.emailVerified ? 'email verified' : 'email not verified'}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
            </section>
          </div>

          <section className="bi-panel" style={{ marginBottom: 18 }}>
            <div className="bi-panel-head">
              <div><h3>Recent activity</h3><p className="bi-panel-sub">Latest admin actions from the audit log</p></div>
              <Link href="/admin/logs">Audit logs →</Link>
            </div>
            {!data.recentActivity?.length
              ? <div className="bi-empty">No admin activity recorded yet.</div>
              : (
                <div className="bi-list">
                  {data.recentActivity.map((a) => (
                    <div key={a.id} className="bi-list-row">
                      <div className="bi-list-main">
                        <strong>{String(a.action || '').replace(/-/g, ' ')}{a.entity ? ` · ${a.entity}` : ''}</strong>
                        <span>{a.details || '—'}</span>
                      </div>
                      <div className="bi-list-side">
                        <span>{a.actor}</span>
                        <span>{fmtDate(a.createdAt)} PKT</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
          </section>

          <section className="bi-panel">
            <div className="bi-panel-head">
              <div>
                <h3>Inventory health</h3>
                <p className="bi-panel-sub">
                  Current catalogue · {inv.units} unit(s) in stock · inventory value {fmtPKR(inv.inventoryValue)} at selling price ·{' '}
                  {inv.published} published · {inv.draft} draft · {inv.archived} archived
                </p>
              </div>
              <Link href="/admin/inventory">Inventory →</Link>
            </div>
            <div className="bi-donut-wrap">
              <Donut segments={donutSegments} total={inv.total} />
              <div className="bi-donut-legend">
                {donutSegments.map((seg) => (
                  <div key={seg.label}>
                    <span><i style={{ background: seg.color }} />{seg.label}</span>
                    <strong>{seg.value}{inv.total ? ` (${Math.round((seg.value / inv.total) * 100)}%)` : ''}</strong>
                  </div>
                ))}
              </div>
              <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                {!inv.attention.length
                  ? <div className="bi-empty">Every product is above its low-stock threshold.</div>
                  : (
                    <div className="bi-list">
                      {inv.attention.map((p) => (
                        <div key={p.id} className="bi-list-row">
                          {p.image ? <img src={p.image} alt="" /> : <span className="bi-thumb-none" style={{ width: 42, height: 42 }}>AUREVÉ</span>}
                          <div className="bi-list-main">
                            <strong><Link href={`/admin/products/${p.id}`} className="gold">{p.name}</Link></strong>
                            <span>{p.sku} · threshold {p.lowStockThreshold} · {p.status}</span>
                          </div>
                          <div className="bi-list-side">
                            {p.stock <= 0 ? <span className="badge badge-red">out of stock</span> : <span className="badge badge-gold">{p.stock} left</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
              </div>
            </div>
          </section>
          <p className="muted" style={{ fontSize: 12, marginTop: 14 }}>
            Signed in as {String(role || '').replace(/_/g, ' ')}. Revenue and sold quantities exclude cancelled and refunded orders.
          </p>
        </div>
      )}
    </div>
  );
}
