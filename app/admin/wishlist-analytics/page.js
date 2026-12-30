import Link from 'next/link';
import { adminPage, ser } from '../_guard';
import { DeniedPanel, Empty, PageHead, CsvButton, Badge } from '@/components/admin/ui';
import { connectDB } from '@/lib/db';
import { Wishlist, Product } from '@/lib/models';
import { fmtPKR, productPrice } from '@/lib/utils';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('marketing');
  if (denied) return <DeniedPanel perm="marketing" role={user.role} />;
  await connectDB();
  const [total, withItems, accountLists, guestLists, top, itemCount] = await Promise.all([
    Wishlist.countDocuments(),
    Wishlist.countDocuments({ 'productIds.0': { $exists: true } }),
    Wishlist.countDocuments({ userId: { $exists: true, $ne: null } }),
    Wishlist.countDocuments({ guestId: { $exists: true, $ne: null } }),
    Wishlist.aggregate([
      { $unwind: '$productIds' },
      { $group: { _id: '$productIds', wishlists: { $sum: 1 } } },
      { $sort: { wishlists: -1 } }, { $limit: 20 },
    ]),
    Wishlist.aggregate([{ $unwind: '$productIds' }, { $count: 'n' }]),
  ]);
  const totalItems = itemCount[0]?.n || 0;
  const products = await Product.find({ _id: { $in: top.map((t) => t._id) } })
    .select('name slug sku price salePrice stock status images soldCount').lean();
  const byId = Object.fromEntries(products.map((p) => [String(p._id), p]));
  const rows = top.map((t) => ({ wishlists: t.wishlists, product: byId[String(t._id)] })).filter((t) => t.product);
  const max = Math.max(1, ...rows.map((r) => r.wishlists));

  return (
    <div>
      <PageHead eyebrow="Customers & Marketing" title="Wishlist Analytics"
        sub="Counted from real wishlist records — account and guest wishlists alike.">
        <CsvButton filename="aureve-wishlist-analytics.csv" rows={[
          ['product', 'sku', 'wishlists', 'price', 'stock', 'sold'],
          ...rows.map(({ wishlists, product: p }) => [p.name, p.sku, wishlists, productPrice(p), p.stock, p.soldCount || 0]),
        ]} />
      </PageHead>
      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat-card"><p className="muted">Wishlists</p><h2>{total}</h2><p className="muted" style={{ fontSize: 12 }}>{withItems} with at least one item</p></div>
        <div className="stat-card"><p className="muted">Wishlisted items</p><h2>{totalItems}</h2><p className="muted" style={{ fontSize: 12 }}>{withItems ? `${Math.round((totalItems / withItems) * 10) / 10} per non-empty wishlist` : '—'}</p></div>
        <div className="stat-card"><p className="muted">Account wishlists</p><h2>{accountLists}</h2><p className="muted" style={{ fontSize: 12 }}>signed-in customers</p></div>
        <div className="stat-card"><p className="muted">Guest wishlists</p><h2>{guestLists}</h2><p className="muted" style={{ fontSize: 12 }}>not yet signed in</p></div>
        <div className="stat-card"><p className="muted">Most wishlisted</p><h2 style={{ fontSize: '1.3rem' }}>{rows[0]?.product.name || '—'}</h2><p className="muted" style={{ fontSize: 12 }}>{rows[0] ? `in ${rows[0].wishlists} wishlist(s)` : 'no wishlist items yet'}</p></div>
        <div className="stat-card"><p className="muted">Distinct products wishlisted</p><h2>{rows.length}</h2><p className="muted" style={{ fontSize: 12 }}>top 20 shown below</p></div>
      </div>
      <section className="card">
        <h3 style={{ marginTop: 0 }}>Most wishlisted timepieces</h3>
        {!rows.length ? <Empty text="No products have been wishlisted yet." /> : (
          <div className="table-wrap"><table className="tbl">
            <thead><tr><th>Product</th><th>Wishlists</th><th>Demand</th><th>Price</th><th>Stock</th><th>Sold</th><th>Status</th></tr></thead>
            <tbody>{ser(rows).map(({ wishlists, product: p }) => (
              <tr key={p._id}>
                <td><div className="flex gap" style={{ alignItems: 'center' }}>
                  {p.images?.[0]?.url && <img src={p.images[0].url} alt="" style={{ width: 38, height: 38, objectFit: 'cover', borderRadius: 7 }} />}
                  <span><Link href={`/admin/products/${p._id}`} className="gold">{p.name}</Link>
                    <div className="muted" style={{ fontSize: 12 }}>{p.sku}</div></span>
                </div></td>
                <td><strong>{wishlists}</strong></td>
                <td style={{ minWidth: 140 }}><div className="adm-bar-track"><div className="adm-bar-fill" style={{ width: `${Math.max(3, (wishlists / max) * 100)}%` }} /></div></td>
                <td>{fmtPKR(productPrice(p))}</td><td>{p.stock}</td><td>{p.soldCount || 0}</td>
                <td><Badge value={p.status} /></td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>
    </div>
  );
}
