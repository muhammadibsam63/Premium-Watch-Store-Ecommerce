'use client';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import gsap from 'gsap';
import { MapPin, PackageSearch, AlertTriangle, ArrowRight, ShoppingBag } from 'lucide-react';
import { api, toast, Field, emailOk, StatusBadge, OrderTimeline, OrderItems, OrderTotals, fmtDate } from './ui.js';

export function OrderCard({ order }) {
  const addr = order.shippingAddress || {};
  return (
    <div className="lx-order-grid">
      <section className="lx-panel">
        <div className="lx-order-head">
          <h2>Order {order.orderNumber}</h2>
          <StatusBadge status={order.status || 'pending'} />
        </div>
        {order.createdAt ? <p className="lx-hint" style={{ marginTop: '.4rem' }}>Placed on {fmtDate(order.createdAt)}</p> : null}
        <OrderTimeline order={order} />
        {addr.line1 ? (
          <p style={{ display: 'flex', gap: '.6rem', marginTop: '1.4rem', paddingTop: '1.2rem', borderTop: '1px solid var(--line-soft)', color: 'var(--muted-dark)', lineHeight: 1.75 }}>
            <MapPin size={18} style={{ color: 'var(--gold-muted)', flex: 'none', marginTop: 3 }} />
            <span>Delivering to {order.customer?.name ? order.customer.name + ', ' : ''}{addr.line1}
              {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}{addr.province ? `, ${addr.province}` : ''}, {addr.country || 'Pakistan'}</span>
          </p>
        ) : null}
      </section>
      <section className="lx-panel">
        <span className="lx-eyebrow">The Pieces</span>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.7rem', fontWeight: 600, margin: '.5rem 0 .6rem' }}>Your Timepieces</h2>
        {order.items?.length
          ? <OrderItems items={order.items} />
          : <p className="muted">Item details will appear in your confirmation email.</p>}
        <OrderTotals order={order} />
      </section>
    </div>
  );
}

