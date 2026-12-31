'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, act, toast, Badge, Empty, PageHead, Pagination, downloadCSV, fmtDay } from './ui';
import { fmtPKR, productPrice } from '@/lib/utils';

function parseCSV(text) {
  const rows = []; let row = [], cur = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim())) rows.push(row);
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

export default function ProductsClient({ initialQ = '' }) {
  const router = useRouter();
  const fileRef = useRef(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState(initialQ);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (p = 1, query = q, st = status) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20 });
      if (query) qs.set('q', query);
      if (st) qs.set('status', st);
      const d = await api(`/api/admin/products?${qs}`);
      setRows(d.rows); setTotal(d.total); setPages(d.pages); setPage(d.page); setSelected(new Set());
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [q, status]);

  useEffect(() => { load(1, initialQ, ''); }, []); // eslint-disable-line

  const toggle = (id) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r._id));

  async function bulk(action) {
    if (!selected.size) return toast('Select at least one product', 'error');
    if (action === 'delete' && !window.confirm(`Delete ${selected.size} product(s)? This cannot be undone.`)) return;
    const r = await act(setBusy, () => api('/api/admin/products/bulk', { method: 'POST', body: { ids: [...selected], action } }), (res) => res.message);
    if (r) load(page);
  }
  async function duplicate(row) {
    const r = await act(setBusy, () => api(`/api/admin/products/${row._id}/duplicate`, { method: 'POST', body: {} }), 'Product duplicated as draft');
    if (r) router.push(`/admin/products/${r._id}`);
  }
  async function remove(row) {
    if (!window.confirm(`Delete “${row.name}”? This cannot be undone.`)) return;
    const r = await act(setBusy, () => api(`/api/admin/products/${row._id}`, { method: 'DELETE' }), 'Product deleted');
    if (r) load(page);
  }
  async function exportAll() {
    const r = await act(setBusy, () => api('/api/admin/products?limit=100&page=1'), null);
    if (!r) return;
    downloadCSV('aureve-products.csv', [
      ['name', 'sku', 'slug', 'price', 'salePrice', 'stock', 'status', 'collectionSlug', 'categories', 'gender', 'movement', 'image', 'description', 'soldCount', 'views'],
      ...r.rows.map((p) => [p.name, p.sku, p.slug, p.price, p.salePrice ?? '', p.stock, p.status, p.collectionSlug || '', (p.categorySlugs || []).join('|'), p.gender, p.movement || '', p.images?.[0]?.url || '', p.description || '', p.soldCount, p.views]),
    ]);
    if (r.total > 100) toast(`Exported first 100 of ${r.total} products`, 'error');
  }
  async function importFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = parseCSV(text);
    if (!parsed.length) return toast('No data rows found in that CSV', 'error');
    if (!window.confirm(`Import ${parsed.length} row(s)? Existing SKUs will be updated.`)) return;
    const r = await act(setBusy, () => api('/api/admin/products/import', { method: 'POST', body: { rows: parsed } }), (res) => res.message);
    if (r?.errors?.length) toast(r.errors.slice(0, 3).join(' · '), 'error');
    if (r) load(1);
  }

  return (
    <div>
      <PageHead eyebrow="Catalogue" title="Products" sub={`${total} timepiece(s) in the house catalogue`}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={exportAll} disabled={busy}>Export CSV</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? 'Working…' : 'Import CSV'}</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={importFile} />
        <Link href="/admin/products/new" className="btn btn-gold">+ New Product</Link>
      </PageHead>
      <p className="muted" style={{ fontSize: 13, marginTop: -8 }}>
        CSV import columns: name, sku, slug, price, salePrice, stock, status, collectionSlug, categories (comma list), gender, movement, image, description.
      </p>
      <div className="card">
        <form className="adm-toolbar" onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input" placeholder="Search name, SKU, slug…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} />
          <select className="select" value={status} onChange={(e) => { setStatus(e.target.value); load(1, q, e.target.value); }} aria-label="Status filter">
            <option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option>
          </select>
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
        </form>
        {selected.size > 0 && (
          <div className="flex gap" style={{ flexWrap: 'wrap', marginBottom: 14, alignItems: 'center' }}>
            <strong>{selected.size} selected</strong>
            {['publish', 'unpublish', 'archive', 'unarchive', 'delete'].map((a) => (
              <button key={a} type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => bulk(a)} style={{ textTransform: 'capitalize' }}>{busy ? '…' : a}</button>
            ))}
          </div>
        )}
        {loading ? <div className="skeleton" style={{ height: 220 }} />
          : !rows.length ? <Empty text="No products match. Create the first timepiece." />
          : (
            <div className="table-wrap">
              <table className="tbl">
                <thead><tr>
                  <th><input type="checkbox" checked={allChecked} onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r._id)) : new Set())} aria-label="Select all" /></th>
                  <th>Product</th><th>SKU</th><th>Price</th><th>Stock</th><th>Sold</th><th>Status</th><th>Updated</th><th>Actions</th>
                </tr></thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p._id}>
                      <td><input type="checkbox" checked={selected.has(p._id)} onChange={() => toggle(p._id)} aria-label={`Select ${p.name}`} /></td>
                      <td>
                        <div className="flex gap" style={{ alignItems: 'center' }}>
                          {p.images?.[0]?.url && <img src={p.images[0].url} alt="" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 6 }} />}
                          <div><Link href={`/admin/products/${p._id}`} className="gold">{p.name}</Link>
                            <div className="muted" style={{ fontSize: 12 }}>
                              {p.collectionSlug || '—'} · {p.gender}
                              {p.variants?.length ? ` · ${p.variants.length} variant(s)` : ''}
                              {p.featured ? ' · featured' : ''}
                            </div></div>
                        </div>
                      </td>
                      <td>{p.sku}</td>
                      <td>{fmtPKR(productPrice(p))}{p.salePrice ? <div className="muted" style={{ fontSize: 12, textDecoration: 'line-through' }}>{fmtPKR(p.price)}</div> : null}</td>
                      <td>{p.stock === 0 ? <span className="badge badge-red">out of stock</span> : p.stock <= (p.lowStockThreshold ?? 3) ? <span className="badge badge-gold">{p.stock} low</span> : p.stock}</td>
                      <td>{p.soldCount || 0}</td>
                      <td><Badge value={p.status} /></td>
                      <td>{fmtDay(p.updatedAt)}</td>
                      <td><div className="flex gap" style={{ flexWrap: 'wrap' }}>
                        <Link href={`/admin/products/${p._id}`} className="btn btn-ghost btn-sm">Edit</Link>
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => duplicate(p)}>Duplicate</button>
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => remove(p)}>Delete</button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>
    </div>
  );
}
