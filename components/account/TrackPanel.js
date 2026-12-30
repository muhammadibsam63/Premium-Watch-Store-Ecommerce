'use client';
import { useEffect, useState } from 'react';
import { Field, api, toast, fmtPKR, fmtDate, titleCase, StatusBadge } from '@/components/checkout/ui.js';
import OrderSteps from './OrderSteps.js';

/* Order Tracking: the customer's in-flight orders (server-loaded) plus a
   lookup by order number scoped to their own account. Guest orders are
   pointed at the public tracking page, never silently merged. */
export default function TrackPanel({ initialActive = [], initialOrder = '' }) {
  const [active, setActive] = useState(initialActive);
  const [orderNumber, setOrderNumber] = useState(initialOrder || '');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');

  async function lookup(num) {
    const clean = String(num || '').trim();
    if (!clean) { setFieldError('Enter your order number (for example AUR-2026-XXXXXX).'); return; }
    setFieldError(''); setBusy(true); setError(''); setResult(null);
    try {
      const d = await api(`/api/account/track?orderNumber=${encodeURIComponent(clean)}`);
      setResult(d.order);
    } catch (e) {
      setError(e.message);
      toast(e.message, 'error');
    } finally { setBusy(false); }
  }
  useEffect(() => { if (initialOrder) lookup(initialOrder); /* eslint-disable-next-line */ }, []);

  const orderCard = (o, key) => (
    <section key={key} className="card acct-track-widget acct-reveal" style={{ marginBottom: '1.2rem' }}>
      <div className="tw-head">
        <div>
          <b>{o.orderNumber}</b>
          <span className="acct-muted acct-small" style={{ display: 'block', marginTop: 2 }}>
            Placed {fmtDate(o.createdAt)} · {(o.items || []).map((i) => i.name).filter(Boolean).join(', ') || 'AUREVÉ order'}
          </span>
        </div>
        <div className="acct-acts">
          <StatusBadge status={o.status} />
          {o.payment ? <span className={`badge acct-badge-${o.payment.tone}`}>{o.payment.label}</span> : null}
        </div>
      </div>
      <OrderSteps order={o} />
      <p className="acct-muted acct-small" style={{ margin: '.7rem 0 0' }}>
        {o.trackingNumber
          ? <>Tracking <strong>{o.trackingNumber}</strong>{o.courier ? ` via ${o.courier}` : ''} · </>
          : o.status === 'delivered' ? 'Delivered · ' : 'Tracking number appears here once your order ships · '}
        {titleCase(o.shippingMethod || 'standard')} shipping · Total {fmtPKR(o.total)}
        {o.payment?.detail ? ` · ${o.payment.detail}` : ''}
      </p>
      {(o.statusHistory || []).length ? (
        <ul className="lx-history" style={{ marginTop: '.9rem' }}>
          {[...o.statusHistory].reverse().map((h, i) => (
            <li key={i}><b>{titleCase(h.status)}</b> · {fmtDate(h.at)}{h.note ? ` — ${h.note}` : ''}</li>
          ))}
        </ul>
      ) : null}
      <div className="acct-acts" style={{ marginTop: '1rem' }}>
        <a className="btn btn-ghost" href={`/account/orders/${o._id}`}>View Order</a>
        <a className="btn btn-ghost" href={`/account/support?order=${encodeURIComponent(o.orderNumber)}`}>Get Help</a>
      </div>
    </section>
  );

  return (
    <div>
      <form className="card acct-reveal" noValidate
        onSubmit={(e) => { e.preventDefault(); lookup(orderNumber); }}
        style={{ marginBottom: '1.4rem' }}>
        <h2 style={{ marginTop: 0, fontSize: '1.35rem' }}>Find one of your orders</h2>
        <div style={{ display: 'flex', gap: '.8rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <Field label="Order number" error={fieldError} htmlFor="acct-track-number"
              hint="Orders placed while signed in. Guest checkout? Use the public Track Order page with your checkout email.">
              <input id="acct-track-number" className="input" value={orderNumber}
                aria-invalid={!!fieldError || undefined} autoComplete="off"
                onChange={(e) => setOrderNumber(e.target.value)} placeholder="AUR-2026-XXXXXX" />
            </Field>
          </div>
          <button className="btn btn-gold" disabled={busy} aria-busy={busy} style={{ marginTop: 28 }}>
            {busy ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-truck-fast" aria-hidden="true" />}
            {busy ? 'Finding…' : 'Track Order'}
          </button>
        </div>
        {error ? (
          <p role="alert" style={{ color: '#a52a21', lineHeight: 1.7, margin: '.4rem 0 0' }}>
            {error} <a href="/track-order" className="gold-link">Open public Track Order</a>
          </p>
        ) : null}
      </form>

      {result ? orderCard(result, 'result') : null}

      <h2 className="acct-reveal" style={{ fontFamily: 'var(--font-head)', color: 'var(--forest)', fontSize: '1.45rem', margin: '0 0 1.1rem' }}>
        In flight
      </h2>
      {active.length ? active.map((o) => orderCard(o, o._id)) : (
        <div className="empty acct-reveal">
          <i className="fa-solid fa-truck-fast" aria-hidden="true" />
          <p>No orders are on their way right now. When you place an order, its live timeline appears here.</p>
          <a className="btn btn-gold" href="/shop">Explore the Collection</a>
        </div>
      )}
    </div>
  );
}
