import { adminPage, ser } from '../_guard';
import { DeniedPanel, Empty, Badge } from '@/components/admin/ui';
import CrudManager from '@/components/admin/CrudManager';
import { connectDB } from '@/lib/db';
import { Cart, Wishlist, Product, User, Newsletter } from '@/lib/models';
import { fmtPKR } from '@/lib/utils';

export const dynamic = 'force-dynamic';
const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

export default async function Page() {
  const { user, denied } = await adminPage('marketing');
  if (denied) return <DeniedPanel perm="marketing" role={user.role} />;
  await connectDB();
  const hourAgo = new Date(Date.now() - 3600000);
  const [abandoned, wishlists, subscribers] = await Promise.all([
    Cart.find({ 'items.0': { $exists: true }, updatedAt: { $lt: hourAgo } }).sort({ updatedAt: -1 }).limit(30).lean(),
    Wishlist.find({ 'productIds.0': { $exists: true } }).lean(),
    Newsletter.countDocuments({ status: 'subscribed' }),
  ]);
  const userIds = [...new Set(abandoned.map((c) => c.userId).filter(Boolean).map(String))];
  const users = userIds.length ? await User.find({ _id: { $in: userIds } }).select('name email').lean() : [];
  const userMap = Object.fromEntries(users.map((u) => [String(u._id), u]));

  // Wishlist analytics: most-wishlisted products + back-in-stock interest (out-of-stock wishlisted)
  const wishCounts = new Map();
  for (const w of wishlists) for (const pid of w.productIds || []) wishCounts.set(String(pid), (wishCounts.get(String(pid)) || 0) + 1);
  const wishProducts = wishCounts.size
    ? await Product.find({ _id: { $in: [...wishCounts.keys()] } }).select('name slug stock price').lean() : [];
  const wishRows = wishProducts
    .map((p) => ({ ...p, wishes: wishCounts.get(String(p._id)) || 0 }))
    .sort((a, b) => b.wishes - a.wishes).slice(0, 10);
  const backInStock = wishRows.filter((p) => p.stock === 0);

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
              <tbody>{ser(abandoned).map((c) => {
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
              <tbody>{ser(wishRows).map((p) => (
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