function GoldCheck() {
  return (
    <svg className="gold-check" width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true">
      <circle className="gold-check-ring" cx="48" cy="48" r="45" stroke="#D6B36A" strokeWidth="1.6" />
      <circle cx="48" cy="48" r="38" stroke="rgba(214,179,106,.35)" strokeWidth="1" strokeDasharray="3 5" />
      <path className="gold-check-mark" d="M32 49 L44 61 L66 36" stroke="#063D32" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function OrderSuccessView() {
  const params = useSearchParams();
  const orderNumber = params.get('order') || '';
  const [email, setEmail] = useState(params.get('email') || '');
  const [order, setOrder] = useState(null);
  const [state, setState] = useState('loading');
  const [err, setErr] = useState('');
  const rootRef = useRef(null);

  async function load(em) {
    if (!orderNumber || !emailOk(em)) { setState('need-email'); return; }
    setState('loading');
    try {
      const d = await api(`/api/orders/track?orderNumber=${encodeURIComponent(orderNumber)}&email=${encodeURIComponent(em)}`);
      setOrder(d.order); setState('ok');
    } catch (e) { setErr(e.message); setState('error'); }
  }
  useEffect(() => {
    let stored = null;
    try { stored = JSON.parse(sessionStorage.getItem('aureve_last_order') || 'null'); } catch {}
    const em = params.get('email') || stored?.email || '';
    if (em) setEmail(em);
    if (orderNumber && emailOk(em)) load(em);
    else if (stored && stored.orderNumber === orderNumber && stored.total != null) {
      setOrder({ status: 'pending', items: [], ...stored }); setState('ok');
    } else setState(orderNumber ? 'need-email' : 'no-order');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderNumber]);

  useEffect(() => {
    if (!rootRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.lx-success-anim', { opacity: 0, y: 34 }, { opacity: 1, y: 0, duration: 0.95, stagger: 0.12, ease: 'power3.out', clearProps: 'transform' });
    }, rootRef);
    return () => ctx.revert();
  }, [state]);

  return (
    <div ref={rootRef}>
      <div className="lx-success-hero">
        <div className="lx-success-anim"><GoldCheck /></div>
        <span className="lx-eyebrow center lx-success-anim" style={{ marginTop: '1.4rem' }}>Order Confirmed</span>
        <h1 className="lx-success-anim">Thank <em>You</em></h1>
        {orderNumber
          ? <p className="lx-success-anim">Your order <b>{orderNumber}</b> has been placed.
              {email ? <> A confirmation will be sent to <b>{email}</b>.</> : null}
              {' '}Our atelier will prepare your timepiece with care — payment is due in cash when it arrives.</p>
          : <p className="lx-success-anim">No order number was provided. If you just checked out, please check your email for confirmation.</p>}
      </div>

      <div>
        {state === 'loading' ? (
          <div className="lx-loading-note" aria-live="polite">
            <div className="lx-spinner" /><p>Loading your order summary…</p>
          </div>
        ) : null}
        {state === 'ok' && order ? <div className="lx-success-anim"><OrderCard order={order} /></div> : null}
        {state === 'need-email' ? (
          <form className="lx-panel lx-track-form"
            onSubmit={(e) => { e.preventDefault(); if (emailOk(email)) load(email); else toast('Enter the email used for this order.', 'error'); }}>
            <span className="lx-eyebrow">View Summary</span>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', fontWeight: 600, margin: '.6rem 0 1rem' }}>One Detail, Please</h2>
            <p className="muted" style={{ lineHeight: 1.7, marginBottom: '1.1rem' }}>Enter the email used for this order to view its full summary.</p>
            <Field label="Email address" htmlFor="os-email">
              <input id="os-email" className="lx-input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <button className="lx-btn gold block">View Order Summary <ArrowRight size={16} /></button>
          </form>
        ) : null}
        {state === 'error' ? (
          <div className="lx-empty">
            <div className="lx-empty-mark"><AlertTriangle size={28} /></div>
            <h3>Summary unavailable</h3>
            <p role="alert">{err || 'We could not load this order summary right now.'}</p>
            <p>Your order number above is your reference — you can track it any time.</p>
          </div>
        ) : null}
        {state === 'no-order' ? (
          <div className="lx-empty">
            <div className="lx-empty-mark"><PackageSearch size={28} /></div>
            <h3>Looking for an order?</h3>
            <p>Track any order with its number and the email used at checkout.</p>
            <div className="lx-empty-actions"><a className="lx-btn gold" href="/track-order">Track Your Order</a></div>
          </div>
        ) : null}
      </div>

      <div style={{ display: 'flex', gap: '.7rem', justifyContent: 'center', marginTop: '2.4rem', flexWrap: 'wrap' }}>
        <a className="lx-btn gold" href="/shop"><ShoppingBag size={16} /> Continue Shopping</a>
        <a className="lx-btn ghost" href={`/track-order${orderNumber ? `?order=${encodeURIComponent(orderNumber)}` : ''}`}>Track Your Order</a>
        <a className="lx-btn ghost" href="/account/orders">My Orders</a>
      </div>
    </div>
  );
}

export function TrackOrderView() {
  const params = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(params.get('order') || params.get('orderNumber') || '');
  const [email, setEmail] = useState(params.get('email') || '');
  const [order, setOrder] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fe, setFe] = useState({});
  const [err, setErr] = useState('');
  const resultRef = useRef(null);

  async function submit(e) {
    e.preventDefault();
    const f = {};
    if (!orderNumber.trim()) f.orderNumber = 'Enter your order number (for example AUR-2026-XXXXXX).';
    if (!emailOk(email)) f.email = 'Enter the email used for this order.';
    setFe(f); if (Object.keys(f).length) return;
    setBusy(true); setErr(''); setOrder(null);
    try {
      const d = await api(`/api/orders/track?orderNumber=${encodeURIComponent(orderNumber.trim())}&email=${encodeURIComponent(email.trim())}`);
      setOrder(d.order);
    } catch (ex) { setErr(ex.message); toast(ex.message, 'error'); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (!order || !resultRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(resultRef.current, { opacity: 0, y: 36 }, { opacity: 1, y: 0, duration: 0.85, ease: 'power3.out', clearProps: 'transform' });
  }, [order]);

  return (
    <div>
      <form onSubmit={submit} noValidate className="lx-panel lx-track-form">
        <span className="lx-eyebrow">Delivery Updates</span>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.7rem', fontWeight: 600, margin: '.6rem 0 1.2rem' }}>Find Your Order</h2>
        <Field label="Order number" error={fe.orderNumber} htmlFor="to-number">
          <input id="to-number" className="lx-input" value={orderNumber} aria-invalid={!!fe.orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)} placeholder="AUR-2026-XXXXXX" autoComplete="off" />
        </Field>
        <Field label="Email address" error={fe.email} htmlFor="to-email" hint="The email used at checkout.">
          <input id="to-email" className="lx-input" type="email" autoComplete="email" aria-invalid={!!fe.email}
            value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </Field>
        <button className="lx-btn gold block" disabled={busy}>
          <PackageSearch size={17} /> {busy ? 'Finding your order…' : 'Track Order'}
        </button>
        {err ? <p className="lx-alert" role="alert" style={{ marginTop: '1.1rem' }}><AlertTriangle size={18} /><span>{err}</span></p> : null}
      </form>
      {order ? <div ref={resultRef} style={{ marginTop: '2.4rem' }}><OrderCard order={order} /></div> : null}
    </div>
  );
}
