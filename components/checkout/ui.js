'use client';
import { useEffect, useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { fmtPKR, ORDER_FLOW } from '@/lib/utils.js';

export { fmtPKR, ORDER_FLOW };

export function guestId() {
  try {
    let id = localStorage.getItem('aureve_guest');
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : 'g-' + Date.now() + '-' + Math.random().toString(36).slice(2));
      localStorage.setItem('aureve_guest', id);
    }
    return id;
  } catch { return ''; }
}

export async function api(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  const gid = guestId();
  if (gid) headers['x-guest-id'] = gid;
  const res = await fetch(path, { credentials: 'same-origin', ...opts, headers });
  let data = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: res.status, data });
  return data;
}
export const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body || {}) });

export function toast(message, type = 'success') {
  try { window.dispatchEvent(new CustomEvent('aureve-toast', { detail: { message, type, id: Date.now() + Math.random() } })); } catch {}
}
export function ToastHost() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const on = (e) => {
      const t = e.detail;
      setItems((s) => [...s.slice(-3), t]);
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== t.id)), 4200);
    };
    window.addEventListener('aureve-toast', on);
    return () => window.removeEventListener('aureve-toast', on);
  }, []);
  return (
    <div className="toast-wrap" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={'toast' + (t.type === 'error' ? ' error' : '')} role={t.type === 'error' ? 'alert' : 'status'}
          style={t.type === 'error' ? { borderColor: '#b3261e' } : undefined}>{t.message}</div>
      ))}
    </div>
  );
}

/* Field — label + control + hint/error, wired for aria-describedby by id convention */
export function Field({ label, error, children, hint, htmlFor }) {
  return (
    <div className="lx-field">
      <label className="lx-label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error ? <p className="lx-hint">{hint}</p> : null}
      {error ? <p className="lx-error" role="alert"><AlertCircle size={15} /> {error}</p> : null}
    </div>
  );
}

export const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());
export const phoneOk = (p) => String(p || '').replace(/[^\d]/g, '').length >= 10;
export const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export function StatusBadge({ status }) {
  const bad = ['cancelled', 'returned', 'refunded', 'rejected'].includes(status);
  const good = ['delivered', 'approved', 'paid', 'cod_collected'].includes(status);
  return (
    <span className={'badge' + (good ? ' badge-gold' : bad ? ' badge-red' : '')}>
      {good && <Check size={12} />}{titleCase(status)}
    </span>
  );
}

export function OrderTimeline({ order }) {
  const status = order?.status || 'pending';
  if (['cancelled', 'returned', 'refunded'].includes(status)) {
    return (
      <div>
        <StatusBadge status={status} />
        <p className="muted" style={{ marginTop: 10, lineHeight: 1.7 }}>
          This order is {titleCase(status).toLowerCase()}. Contact the atelier if you need help.
        </p>
        <History order={order} />
      </div>
    );
  }
  const idx = Math.max(0, ORDER_FLOW.indexOf(status === 'return_requested' ? 'delivered' : status));
  return (
    <div>
      <ul className="lx-timeline" aria-label={`Order status: ${titleCase(status)}`}>
        {ORDER_FLOW.map((s, i) => (
          <li key={s} className={i < idx ? 'done' : i === idx ? 'current' : ''}>
            <strong>{titleCase(s)}</strong>
            {i === idx ? <span> — current</span> : null}
          </li>
        ))}
        {status === 'return_requested' ? <li className="current"><strong>Return Requested</strong><span> — current</span></li> : null}
      </ul>
      <History order={order} />
    </div>
  );
}
function History({ order }) {
  const h = order?.statusHistory || [];
  if (!h.length) return null;
  return (
    <ul className="lx-history">
      {[...h].reverse().map((x, i) => (
        <li key={i}><b>{titleCase(x.status)}</b> · {fmtDate(x.at)}{x.note ? ` — ${x.note}` : ''}</li>
      ))}
    </ul>
  );
}

export function OrderItems({ items = [] }) {
  return (
    <div>
      {items.map((it, i) => (
        <div key={it._id || i} className="lx-sum-item" style={{ borderBottomColor: 'var(--line-soft)' }}>
          {it.image ? <img src={it.image} alt={it.name || ''} /> : null}
          <div className="tx">
            <strong style={{ color: 'var(--forest)' }}>
              {it.slug ? <a href={`/product/${it.slug}`}>{it.name}</a> : it.name}
            </strong>
            <span style={{ color: 'var(--muted-dark)' }}>
              {it.variantLabel ? `${it.variantLabel} · ` : ''}Qty {it.qty}
              {it.customConfig ? ' · Custom configuration' : ''}
            </span>
            {it.customConfig
              ? <span style={{ display: 'block', color: 'var(--muted-dark)', fontSize: 12 }}>
                  {Object.entries(it.customConfig).map(([k, v]) => `${titleCase(k)}: ${titleCase(v)}`).join(' · ')}
                </span>
              : null}
          </div>
          <span className="amt" style={{ color: 'var(--emerald)' }}>{fmtPKR((it.unitPrice || 0) * (it.qty || 1))}</span>
        </div>
      ))}
    </div>
  );
}

export function OrderTotals({ order }) {
  const row = (l, v, total) => (
    <div className="lx-sum-row" style={total ? { borderTop: '1px solid var(--line)', marginTop: '.6rem', paddingTop: '.9rem' } : undefined}>
      <span style={{ color: total ? 'var(--forest)' : 'var(--muted-dark)', fontWeight: total ? 700 : 400 }}>{l}</span>
      <span style={total ? { fontFamily: 'var(--font-head)', fontSize: '1.3rem', fontWeight: 700, color: 'var(--emerald)' } : undefined}>{v}</span>
    </div>
  );
  return (
    <div style={{ marginTop: '.6rem' }}>
      {row('Subtotal', fmtPKR(order.subtotal))}
      {order.discount ? row(`Discount${order.couponCode ? ` (${order.couponCode})` : ''}`, '− ' + fmtPKR(order.discount)) : null}
      {row('Shipping', order.shippingFee ? fmtPKR(order.shippingFee) : 'Complimentary')}
      {row('Total', fmtPKR(order.total), true)}
      <p className="lx-hint" style={{ lineHeight: 1.7 }}>
        {order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online payment'} · {titleCase(order.paymentStatus || '')}
        {order.shippingMethod ? ` · ${titleCase(order.shippingMethod)} shipping` : ''}
        {order.trackingNumber ? ` · Tracking ${order.trackingNumber}${order.courier ? ` (${order.courier})` : ''}` : ''}
      </p>
    </div>
  );
}

export function trackAnalytics(type, extra = {}) {
  post('/api/analytics', { type, ...extra }).catch(() => {});
}
