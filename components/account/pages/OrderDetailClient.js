'use client';
import { fmtPKR } from '@/lib/utils.js';
import { StatusBadge, OrderTimeline, OrderItems, OrderTotals } from '@/components/checkout/ui.js';
import PrintInvoiceButton from '@/components/account/PrintInvoiceButton.js';
import OrderSteps from '@/components/account/OrderSteps.js';
import { api, useAccountData, AccountState, fmtDate, paymentState, titleCase } from '@/components/account/clientAccount.js';

export default function OrderDetailClient({ id }) {
  const { loading, error, data: order, retry, status } = useAccountData(
    async () => (await api(`/api/account/orders/${encodeURIComponent(id)}`)).order, [id]);
  if (loading || !order) {
    if (status === 404) return (
      <div className="empty acct-reveal">
        <i className="fa-solid fa-box-open" aria-hidden="true" />
        <p>Order not found.</p>
        <a className="btn btn-gold" href="/account/orders">My Orders</a>
      </div>
    );
    return <AccountState loading={loading} error={error} retry={retry} label="Loading your order…" />;
  }
  const addr = order.shippingAddress || {};
  const pay = paymentState(order);
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow"><a href="/account/orders" style={{ color: 'inherit' }}>← My Orders</a></p>
        <div className="acct-detail-head">
          <h1>Order <em>{order.orderNumber}</em></h1>
          <div className="acts">
            <StatusBadge status={order.status} />
            <span className={`badge acct-badge-${pay.tone}`}>{pay.label}</span>
            <a className="btn btn-ghost" href={`/account/track-order?order=${encodeURIComponent(order.orderNumber)}`}>
              <i className="fa-solid fa-truck-fast" aria-hidden="true" /> Track Order
            </a>
            <PrintInvoiceButton />
          </div>
        </div>
        <p>Placed on {fmtDate(order.createdAt)} · {pay.method} · {titleCase(order.shippingMethod || 'standard')} shipping</p>
      </div>

      <div className="acct-grid-2">
        <section className="card acct-reveal">
          <h2 style={{ marginTop: 0, fontSize: '1.35rem' }}>Delivery progress</h2>
          <OrderSteps order={order} />
          <div style={{ marginTop: '1.2rem' }}>
            <OrderTimeline order={order} />
          </div>
          {order.trackingNumber ? (
            <p className="acct-muted">
              Tracking <strong style={{ color: 'var(--forest)' }}>{order.trackingNumber}</strong>
              {order.courier ? ` via ${order.courier}` : ''}
            </p>
          ) : null}
          <h3 style={{ fontSize: '1.15rem' }}>Payment</h3>
          <p className="acct-muted" style={{ marginTop: 0 }}>
            <span className={`badge acct-badge-${pay.tone}`}>{pay.label}</span>{' '}
            {pay.detail} <a href="/account/payment-history" className="gold-link">Payment History</a>
          </p>
          <h3 style={{ fontSize: '1.15rem' }}>Shipping address</h3>
          <p className="acct-addr">
            <strong>{order.customer?.name}</strong>{order.customer?.phone ? ` · ${order.customer.phone}` : ''}<br />
            {addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}<br />
            {addr.city}{addr.province ? `, ${addr.province}` : ''}{addr.postalCode ? ` ${addr.postalCode}` : ''}<br />
            {addr.country || 'Pakistan'}
          </p>
          <p style={{ marginTop: 16 }}>
            <a href={`/account/support?order=${encodeURIComponent(order.orderNumber)}`} className="gold-link">
              Need help with this order? Open a support request
            </a>
          </p>
        </section>

        <section className="invoice card acct-reveal">
          <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span className="display" style={{ letterSpacing: '0.3em', fontSize: '1.4rem' }}>AUREVÉ<sup style={{ fontSize: '.4em', color: 'var(--gold-muted)' }}>®</sup></span>
            <span className="muted" style={{ fontSize: 12, letterSpacing: '0.24em' }}>INVOICE</span>
          </div>
          <p className="muted" style={{ fontSize: 13, lineHeight: 1.7 }}>
            Order {order.orderNumber} · {fmtDate(order.createdAt)}<br />
            {order.customer?.name} · {order.customer?.email}
          </p>
          <hr />
          <OrderItems items={order.items || []} />
          <hr />
          <OrderTotals order={order} />
          <p className="muted" style={{ fontSize: 12, marginTop: 14, lineHeight: 1.7 }}>
            Thank you for choosing AUREVÉ — Timeless by Design. Total payable: <strong>{fmtPKR(order.total)}</strong>
            {order.paymentMethod === 'cod' ? ' on delivery.' : '.'}
          </p>
        </section>
      </div>
    </div>
  );
}
