'use client';
import { fmtPKR } from '@/lib/utils.js';
import { StatusBadge } from '@/components/checkout/ui.js';
import { api, useAccountData, AccountState, asList, fmtDate, paymentState } from '@/components/account/clientAccount.js';

export default function OrdersClient() {
  const { loading, error, data, retry } = useAccountData(async () => asList(await api('/api/account/orders'), 'orders'));
  const orders = data || [];
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>My <em>Orders</em></h1>
        <p>Every AUREVÉ order — payment, delivery status, tracking and invoice in one place.</p>
      </div>
      {loading || error ? <AccountState loading={loading} error={error} retry={retry} label="Loading your orders…" /> : !orders.length ? (
        <div className="empty acct-reveal">
          <i className="fa-solid fa-box-open" aria-hidden="true" />
          <p>You have not placed an order yet.</p>
          <a className="btn btn-gold" href="/shop">Explore the Collection</a>
        </div>
      ) : (
        <div className="acct-orders">
          {orders.map((o) => {
            const count = (o.items || []).reduce((s, i) => s + (i.qty || 0), 0);
            const first = (o.items || [])[0] || {};
            const pay = paymentState(o);
            const names = (o.items || []).map((i) => i.name).filter(Boolean);
            return (
              <article key={o._id} className="acct-order acct-reveal">
                {first.image
                  ? <img className="acct-thumb" src={first.image} alt={first.name || ''} loading="lazy" />
                  : <span className="acct-thumb acct-thumb-fallback" aria-hidden="true"><i className="fa-regular fa-clock" /></span>}
                <span className="grow">
                  <span className="num">{o.orderNumber}</span>
                  <span className="sub">
                    {names.join(', ') || 'AUREVÉ order'}
                    {count > 1 ? ` · ${count} items` : ''}
                  </span>
                  <span className="sub">
                    {fmtDate(o.createdAt)} · {pay.method}
                    {o.trackingNumber ? ` · Tracking ${o.trackingNumber}${o.courier ? ` (${o.courier})` : ''}` : ''}
                  </span>
                  <span className="badges" style={{ marginTop: '.55rem' }}>
                    <StatusBadge status={o.status} />
                    <span className={`badge acct-badge-${pay.tone}`}>{pay.label}</span>
                  </span>
                </span>
                <span className="total">
                  <span className="price">{fmtPKR(o.total)}</span>
                  <span>Order total</span>
                </span>
                <span className="row-acts">
                  <a className="btn btn-gold" href={`/account/orders/${o._id}`}
                    aria-label={`View order ${o.orderNumber}`}>View</a>
                  <a className="btn btn-ghost" href={`/account/track-order?order=${encodeURIComponent(o.orderNumber)}`}
                    aria-label={`Track order ${o.orderNumber}`}>Track</a>
                </span>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
