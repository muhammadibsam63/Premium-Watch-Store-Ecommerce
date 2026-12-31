'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, X, Eye, Download, PackageOpen, Printer, ExternalLink } from 'lucide-react';
import { api, act, toast, Badge, Pagination, downloadCSV, fmtDate, fmtDay } from './ui';
import { Drawer, DrawerSection } from './Drawer';
import { fmtPKR, ORDER_STATUSES, VALID_TRANSITIONS } from '@/lib/utils';

/* Orders (stream B): compact fixed-layout table (no horizontal scroll),
   order detail drawer on row click with the same status-transition and
   fulfilment actions as the full order page. API/RBAC/toasts unchanged. */

function paymentLabel(o) {
  return o.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online';
}
const itemCount = (o) => (o.items || []).reduce((s, i) => s + (i.qty || 0), 0);

export default function OrdersClient() {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [drawerOrder, setDrawerOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [nextStatus, setNextStatus] = useState('');
  const [note, setNote] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [courier, setCourier] = useState('');
  const firstLoad = useRef(true);
  const detailSeq = useRef(0);

  const load = useCallback(async (p = 1, query = q, st = status) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20 });
      if (query) qs.set('q', query);
      if (st) qs.set('status', st);
      const d = await api(`/api/admin/orders?${qs}`);
      setRows(d.rows); setTotal(d.total); setPages(d.pages); setPage(d.page);
      setLoadError('');
    } catch (e) {
      setLoadError(e.message);
      toast(e.message, 'error');
    }
    setLoading(false);
  }, [q, status]);
  useEffect(() => { if (firstLoad.current) { firstLoad.current = false; load(1, '', ''); } }, []); // eslint-disable-line

  const searchTimer = useRef(null);
  function onSearch(v) {
    setQ(v);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => load(1, v, status), 420);
  }

  async function exportCSV() {
    const r = await act(setBusy, () => api('/api/admin/orders?limit=100&page=1'), null);
    if (!r) return;
    downloadCSV('aureve-orders.csv', [
      ['orderNumber', 'date', 'customer', 'email', 'phone', 'items', 'subtotal', 'discount', 'shipping', 'total', 'coupon', 'paymentMethod', 'paymentStatus', 'status', 'courier', 'tracking'],
      ...r.rows.map((o) => [o.orderNumber, o.createdAt, o.customer?.name, o.customer?.email, o.customer?.phone,
        itemCount(o), o.subtotal, o.discount, o.shippingFee, o.total, o.couponCode || '',
        o.paymentMethod, o.paymentStatus, o.status, o.courier || '', o.trackingNumber || '']),
    ]);
    if (r.total > 100) toast(`Exported first 100 of ${r.total} orders`, 'error');
  }

  function syncForm(o) {
    setInternalNotes(o.internalNotes || '');
    setTrackingNumber(o.trackingNumber || '');
    setCourier(o.courier || '');
    setNextStatus('');
    setNote('');
  }
  async function openOrder(row) {
    const mine = ++detailSeq.current;
    setDrawerOrder(row);
    syncForm(row);
    setDetailLoading(true);
    try {
      const fresh = await api(`/api/admin/orders/${row._id}`);
      if (detailSeq.current !== mine) return;
      setDrawerOrder(fresh);
      syncForm(fresh);
    } catch (e) {
      if (detailSeq.current === mine) toast(`Showing list data — refresh failed: ${e.message}`, 'error');
    } finally {
      if (detailSeq.current === mine) setDetailLoading(false);
    }
  }
  function closeDrawer() {
    detailSeq.current += 1;
    setDrawerOrder(null);
  }

  async function patch(payload, msg) {
    if (!drawerOrder) return;
    const r = await act(setBusy,
      () => api(`/api/admin/orders/${drawerOrder._id}`, { method: 'PATCH', body: payload }),
      (res) => res.message || msg);
    if (r?.order) {
      setDrawerOrder(r.order);
      syncForm(r.order);
      setRows((rs) => rs.map((o) => (o._id === r.order._id ? r.order : o)));
      load(page);
    }
  }

  const rowClick = (o) => (e) => {
    if (e.target.closest('a,button,input,select,textarea,label,[data-no-drawer]')) return;
    openOrder(o);
  };

  const allowed = drawerOrder ? (VALID_TRANSITIONS[drawerOrder.status] || []) : [];
  const addr = drawerOrder?.shippingAddress || {};

  return (
    <div className="admB">
      <div className="admB-head">
        <div>
          <p className="admB-eyebrow">AUREVÉ · Sales</p>
          <h1 className="admB-title">Orders</h1>
          <p className="admB-sub">{total} order(s) · click a row for the order panel</p>
        </div>
        <div className="admB-head-actions">
          <button type="button" className="admB-btn" onClick={exportCSV} disabled={busy}>
            <Download size={15} /> {busy ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>

      <section className="admB-panel">
        <div className="admB-toolbar">
          <div className="admB-toolbar-row">
            <div className="admB-search">
              <Search size={16} />
              <input className="admB-input" placeholder="Search order no, customer, email, phone, tracking…"
                value={q} aria-label="Search orders" onChange={(e) => onSearch(e.target.value)} />
            </div>
            <select className="admB-select" style={{ width: 'auto', flex: '0 1 220px' }} value={status}
              aria-label="Status filter"
              onChange={(e) => { setStatus(e.target.value); load(1, q, e.target.value); }}>
              <option value="">All statuses</option>
              {ORDER_STATUSES.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
            </select>
          </div>
          {(q || status) && (
            <div className="admB-chips" aria-label="Active filters">
              {q && (
                <span className="admB-chip">Search “{q}”
                  <button type="button" aria-label="Clear search"
                    onClick={() => { setQ(''); load(1, '', status); }}><X size={12} /></button>
                </span>
              )}
              {status && (
                <span className="admB-chip">{status.replace(/_/g, ' ')}
                  <button type="button" aria-label="Clear status filter"
                    onClick={() => { setStatus(''); load(1, q, ''); }}><X size={12} /></button>
                </span>
              )}
              <button type="button" className="admB-chip-clear"
                onClick={() => { setQ(''); setStatus(''); load(1, '', ''); }}>Clear all</button>
            </div>
          )}
          <p className="admB-countline">
            {loading ? 'Loading orders…' : <><strong>{total}</strong> order(s) match · page {page} of {pages}</>}
          </p>
        </div>

        {loadError && !loading && (
          <div className="admB-error" role="alert" style={{ marginBottom: 14 }}>
            <div>
              <strong>Orders could not be loaded</strong>
              <p>{loadError}</p>
            </div>
            <button type="button" className="admB-btn" onClick={() => load(page)}>Retry</button>
          </div>
        )}

        {loading && !rows.length ? (
          <div className="admB-skel-rows" aria-busy="true" aria-label="Loading orders">
            {Array.from({ length: 6 }, (_, i) => <div key={i} className="admB-skel" />)}
          </div>
        ) : !rows.length && !loadError ? (
          <div className="admB-empty">
            <PackageOpen size={34} />
            <h3>No orders {(q || status) ? 'match' : 'yet'}</h3>
            <p>{(q || status)
              ? 'No order matches this search or status. Clear the filters to see everything.'
              : 'Orders placed on the storefront appear here.'}</p>
            {(q || status) && (
              <button type="button" className="admB-btn"
                onClick={() => { setQ(''); setStatus(''); load(1, '', ''); }}>
                Clear all filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="admB-tablewrap is-desktop">
              <table className="admB-table">
                <colgroup>
                  <col style={{ width: '14%' }} /><col style={{ width: '22%' }} />
                  <col style={{ width: '8%' }} /><col style={{ width: '13%' }} />
                  <col style={{ width: '16%' }} /><col style={{ width: '13%' }} />
                  <col style={{ width: '13%' }} />
                </colgroup>
                <thead><tr>
                  <th>Order</th><th>Customer</th><th>Items</th><th>Total</th>
                  <th>Payment</th><th>Status</th>
                  <th style={{ textAlign: 'right' }}>Date · Open</th>
                </tr></thead>
                <tbody>
                  {rows.map((o) => (
                    <tr key={o._id} className="is-clickable" onClick={rowClick(o)}>
                      <td>
                        <button type="button" className="admB-namebtn" onClick={() => openOrder(o)}
                          aria-label={`Open order ${o.orderNumber}`}>{o.orderNumber}</button>
                      </td>
                      <td>
                        <span className="admB-ellipsis">{o.customer?.name || '—'}</span>
                        <span className="admB-cell-sub" title={o.customer?.email || ''}>{o.customer?.email || ''}</span>
                      </td>
                      <td><strong>{itemCount(o)}</strong></td>
                      <td><span className="admB-price-cell">{fmtPKR(o.total)}</span></td>
                      <td>
                        <Badge value={o.paymentStatus} />
                        <span className="admB-cell-sub">{paymentLabel(o)}</span>
                      </td>
                      <td><Badge value={o.status} /></td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
                          <span style={{ textAlign: 'right', minWidth: 0 }}>
                            <span className="admB-ellipsis">{fmtDay(o.createdAt)}</span>
                            <span className="admB-cell-sub">
                              {new Date(o.createdAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </span>
                          <button type="button" className="admB-iconbtn" data-no-drawer
                            onClick={() => openOrder(o)} aria-label={`Open order ${o.orderNumber}`} title="Open order panel">
                            <Eye size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="admB-mcards">
              {rows.map((o) => (
                <article key={o._id} className="admB-mcard" onClick={rowClick(o)}>
                  <div className="admB-mcard-main">
                    <button type="button" className="admB-namebtn" onClick={() => openOrder(o)}>{o.orderNumber}</button>
                    <span className="admB-card-meta">
                      {o.customer?.name || '—'} · {itemCount(o)} item(s) · {fmtDate(o.createdAt)}
                    </span>
                    <span className="admB-price-cell">{fmtPKR(o.total)}</span>
                    <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Badge value={o.status} />
                      <Badge value={o.paymentStatus} />
                    </span>
                  </div>
                  <div className="admB-mcard-side">
                    <button type="button" className="admB-iconbtn" data-no-drawer
                      onClick={() => openOrder(o)} aria-label={`Open order ${o.orderNumber}`}>
                      <Eye size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </section>

      {/* ── Order detail drawer ── */}
      <Drawer
        open={!!drawerOrder}
        onClose={closeDrawer}
        wide
        eyebrow="Sales · Order panel"
        label={drawerOrder ? `Order ${drawerOrder.orderNumber}` : 'Order panel'}
        title={drawerOrder?.orderNumber}
        subtitle={drawerOrder && (
          <>
            <Badge value={drawerOrder.status} />
            <Badge value={drawerOrder.paymentStatus} />
            <span>Placed {fmtDate(drawerOrder.createdAt)}{detailLoading ? ' · refreshing…' : ''}</span>
          </>
        )}
        footer={drawerOrder && (
          <>
            <Link href={`/admin/orders/${drawerOrder._id}`} className="admB-btn is-gold">
              <ExternalLink size={15} /> Open full order
            </Link>
            <Link href={`/admin/orders/${drawerOrder._id}`} className="admB-btn">
              <Printer size={15} /> Invoice / print
            </Link>
            <button type="button" className="admB-btn" onClick={closeDrawer}>Close</button>
          </>
        )}
      >
        {drawerOrder && (
          <>
            <DrawerSection title="Items">
              <div className="drw-lines">
                {(drawerOrder.items || []).map((i, idx) => (
                  <div key={idx} className="drw-line">
                    {i.image && <img src={i.image} alt="" />}
                    <div className="drw-line-main">
                      <strong>{i.name}</strong>
                      <span>
                        Qty {i.qty} · {fmtPKR(i.unitPrice)} each
                        {i.variantLabel ? ` · ${i.variantLabel}` : ''}
                        {i.customConfig
                          ? ` · Custom: ${Object.entries(i.customConfig).map(([k, v]) => `${k}: ${v}`).join(' · ')}`
                          : ''}
                      </span>
                    </div>
                    <div className="drw-line-side">{fmtPKR(i.unitPrice * i.qty)}</div>
                  </div>
                ))}
                {!(drawerOrder.items || []).length && <p className="drw-text">No line items recorded.</p>}
              </div>
              <div className="drw-totals" style={{ marginTop: 14 }}>
                <div><span>Subtotal</span><span>{fmtPKR(drawerOrder.subtotal)}</span></div>
                {drawerOrder.discount > 0 && (
                  <div>
                    <span>Discount{drawerOrder.couponCode ? ` (${drawerOrder.couponCode})` : ''}</span>
                    <span>−{fmtPKR(drawerOrder.discount)}</span>
                  </div>
                )}
                <div>
                  <span>Shipping{drawerOrder.shippingMethod ? ` (${drawerOrder.shippingMethod})` : ''}</span>
                  <span>{drawerOrder.shippingFee ? fmtPKR(drawerOrder.shippingFee) : 'Free'}</span>
                </div>
                <div className="is-grand"><span>Total</span><span>{fmtPKR(drawerOrder.total)}</span></div>
              </div>
            </DrawerSection>

            <DrawerSection title="Customer & delivery">
              <dl className="drw-kv">
                <div><dt>Customer</dt><dd>{drawerOrder.customer?.name || '—'}</dd></div>
                <div><dt>Email</dt><dd>{drawerOrder.customer?.email || '—'}</dd></div>
                <div><dt>Phone</dt><dd>{drawerOrder.customer?.phone || '—'}</dd></div>
                <div>
                  <dt>Payment</dt>
                  <dd>{paymentLabel(drawerOrder)} — {String(drawerOrder.paymentStatus || '').replace(/_/g, ' ')}</dd>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <dt>Ship to</dt>
                  <dd>{[addr.line1, addr.line2, addr.city, addr.province, addr.postalCode, addr.country]
                    .filter(Boolean).join(', ') || '—'}</dd>
                </div>
                {(drawerOrder.courier || drawerOrder.trackingNumber) && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <dt>Courier / tracking</dt>
                    <dd>{drawerOrder.courier || '—'} · {drawerOrder.trackingNumber || '—'}</dd>
                  </div>
                )}
              </dl>
            </DrawerSection>

            <DrawerSection title="Change status">
              {allowed.length === 0 ? (
                <p className="drw-text">
                  This order is in a final state ({String(drawerOrder.status).replace(/_/g, ' ')}) —
                  no further transitions.
                </p>
              ) : (
                <>
                  <label className="admB-label" htmlFor="ord-next-status">Next status</label>
                  <select id="ord-next-status" className="admB-select" value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}>
                    <option value="">Choose…</option>
                    {allowed.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                  </select>
                  <p className="admB-note" style={{ marginTop: 8 }}>
                    Only valid transitions are offered; the server enforces the same rules. Cancelling or
                    returning restocks items. Delivering a COD order marks payment collected.
                  </p>
                  <div style={{ marginTop: 12 }}>
                    <label className="admB-label" htmlFor="ord-status-note">Note for timeline (optional)</label>
                    <input id="ord-status-note" className="admB-input" value={note}
                      onChange={(e) => setNote(e.target.value)} placeholder="e.g. Handed to courier" />
                  </div>
                  <button type="button" className="admB-btn is-emerald" style={{ marginTop: 14, width: '100%' }}
                    disabled={busy || !nextStatus}
                    onClick={() => {
                      if (['cancelled', 'returned', 'refunded'].includes(nextStatus)
                        && !window.confirm(`Move this order to ${nextStatus.replace(/_/g, ' ')}? Stock will be restored where applicable.`)) return;
                      patch({ status: nextStatus, note, trackingNumber, courier });
                    }}>
                    {busy ? 'Updating…' : 'Update status & notify customer'}
                  </button>
                </>
              )}
            </DrawerSection>

            <DrawerSection title="Fulfilment">
              <div style={{ display: 'grid', gap: 12 }}>
                <div>
                  <label className="admB-label" htmlFor="ord-courier">Courier</label>
                  <input id="ord-courier" className="admB-input" value={courier}
                    onChange={(e) => setCourier(e.target.value)} placeholder="e.g. TCS, Leopards, Trax" />
                </div>
                <div>
                  <label className="admB-label" htmlFor="ord-tracking">Tracking number</label>
                  <input id="ord-tracking" className="admB-input" value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)} />
                </div>
                <div>
                  <label className="admB-label" htmlFor="ord-internal">Internal notes (never shown to customer)</label>
                  <textarea id="ord-internal" className="admB-textarea" rows={3} value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)} />
                </div>
                <button type="button" className="admB-btn" disabled={busy}
                  onClick={() => patch({ internalNotes, trackingNumber, courier }, 'Order saved')}>
                  {busy ? 'Saving…' : 'Save fulfilment details'}
                </button>
              </div>
            </DrawerSection>

            <DrawerSection title="Status timeline">
              {!(drawerOrder.statusHistory || []).length ? (
                <p className="drw-text">No status changes recorded yet.</p>
              ) : (
                <ul className="drw-timeline">
                  {[...drawerOrder.statusHistory].reverse().map((h, i) => (
                    <li key={i}>
                      <div className="drw-ev" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <Badge value={h.status} />
                        <span className="drw-ev-meta">{fmtDate(h.at)} · {h.by || 'system'}</span>
                      </div>
                      {h.note && <div className="drw-ev-meta" style={{ marginTop: 3 }}>{h.note}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </DrawerSection>
          </>
        )}
      </Drawer>
    </div>
  );
}
