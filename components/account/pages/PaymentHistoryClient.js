'use client';
import { fmtPKR } from '@/lib/utils.js';
import { api, useAccountData, AccountState, fmtDate, titleCase } from '@/components/account/clientAccount.js';

export default function PaymentHistoryClient() {
  const { loading, error, data, retry } = useAccountData(() => api('/api/account/payments'));
  if (loading || error || !data) return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>Payment <em>History</em></h1>
        <p>What you have paid, what is due on delivery, and any refunds — exactly as recorded, never rounded up to “paid”.</p>
      </div>
      <AccountState loading={loading} error={error} retry={retry} label="Loading your payment history…" />
    </div>
  );
  const { entries = [], transactions = [], summary = { paid: 0, due: 0, refunded: 0, count: 0 } } = data;
  const cards = [
    ['fa-solid fa-circle-check', 'Paid & collected', fmtPKR(summary.paid)],
    ['fa-solid fa-hand-holding-dollar', 'Due on delivery', fmtPKR(summary.due)],
    ['fa-solid fa-rotate-left', 'Refunded', fmtPKR(summary.refunded)],
    ['fa-solid fa-receipt', 'Orders', summary.count],
  ];
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>Payment <em>History</em></h1>
        <p>What you have paid, what is due on delivery, and any refunds — exactly as recorded, never rounded up to “paid”.</p>
      </div>

      <div className="acct-stats">
        {cards.map(([icon, label, value]) => (
          <div key={label} className="acct-stat acct-reveal">
            <i className={icon} aria-hidden="true" />
            <div className="sv">{value}</div>
            <div className="sl">{label}</div>
          </div>
        ))}
      </div>

      {!entries.length ? (
        <div className="empty acct-reveal">
          <i className="fa-solid fa-receipt" aria-hidden="true" />
          <p>No payments yet. Cash on Delivery orders appear here as “Pay on delivery” until the courier collects.</p>
          <a className="btn btn-gold" href="/shop">Explore the Collection</a>
        </div>
      ) : (
        <div className="acct-table-wrap acct-reveal">
          <table className="acct-table">
            <thead>
              <tr>
                <th scope="col">Order</th>
                <th scope="col">Date</th>
                <th scope="col">Method</th>
                <th scope="col">Status</th>
                <th scope="col" style={{ textAlign: 'right' }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.orderId}>
                  <td data-label="Order">
                    <span className="cell">
                      <a className="num" href={`/account/orders/${e.orderId}`}>{e.orderNumber}</a>
                      <span className="sub">Order {titleCase(e.orderStatus)}</span>
                    </span>
                  </td>
                  <td data-label="Date"><span className="cell">{fmtDate(e.date)}</span></td>
                  <td data-label="Method"><span className="cell">{e.method}</span></td>
                  <td data-label="Status">
                    <span className="cell">
                      <span className={`badge acct-badge-${e.tone}`}>{e.label}</span>
                      {e.detail ? <span className="sub">{e.detail}</span> : null}
                    </span>
                  </td>
                  <td data-label="Amount" style={{ textAlign: 'right' }}>
                    <span className="cell amt">{fmtPKR(e.amount)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {transactions.length ? (
        <section className="acct-section">
          <h2 className="acct-reveal" style={{ fontFamily: 'var(--font-head)', color: 'var(--forest)', fontSize: '1.45rem', margin: '0 0 1.1rem' }}>
            Gateway transactions
          </h2>
          <div className="acct-table-wrap acct-reveal">
            <table className="acct-table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Provider</th>
                  <th scope="col">Reference</th>
                  <th scope="col">Status</th>
                  <th scope="col" style={{ textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((t) => (
                  <tr key={t._id}>
                    <td data-label="Order"><span className="cell num">{t.orderNumber || '—'}<span className="sub">{fmtDate(t.createdAt)}</span></span></td>
                    <td data-label="Provider"><span className="cell">{t.provider || 'Online payment'}</span></td>
                    <td data-label="Reference"><span className="cell">{t.providerRef || '—'}</span></td>
                    <td data-label="Status">
                      <span className="cell">
                        <span className={`badge acct-badge-${t.status === 'paid' ? 'good' : t.status === 'failed' ? 'bad' : 'muted'}`}>
                          {titleCase(t.status)}
                        </span>
                      </span>
                    </td>
                    <td data-label="Amount" style={{ textAlign: 'right' }}>
                      <span className="cell amt">{fmtPKR(t.amount)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
