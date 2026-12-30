'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Truck, Zap, Gift, Check } from 'lucide-react';
import { api, act, Badge, Empty, Field, PageHead, fmtDate } from './ui';
import { fmtPKR } from '@/lib/utils';

/* These are the exact StoreSettings.shipping values lib/commerce.js
   priceCart() and /api/checkout charge: standard fee, express fee, and the
   free-standard-shipping threshold. Checkout is nationwide (one Pakistan
   zone); there is no per-city rate table in the pricing code, so none is
   faked here. */
export default function ShippingClient({ shipping, stats }) {
  const [value, setValue] = useState(() => ({
    standardFee: shipping?.standardFee ?? 2500,
    expressFee: shipping?.expressFee ?? 6000,
    freeAbove: shipping?.freeAbove ?? 300000,
    deliveryNote: shipping?.deliveryNote || '',
  }));
  const [saved, setSaved] = useState(() => JSON.stringify(value));
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(value) !== saved;
  const set = (k, v) => setValue((s) => ({ ...s, [k]: v }));

  async function save(e) {
    e.preventDefault();
    const payload = {
      ...(shipping || {}),
      standardFee: Number(value.standardFee),
      expressFee: Number(value.expressFee),
      freeAbove: value.freeAbove === '' ? null : Number(value.freeAbove),
      deliveryNote: value.deliveryNote,
    };
    const r = await act(setBusy,
      () => api('/api/admin/settings', { method: 'PATCH', body: { key: 'shipping', value: payload } }),
      'Shipping rates saved — checkout now charges these amounts');
    if (r) setSaved(JSON.stringify(value));
  }

  const freeAbove = value.freeAbove === '' ? null : Number(value.freeAbove);
  return (
    <div>
      <PageHead eyebrow="Sales" title="Shipping"
        sub="Nationwide Pakistan delivery. These rates are charged by cart pricing and checkout exactly as saved here.">
        {dirty && <span className="adm-dirty"><i />Unsaved changes</span>}
      </PageHead>

      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat-card"><p className="muted">Standard delivery</p><h2>{Number(value.standardFee) ? fmtPKR(value.standardFee) : 'Free'}</h2><p className="muted" style={{ fontSize: 12 }}>insured, 2–5 working days</p></div>
        <div className="stat-card"><p className="muted">Express delivery</p><h2>{fmtPKR(value.expressFee)}</h2><p className="muted" style={{ fontSize: 12 }}>halved automatically above the free-shipping threshold</p></div>
        <div className="stat-card"><p className="muted">Free standard shipping</p><h2>{freeAbove ? `above ${fmtPKR(freeAbove)}` : 'not offered'}</h2><p className="muted" style={{ fontSize: 12 }}>based on subtotal after coupon discount</p></div>
        <div className="stat-card"><p className="muted">Shipping collected</p><h2>{fmtPKR(stats.shippingCollected)}</h2><p className="muted" style={{ fontSize: 12 }}>from valid orders, all time</p></div>
        <div className="stat-card"><p className="muted">Orders shipped / delivered</p><h2>{stats.shippedOrDelivered}</h2><p className="muted" style={{ fontSize: 12 }}>{stats.awaitingShipment} awaiting shipment</p></div>
        <div className="stat-card"><p className="muted">Free-shipping orders</p><h2>{stats.freeShippingOrders}</h2><p className="muted" style={{ fontSize: 12 }}>valid orders charged PKR 0 shipping</p></div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <form className="card" onSubmit={save}>
          <h3 style={{ marginTop: 0 }}>Rates &amp; free-shipping threshold</h3>
          <p className="muted" style={{ fontSize: 14 }}>
            One nationwide zone: every Pakistani city is charged these rates at checkout.
            A free-shipping coupon also waives the standard fee.
          </p>
          <div className="form-grid">
            <Field label="Standard fee (PKR)" hint="Charged when the order is below the free-shipping threshold.">
              <input className="input" type="number" min="0" required value={value.standardFee}
                onChange={(e) => set('standardFee', e.target.value)} />
            </Field>
            <Field label="Express fee (PKR)" hint="Checkout halves this when the order reaches the threshold.">
              <input className="input" type="number" min="0" required value={value.expressFee}
                onChange={(e) => set('expressFee', e.target.value)} />
            </Field>
            <Field label="Free standard shipping above (PKR)" hint="Leave blank to never offer free standard shipping.">
              <input className="input" type="number" min="0" value={value.freeAbove ?? ''}
                onChange={(e) => set('freeAbove', e.target.value)} placeholder="e.g. 300000" />
            </Field>
          </div>
          <Field label="Delivery note (internal reference)">
            <textarea className="textarea" rows={2} value={value.deliveryNote}
              onChange={(e) => set('deliveryNote', e.target.value)} placeholder="Courier, cut-off times, packing notes…" />
          </Field>
          <button type="submit" className="btn btn-gold" disabled={busy || !dirty}>
            {busy ? <><span className="adm-spin" /> Saving…</> : <><Check size={16} /> Save shipping rates</>}
          </button>
          <div className="adm-honest" style={{ marginTop: 18 }}>
            <h4><Truck size={16} style={{ verticalAlign: -2 }} /> How checkout applies this</h4>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              Standard: {freeAbove ? `free at ${fmtPKR(freeAbove)}+, otherwise ${fmtPKR(value.standardFee || 0)}` : fmtPKR(value.standardFee || 0)}.
              Express: {fmtPKR(value.expressFee || 0)}{freeAbove ? `, or ${fmtPKR(Math.round((Number(value.expressFee) || 0) / 2))} at ${fmtPKR(freeAbove)}+` : ''}.
              Cash on delivery is always available at checkout — there is no COD on/off switch in the
              pricing code, so none is shown.
            </p>
          </div>
        </form>

        <section className="card">
          <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Recent shipments</h3>
            <Link href="/admin/orders" className="gold">All orders →</Link>
          </div>
          {!stats.recent.length ? <Empty text="No orders have shipped yet." /> : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Order</th><th>City</th><th>Method</th><th>Fee</th><th>Status</th><th>Placed</th></tr></thead>
              <tbody>{stats.recent.map((o) => (
                <tr key={o._id}>
                  <td><Link href={`/admin/orders/${o._id}`} className="gold">{o.orderNumber}</Link>
                    {o.trackingNumber && <div className="muted" style={{ fontSize: 12 }}>{o.courier ? `${o.courier} · ` : ''}{o.trackingNumber}</div>}</td>
                  <td>{o.shippingAddress?.city || '—'}</td>
                  <td>{o.shippingMethod === 'express' ? <span><Zap size={13} /> Express</span> : 'Standard'}</td>
                  <td>{o.shippingFee ? fmtPKR(o.shippingFee) : <span><Gift size={13} /> Free</span>}</td>
                  <td><Badge value={o.status} /></td>
                  <td>{fmtDate(o.createdAt)}</td>
                </tr>))}
              </tbody>
            </table></div>
          )}
          <p className="muted" style={{ fontSize: 13 }}>
            Tracking numbers and courier are set on each order under <Link href="/admin/orders" className="gold">Orders</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}
