'use client';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAdminPage, useAdminData, adminApi, fetchAllRows, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel, Empty, PageHead, Badge, CsvButton } from '@/components/admin/ui';
import { fmtPKR } from '@/lib/utils';

const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

function PaymentsPage() {
  const { user, denied, loading } = useAdminPage('orders');
  const sp = useSearchParams();
  const status = sp?.get('status') || '';
  const { data, loading: dataLoading, error } = useAdminData(async () => {
    const [payments, allOrders] = await Promise.all([
      adminApi(`/api/admin/payments?limit=100${status ? `&status=${encodeURIComponent(status)}` : ''}`),
      fetchAllRows('/api/admin/orders'),
    ]);
    return {
      txs: payments?.rows || [],
      cod: payments?.cod || [],
      codOrders: allOrders
        .filter((o) => o.paymentMethod === 'cod' && o.paymentStatus === 'cod_pending' && o.status !== 'cancelled')
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
        .slice(0, 20),
    };
  }, [status], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="orders" role={user.role} />;
  if (error) return <AdminError error={error} />;
  const { txs, cod, codOrders } = data;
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
            <tbody>{txs.map((t) => (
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
            <tbody>{codOrders.map((o) => (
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

export default function Page() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <PaymentsPage />
    </Suspense>
  );
}
