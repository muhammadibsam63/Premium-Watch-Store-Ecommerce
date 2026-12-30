'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, act, Badge, Field, PageHead, fmtDate } from './ui';
import { fmtPKR, VALID_TRANSITIONS } from '@/lib/utils';

export default function OrderDetailClient({ order: initial }) {
  const router = useRouter();
  const [order, setOrder] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [nextStatus, setNextStatus] = useState('');
  const [note, setNote] = useState('');
  const [internalNotes, setInternalNotes] = useState(initial.internalNotes || '');
  const [trackingNumber, setTrackingNumber] = useState(initial.trackingNumber || '');
  const [courier, setCourier] = useState(initial.courier || '');
  const allowed = VALID_TRANSITIONS[order.status] || [];
  const addr = order.shippingAddress || {};

  async function patch(payload, msg) {
    const r = await act(setBusy, () => api(`/api/admin/orders/${order._id}`, { method: 'PATCH', body: payload }), (res) => res.message || msg);
    if (r?.order) { setOrder(r.order); setNextStatus(''); setNote(''); router.refresh(); }
  }

  return (
    <div>
      <PageHead eyebrow="Sales · Order" title={order.orderNumber} sub={`Placed ${fmtDate(order.createdAt)}`}>
        <Badge value={order.status} /><Badge value={order.paymentStatus} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}>Print invoice</button>
        <Link href="/admin/orders" className="btn btn-ghost btn-sm">← Orders</Link>
      </PageHead>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 18 }}>
          <section className="card invoice">
            <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <p style={{ letterSpacing: 5, color: 'var(--gold)', fontSize: 24, margin: 0, fontFamily: 'Georgia,serif' }}>AUREVÉ</p>
                <p className="muted" style={{ letterSpacing: 3, fontSize: 10, margin: '2px 0 0' }}>TIMELESS BY DESIGN</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <strong>Invoice {order.orderNumber}</strong>
                <p className="muted" style={{ margin: '4px 0 0' }}>{fmtDate(order.createdAt)}</p>
              </div>
            </div>
            <hr style={{ borderColor: 'rgba(214,179,106,.25)', margin: '18px 0' }} />
            <div className="grid-2">
              <div>
                <p className="eyebrow">Customer</p>
                <p style={{ margin: '6px 0' }}>{order.customer?.name || '—'}<br />{order.customer?.email || ''}<br />{order.customer?.phone || ''}</p>
              </div>
              <div>
                <p className="eyebrow">Ship to</p>
                <p style={{ margin: '6px 0' }}>{[addr.line1, addr.line2, addr.city, addr.province, addr.postalCode, addr.country].filter(Boolean).join(', ') || '—'}</p>
              </div>
            </div>
            <div className="table-wrap" style={{ marginTop: 14 }}>
              <table className="tbl">
                <thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Line total</th></tr></thead>
                <tbody>
                  {(order.items || []).map((i, idx) => (
                    <tr key={idx}>
                      <td>
                        <div className="flex gap" style={{ alignItems: 'center' }}>
                          {i.image && <img src={i.image} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 6 }} />}
                          <div>{i.name}{i.variantLabel && <div className="muted" style={{ fontSize: 12 }}>{i.variantLabel}</div>}
                            {i.customConfig && <div className="muted" style={{ fontSize: 12 }}>Custom build: {Object.entries(i.customConfig).map(([k, v]) => `${k}: ${v}`).join(' · ')}</div>}</div>
                        </div>
                      </td>
                      <td>{i.qty}</td><td>{fmtPKR(i.unitPrice)}</td><td>{fmtPKR(i.unitPrice * i.qty)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginLeft: 'auto', maxWidth: 320, marginTop: 14, display: 'grid', gap: 6 }}>
              <div className="flex" style={{ justifyContent: 'space-between' }}><span className="muted">Subtotal</span><span>{fmtPKR(order.subtotal)}</span></div>
              {order.discount > 0 && <div className="flex" style={{ justifyContent: 'space-between' }}><span className="muted">Discount {order.couponCode ? `(${order.couponCode})` : ''}</span><span>−{fmtPKR(order.discount)}</span></div>}
              <div className="flex" style={{ justifyContent: 'space-between' }}><span className="muted">Shipping ({order.shippingMethod})</span><span>{order.shippingFee ? fmtPKR(order.shippingFee) : 'Free'}</span></div>
              <div className="flex" style={{ justifyContent: 'space-between', borderTop: '1px solid rgba(214,179,106,.3)', paddingTop: 8 }}>
                <strong>Total</strong><strong className="gold">{fmtPKR(order.total)}</strong>
              </div>
              <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                Payment: {order.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online'} — {String(order.paymentStatus).replace(/_/g, ' ')}
                {order.courier && <><br />Courier: {order.courier} · Tracking: {order.trackingNumber || '—'}</>}
              </p>
            </div>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Status timeline</h3>
            {!(order.statusHistory || []).length && <p className="muted">No status changes recorded yet.</p>}
            <div style={{ display: 'grid', gap: 12 }}>
              {[...(order.statusHistory || [])].reverse().map((h, i) => (
                <div key={i} className="flex gap" style={{ alignItems: 'flex-start' }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--gold)', marginTop: 6, flexShrink: 0 }} />
                  <div>
                    <Badge value={h.status} /> <span className="muted" style={{ fontSize: 13 }}>{fmtDate(h.at)} · {h.by || 'system'}</span>
                    {h.note && <p className="muted" style={{ margin: '4px 0 0' }}>{h.note}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div style={{ display: 'grid', gap: 18 }}>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Change status</h3>
            {allowed.length === 0
              ? <p className="muted">This order is in a final state ({order.status.replace(/_/g, ' ')}) — no further transitions.</p>
              : (
                <>
                  <Field label="Next status" hint="Only valid transitions are offered; the server enforces the same rules. Cancelling or returning restocks items. Delivering a COD order marks payment collected.">
                    <select className="select" value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                      <option value="">Choose…</option>
                      {allowed.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                    </select>
                  </Field>
                  <Field label="Note for timeline (optional)">
                    <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Handed to courier" />
                  </Field>
                  <button type="button" className="btn btn-gold" disabled={busy || !nextStatus}
                    onClick={() => {
                      if (['cancelled', 'returned', 'refunded'].includes(nextStatus) && !window.confirm(`Move this order to ${nextStatus.replace(/_/g, ' ')}? Stock will be restored where applicable.`)) return;
                      patch({ status: nextStatus, note, trackingNumber, courier });
                    }}>
                    {busy ? 'Updating…' : 'Update status & notify customer'}
                  </button>
                </>
              )}
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Fulfilment</h3>
            <Field label="Courier"><input className="input" value={courier} onChange={(e) => setCourier(e.target.value)} placeholder="e.g. TCS, Leopards, Trax" /></Field>
            <Field label="Tracking number"><input className="input" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} /></Field>
            <Field label="Internal notes (never shown to customer)">
              <textarea className="textarea" rows={4} value={internalNotes} onChange={(e) => setInternalNotes(e.target.value)} />
            </Field>
            <button type="button" className="btn btn-ghost" disabled={busy}
              onClick={() => patch({ internalNotes, trackingNumber, courier }, 'Order saved')}>
              {busy ? 'Saving…' : 'Save fulfilment details'}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
