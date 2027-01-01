'use client';
import { useAdminPage, useAdminData, adminApi, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel, Empty, Badge } from '@/components/admin/ui';
import CrudManager from '@/components/admin/CrudManager';
import { fmtPKR } from '@/lib/utils';

const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

export default function Page() {
  const { user, denied, loading } = useAdminPage('marketing');
  const { data, loading: dataLoading, error } = useAdminData(async () => {
    const [wish, newsletter] = await Promise.all([
      adminApi('/api/admin/wishlist-analytics').catch(() => null),
      // Subscriber count needs the newsletter permission; marketing-only
      // roles see 0 here (campaign sending still targets the real list).
      adminApi('/api/admin/newsletter?limit=1').catch(() => null),
    ]);
    const wishRows = (wish?.top || [])
      .filter((t) => t.product)
      .map((t) => ({ ...t.product, wishes: t.wishlists }))
      .sort((a, b) => b.wishes - a.wishes)
      .slice(0, 10);
    return {
      // No abandoned-carts endpoint in the Express backend yet — the
      // panel renders its empty state until one lands.
      abandoned: [],
      userMap: {},
      wishRows,
      backInStock: wishRows.filter((p) => p.stock === 0),
      subscribers: newsletter?.subscribed || 0,
    };
  }, [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="marketing" role={user.role} />;
  if (error) return <AdminError error={error} />;
  const { abandoned, userMap, wishRows, backInStock, subscribers } = data;

  return (
    <CrudManager
      title="Marketing Campaigns" eyebrow="Sales"
      sub={`Email campaigns to ${subscribers} newsletter subscriber(s) or opted-in customers. If email is not configured, sending reports that honestly and logs the attempt.`}
      endpoint="/api/admin/campaigns"
      defaults={{ segment: 'newsletter', status: 'draft' }}
      rowAction={{ label: 'Send now', suffix: '/send', method: 'POST', confirm: 'Send campaign “{name}” to its segment now?' }}
      columns={[
        { key: 'name', label: 'Campaign' }, { key: 'subject', label: 'Subject' },
        { key: 'segment', label: 'Segment', format: 'badge' }, { key: 'status', label: 'Status', format: 'badge' },
        { key: 'sentCount', label: 'Sent' }, { key: 'sentAt', label: 'Sent at', format: 'date' },
      ]}
      fields={[
        { key: 'name', label: 'Campaign name', required: true },
        { key: 'segment', label: 'Segment', type: 'select', options: [
          { value: 'newsletter', label: 'Newsletter subscribers' },
          { value: 'customers', label: 'Customers who opted into marketing' },
        ] },
        { key: 'subject', label: 'Email subject', required: true, full: true },
        { key: 'body', label: 'Email body', type: 'textarea', rows: 8, full: true },
      ]}
    >
      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 18 }}>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Abandoned carts <span className="muted">(items, idle over 1 hour)</span></h3>
          {!abandoned.length ? <Empty text="No abandoned carts right now." /> : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Customer</th><th>Items</th><th>Cart value</th><th>Last active</th></tr></thead>
              <tbody>{abandoned.map((c) => {
                const owner = c.userId ? userMap[String(c.userId)] : null;
                const value = (c.items || []).reduce((s, i) => s + (i.unitPrice || 0) * (i.qty || 0), 0);
                return (
                  <tr key={c._id}>
                    <td>{owner ? <>{owner.name}<div className="muted" style={{ fontSize: 12 }}>{owner.email}</div></> : <span className="muted">Guest</span>}</td>
                    <td>{(c.items || []).map((i) => `${i.name} ×${i.qty}`).join(', ')}</td>
                    <td>{fmtPKR(value)}</td><td>{fmtDate(c.updatedAt)}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          )}
        </section>
        <section className="card" id="wishlist" style={{ scrollMarginTop: 110 }}>
          <h3 style={{ marginTop: 0 }}>Wishlist & back-in-stock interest</h3>
          {!wishRows.length ? <Empty text="No wishlist activity yet." /> : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Product</th><th>Wishlisted by</th><th>Stock</th></tr></thead>
              <tbody>{wishRows.map((p) => (
                <tr key={p._id}>
                  <td>{p.name}</td><td>{p.wishes}</td>
                  <td>{p.stock === 0 ? <span className="badge badge-red">out — restock demand</span> : p.stock}</td>
                </tr>))}
              </tbody>
            </table></div>
          )}
          {backInStock.length > 0 && (
            <p className="muted" style={{ fontSize: 13 }}>
              {backInStock.length} wishlisted product(s) are out of stock — customers are waiting on a restock.
            </p>
          )}
          <p style={{ margin: 0 }}><Badge value="note" /> <span className="muted" style={{ fontSize: 13 }}>Counts are live from customer wishlists.</span></p>
        </section>
      </div>
    </CrudManager>
  );
}
