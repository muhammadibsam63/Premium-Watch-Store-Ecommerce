import Link from 'next/link';
import { adminPage, ser } from '../_guard';
import { DeniedPanel, Empty, PageHead, Badge, CsvButton } from '@/components/admin/ui';
import { connectDB } from '@/lib/db';
import { PaymentTx, Order } from '@/lib/models';
import { fmtPKR } from '@/lib/utils';

export const dynamic = 'force-dynamic';
const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

export default async function Page({ searchParams }) {
  const { user, denied } = await adminPage('orders');
  if (denied) return <DeniedPanel perm="orders" role={user.role} />;
  const sp = await searchParams;
  const status = sp?.status || '';
  await connectDB();
  const [txs, cod, codOrders] = await Promise.all([
    PaymentTx.find(status ? { status } : {}).sort({ createdAt: -1 }).limit(100).lean(),
    Order.aggregate([
      { $match: { paymentMethod: 'cod' } },
      { $group: { _id: '$paymentStatus', count: { $sum: 1 }, amount: { $sum: '$total' } } },
    ]),
    Order.find({ paymentMethod: 'cod', paymentStatus: 'cod_pending', status: { $nin: ['cancelled'] } })
      .sort({ createdAt: 1 }).limit(20).select('orderNumber customer total status createdAt').lean(),
  ]);
  const codPending = cod.find((c) => c._id === 'cod_pending') || { count: 0, amount: 0 };
  const codCollected = cod.find((c) => c._id === 'cod_collected') || { count: 0, amount: 0 };

  return (
    <div>
      <PageHead eyebrow="Sales" title="Payments" sub="Online payment transactions and cash-on-delivery position, from live records.">
        <CsvButton filename="aureve-payments.csv" rows={[
          ['orderNumber', 'provider', 'providerRef', 'amount', 'currency', 'status', 'date'],
          ...txs.map((t) => [t.orderNumber, t.provider, t.providerRef, t.amount, t.currency, t.status, t.createdAt]),
        ]} />
      </PageHead>
      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat-card"><p className="muted">COD awaiting collection</p><h2>{fmtPKR(codPending.amount)}</h2><p className="muted" style={{ fontSize: 12 }}>{codPending.count} order(s)</p></div>
        <div className="stat-card"><p className="muted">COD collected</p><h2>{fmtPKR(codCollected.amount)}</h2><p className="muted" style={{ fontSize: 12 }}>{codCollected.count} order(s)</p></div>
        <div className="stat-card"><p className="muted">Online transactions</p><h2>{txs.length}</h2><p className="muted" style={{ fontSize: 12 }}>{txs.filter((t) => t.status === 'paid').length} paid in this view</p></div>
      </div>

      <div className="tabs" style={{ marginBottom: 16 }}>
        {['', 'paid', 'pending', 'failed', 'refunded'].map((s) => (
          <a key={s || 'all'} href={s ? `/admin/payments?status=${s}` : '/admin/payments'} className={`tab ${status === s ? 'active' : ''}`}>
            {s || 'All transactions'}
          </a>
        ))}
      </div>

      <section className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginTop: 0 }}>Online payment transactions</h3>
        {!txs.length ? <Empty text="No online payment transactions recorded. COD orders are summarised above." /> : (
          <div className="table-wrap"><table className="tbl">
            <thead><tr><th>Order</th><th>Provider</th><th>Reference</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>{ser(txs).map((t) => (
              <tr key={t._id}>
                <td>{t.orderId ? <Link href={`/admin/orders/${t.orderId}`} className="gold">{t.orderNumber || 'Order'}</Link> : (t.orderNumber || '—')}</td>
                <td>{t.provider || '—'}</td><td>{t.providerRef || '—'}</td>
                <td>{fmtPKR(t.amount)} {t.currency !== 'PKR' ? t.currency : ''}</td>
                <td><Badge value={t.status} /></td><td>{fmtDate(t.createdAt)}</td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h3 style={{ marginTop: 0 }}>Oldest COD orders awaiting collection</h3>
        {!codOrders.length ? <Empty text="Nothing awaiting COD collection." /> : (
          <div className="table-wrap"><table className="tbl">
            <thead><tr><th>Order</th><th>Customer</th><th>Amount due</th><th>Order status</th><th>Placed</th></tr></thead>
            <tbody>{ser(codOrders).map((o) => (
              <tr key={o._id}>
                <td><Link href={`/admin/orders/${o._id}`} className="gold">{o.orderNumber}</Link></td>
                <td>{o.customer?.name || '—'}</td><td>{fmtPKR(o.total)}</td>
                <td><Badge value={o.status} /></td><td>{fmtDate(o.createdAt)}</td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
