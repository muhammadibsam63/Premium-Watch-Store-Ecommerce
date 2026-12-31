'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, toast, Badge, Empty, PageHead, Pagination, CsvButton, fmtDate } from './ui';
import { fmtPKR } from '@/lib/utils';

/* Wishlists admin: analytics + real wishlist records (product, owner,
   dates). Dates are the wishlist's created/updated dates — items have
   no per-item timestamp in the schema, and the UI says so. */
export default function WishlistsClient() {
  const [rows, setRows] = useState([]);
  const [top, setTop] = useState([]);
  const [stats, setStats] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (p = 1, query = q) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20 });
      if (query) qs.set('q', query);
      const d = await api(`/api/admin/wishlists?${qs}`);
      setRows(d.rows); setTop(d.top || []); setStats(d.stats);
      setTotal(d.total); setPages(d.pages); setPage(d.page);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [q]);
  useEffect(() => { load(1, ''); }, []); // eslint-disable-line

  const max = Math.max(1, ...top.map((t) => t.wishlists));

  return (
    <div>
      <PageHead eyebrow="Customers" title="Wishlists"
        sub="Real wishlist records and demand analytics — account and guest wishlists alike.">
        <CsvButton filename="aureve-wishlists.csv" rows={[
          ['product', 'sku', 'owner', 'owner_email', 'owner_type', 'price', 'stock', 'wishlist_created', 'wishlist_updated'],
          ...rows.map((r) => [r.product.name, r.product.sku, r.owner.name, r.owner.email, r.owner.type,
            r.product.price, r.product.stock, r.createdAt, r.updatedAt]),
        ]} />
      </PageHead>

      {stats && (
        <div className="stat-grid" style={{ marginBottom: 18 }}>
          <div className="stat-card"><p className="muted">Wishlists</p><h2>{stats.total}</h2>
            <p className="muted" style={{ fontSize: 12 }}>{stats.withItems} with at least one item</p></div>
          <div className="stat-card"><p className="muted">Wishlisted items</p><h2>{stats.totalItems}</h2>
            <p className="muted" style={{ fontSize: 12 }}>{stats.avgItems} per non-empty wishlist</p></div>
          <div className="stat-card"><p className="muted">Account wishlists</p><h2>{stats.accountLists}</h2>
            <p className="muted" style={{ fontSize: 12 }}>signed-in customers</p></div>
          <div className="stat-card"><p className="muted">Guest wishlists</p><h2>{stats.guestLists}</h2>
            <p className="muted" style={{ fontSize: 12 }}>not yet signed in</p></div>
          <div className="stat-card"><p className="muted">Most wishlisted</p>
            <h2 style={{ fontSize: '1.3rem' }}>{top[0]?.product.name || '—'}</h2>
            <p className="muted" style={{ fontSize: 12 }}>
              {top[0] ? `in ${top[0].wishlists} wishlist(s)` : 'no wishlist items yet'}</p></div>
        </div>
      )}

      <section className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginTop: 0 }}>Most wishlisted timepieces</h3>
        {!top.length ? <Empty text="No products have been wishlisted yet." /> : (
          <div className="table-wrap"><table className="tbl">
            <thead><tr><th>Product</th><th>Wishlists</th><th>Demand</th><th>Price</th><th>Stock</th><th>Status</th></tr></thead>
            <tbody>{top.map(({ wishlists, product: p }) => (
              <tr key={p.id}>
                <td><div className="flex gap" style={{ alignItems: 'center' }}>
                  {p.image && <img src={p.image} alt="" style={{ width: 38, height: 38, objectFit: 'cover', borderRadius: 7 }} />}
                  <span><Link href={`/admin/products/${p.id}`} className="gold">{p.name}</Link>
                    <div className="muted" style={{ fontSize: 12 }}>{p.sku}</div></span>
                </div></td>
                <td><strong>{wishlists}</strong></td>
                <td style={{ minWidth: 140 }}>
                  <div className="adm-bar-track"><div className="adm-bar-fill" style={{ width: `${Math.max(3, (wishlists / max) * 100)}%` }} /></div>
                </td>
                <td>{fmtPKR(p.price)}</td><td>{p.stock}</td><td><Badge value={p.status} /></td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h3 style={{ marginTop: 0 }}>Wishlist records</h3>
        <form className="adm-toolbar" onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input" placeholder="Search product, SKU, customer name or email…"
            value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 280 }} />
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
          <span className="muted" style={{ fontSize: 13 }}>{total} record(s)</span>
        </form>
        {loading ? <div className="skeleton" style={{ height: 220 }} />
          : !rows.length ? <Empty text="No wishlist records match." />
          : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr>
                <th>Product</th><th>Owner</th><th>Price</th><th>Stock</th>
                <th>In wishlists</th><th>Wishlist created</th><th>Last updated</th>
              </tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.id}>
                  <td><div className="flex gap" style={{ alignItems: 'center' }}>
                    {r.product.image && <img src={r.product.image} alt="" style={{ width: 38, height: 38, objectFit: 'cover', borderRadius: 7 }} />}
                    <span><Link href={`/admin/products/${r.product.id}`} className="gold">{r.product.name}</Link>
                      <div className="muted" style={{ fontSize: 12 }}>{r.product.sku}</div></span>
                  </div></td>
                  <td>{r.owner.type === 'account'
                    ? <><Link href={`/admin/users/${r.owner.id}`} className="gold">{r.owner.name}</Link>
                      <div className="muted" style={{ fontSize: 12 }}>{r.owner.email}</div></>
                    : <span className="badge">guest</span>}
                  </td>
                  <td>{fmtPKR(r.product.price)}</td>
                  <td>{r.product.stock === 0 ? <span className="badge badge-red">out of stock</span> : r.product.stock}</td>
                  <td>{r.product.wishlists}</td>
                  <td>{fmtDate(r.createdAt)}</td>
                  <td>{fmtDate(r.updatedAt)}</td>
                </tr>))}
              </tbody>
            </table></div>
          )}
        <p className="muted" style={{ fontSize: 12 }}>
          Dates are the wishlist’s own created/updated dates (items don’t carry individual timestamps).
        </p>
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </section>
    </div>
  );
}
