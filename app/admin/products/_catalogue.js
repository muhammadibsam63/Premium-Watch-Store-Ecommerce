'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LayoutGrid, List, Star, Copy, Trash2, Eye, EyeOff, Pencil, Download, Upload, Search, X, Check,
} from 'lucide-react';
import { api, act, toast, Badge, PageHead, Pagination, Modal, fmtDay } from '@/components/admin/ui';
import { fmtPKR } from '@/lib/utils';

const SORTS = [
  ['updated_desc', 'Recently updated'], ['updated_asc', 'Oldest updated'],
  ['created_desc', 'Newest created'], ['name_asc', 'Name A–Z'], ['name_desc', 'Name Z–A'],
  ['price_asc', 'Price low → high'], ['price_desc', 'Price high → low'],
  ['stock_asc', 'Stock low → high'], ['stock_desc', 'Stock high → low'],
  ['sold_desc', 'Best selling'], ['sold_asc', 'Least selling'],
];
const VIEW_KEY = 'aureve-admin-products-view';

function StockCell({ row, onSaved }) {
  const [value, setValue] = useState(String(row.stock ?? 0));
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  useEffect(() => { setValue(String(row.stock ?? 0)); }, [row.stock]);
  const dirty = value !== String(row.stock ?? 0);
  async function save() {
    if (saving.current) return;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0) return toast('Stock must be a whole number, 0 or more', 'error');
    saving.current = true;
    const r = await act(setBusy,
      () => api(`/api/admin/products/${row._id}`, { method: 'PATCH', body: { stock: n, stockReason: 'Admin inline stock update' } }),
      `Stock for “${row.name}” set to ${n}`);
    saving.current = false;
    if (r) onSaved(r); else setValue(String(row.stock ?? 0));
  }
  return (
    <div>
      <div className="bi-stock-edit">
        <input type="number" min="0" step="1" value={value} disabled={busy}
          aria-label={`Stock for ${row.name}`}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (dirty) save(); } if (e.key === 'Escape') setValue(String(row.stock ?? 0)); }}
          onBlur={() => { if (dirty && !busy) save(); }} />
        {dirty && (
          <button type="button" className="bi-icon-btn is-on" disabled={busy} onClick={save} aria-label={`Save stock for ${row.name}`}>
            {busy ? '…' : <Check size={15} />}
          </button>
        )}
      </div>
      {row.stock <= 0
        ? <span className="badge badge-red" style={{ marginTop: 5 }}>out of stock</span>
        : row.stock <= (row.lowStockThreshold ?? 3)
          ? <span className="badge badge-gold" style={{ marginTop: 5 }}>low · threshold {row.lowStockThreshold ?? 3}</span>
          : null}
    </div>
  );
}

export default function CatalogueClient({ initialQ = '', initialStock = '', initialStatus = '', initialSort = '' }) {
  const router = useRouter();
  const fileRef = useRef(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [limit, setLimit] = useState(24);
  const [stats, setStats] = useState(null);
  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [canDelete, setCanDelete] = useState(false);
  const [role, setRole] = useState('');
  const [view, setView] = useState('table');
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [filters, setFilters] = useState({
    q: initialQ, status: initialStatus, collection: '', category: '',
    stock: initialStock, featured: '', minPrice: '', maxPrice: '',
    sort: SORTS.some(([v]) => v === initialSort) ? initialSort : 'updated_desc',
  });
  const [importState, setImportState] = useState(null); // {fileName, csv, report, checking, committing}
  const seq = useRef(0);
  const firstLoad = useRef(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_KEY);
      if (saved === 'grid' || saved === 'table') setView(saved);
    } catch { /* private mode */ }
  }, []);
  function pickView(v) {
    setView(v);
    try { window.localStorage.setItem(VIEW_KEY, v); } catch { /* ignore */ }
  }

  const queryString = useCallback((f, p, lim) => {
    const qs = new URLSearchParams({ page: String(p), limit: String(lim), sort: f.sort });
    for (const k of ['q', 'status', 'collection', 'category', 'stock', 'featured', 'minPrice', 'maxPrice']) {
      if (f[k] !== '' && f[k] != null) qs.set(k, f[k]);
    }
    return qs.toString();
  }, []);

  const load = useCallback(async (p = 1, f = filters, lim = limit) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const d = await api(`/api/admin/products?${queryString(f, p, lim)}`);
      if (seq.current !== mine) return;
      setRows(d.rows); setTotal(d.total); setPages(d.pages); setPage(d.page);
      setStats(d.stats); setCategories(d.categories || []); setCollections(d.collections || []);
      setCanDelete(!!d.canDelete); setRole(d.role || '');
      setSelected(new Set());
    } catch (e) {
      if (seq.current === mine) toast(e.message, 'error');
    } finally {
      if (seq.current === mine) setLoading(false);
    }
  }, [filters, limit, queryString]);

  useEffect(() => { if (firstLoad.current) { firstLoad.current = false; load(1); } }, []); // eslint-disable-line

  // Debounced search: typing filters server-side without a button press.
  const searchTimer = useRef(null);
  function setFilter(key, value, immediate = false) {
    const next = { ...filters, [key]: value };
    setFilters(next);
    if (['q', 'minPrice', 'maxPrice'].includes(key) && !immediate) {
      clearTimeout(searchTimer.current);
      searchTimer.current = setTimeout(() => load(1, next), 420);
    } else load(1, next);
  }
  function clearFilters() {
    const next = { q: '', status: '', collection: '', category: '', stock: '', featured: '', minPrice: '', maxPrice: '', sort: 'updated_desc' };
    setFilters(next); load(1, next);
  }
  const activeFilterCount = ['q', 'status', 'collection', 'category', 'stock', 'featured', 'minPrice', 'maxPrice']
    .filter((k) => filters[k] !== '').length;

  const collectionName = (slug) => collections.find((c) => c.slug === slug)?.name || slug || '—';
  const categoryNames = (slugs) => (slugs || []).map((s) => categories.find((c) => c.slug === s)?.name || s).join(', ') || '—';

  const toggleSelect = (id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r._id));

  function patchRow(updated) {
    setRows((rs) => rs.map((r) => (r._id === updated._id ? { ...r, ...updated } : r)));
  }

  async function quick(row, bodyData, successMsg) {
    setBusyId(row._id);
    const r = await act(null, () => api(`/api/admin/products/${row._id}`, { method: 'PATCH', body: bodyData }), successMsg);
    setBusyId('');
    if (r) { patchRow(r); load(page); }
    return r;
  }
  async function duplicate(row) {
    setBusyId(row._id);
    const r = await act(null, () => api(`/api/admin/products/${row._id}/duplicate`, { method: 'POST', body: {} }),
      (res) => res.message || 'Product duplicated as draft');
    setBusyId('');
    if (r?._id) router.push(`/admin/products/${r._id}`);
  }
  async function remove(row) {
    if (!window.confirm(`Delete “${row.name}” (${row.sku}) permanently? Past orders keep their own snapshot, but the product page will disappear. This cannot be undone.`)) return;
    setBusyId(row._id);
    const r = await act(null, () => api(`/api/admin/products/${row._id}`, { method: 'DELETE' }),
      (res) => res.message || 'Product deleted');
    setBusyId('');
    if (r) load(page);
  }
  async function bulk(action) {
    if (!selected.size) return toast('Select at least one product', 'error');
    if (action === 'delete' && !window.confirm(`Delete ${selected.size} product(s) permanently? This cannot be undone.`)) return;
    const r = await act(setBusy,
      () => api('/api/admin/products/bulk', { method: 'POST', body: { ids: [...selected], action } }),
      (res) => res.message);
    if (r) load(page);
  }
  async function exportCsv() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/products/export?${queryString(filters, 1, limit)}`);
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error || `Export failed (${res.status})`);
      }
      const count = res.headers.get('X-Export-Count');
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `aureve-products-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast(`Exported ${count ?? total} product(s)${activeFilterCount ? ' matching the current filters' : ''} to CSV`);
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  }
  async function importFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const csv = await file.text();
    setImportState({ fileName: file.name, csv, report: null, checking: true, committing: false });
    try {
      const report = await api('/api/admin/products/import', { method: 'POST', body: { csv, dryRun: true } });
      setImportState({ fileName: file.name, csv, report, checking: false, committing: false });
      toast(report.message, report.failed ? 'error' : 'success');
    } catch (err) {
      setImportState(null);
      toast(err.message, 'error');
    }
  }
  async function confirmImport() {
    if (!importState?.report) return;
    setImportState((s) => ({ ...s, committing: true }));
    const r = await act(null,
      () => api('/api/admin/products/import', { method: 'POST', body: { csv: importState.csv, dryRun: false } }),
      (res) => res.message);
    if (r) {
      setImportState((s) => (s ? { ...s, report: r, committing: false, done: true } : s));
      load(1);
    } else setImportState((s) => (s ? { ...s, committing: false } : s));
  }

  function rowActions(row) {
    const rowBusy = busy || busyId === row._id;
    return (
      <div className="bi-actions">
        <Link href={`/admin/products/${row._id}`} className="bi-icon-btn"><Pencil size={14} /> Edit</Link>
        <button type="button" className="bi-icon-btn" disabled={rowBusy} onClick={() => duplicate(row)}>
          <Copy size={14} /> {busyId === row._id ? 'Working…' : 'Duplicate'}
        </button>
        {row.status === 'published' ? (
          <button type="button" className="bi-icon-btn" disabled={rowBusy}
            onClick={() => quick(row, { status: 'draft' }, `“${row.name}” unpublished (draft)`)}>
            <EyeOff size={14} /> Unpublish
          </button>
        ) : (
          <button type="button" className="bi-icon-btn" disabled={rowBusy}
            onClick={() => quick(row, { status: 'published' }, `“${row.name}” published`)}>
            <Eye size={14} /> Publish
          </button>
        )}
        <button type="button" className={`bi-icon-btn${row.featured ? ' is-on' : ''}`} disabled={rowBusy}
          aria-pressed={!!row.featured}
          onClick={() => quick(row, { featured: !row.featured }, row.featured ? `“${row.name}” unfeatured` : `“${row.name}” featured`)}>
          <Star size={14} fill={row.featured ? 'currentColor' : 'none'} /> {row.featured ? 'Featured' : 'Feature'}
        </button>
        {canDelete && (
          <button type="button" className="bi-icon-btn is-danger" disabled={rowBusy} onClick={() => remove(row)}>
            <Trash2 size={14} /> Delete
          </button>
        )}
      </div>
    );
  }

  const statCards = stats ? [
    ['Total products', stats.total, 'whole catalogue'],
    ['Published', stats.published, 'live in store'],
    ['Draft', stats.draft, 'not visible'],
    ['Out of stock', stats.outOfStock, 'zero units'],
    ['Low stock', stats.lowStock, 'at/below threshold'],
    ['Featured', stats.featured, 'homepage eligible'],
  ] : [];

  return (
    <div className="bi">
      <PageHead eyebrow="Catalogue" title="Products"
        sub={`${total} timepiece(s) match · ${stats ? `${stats.total} in the house catalogue` : 'loading catalogue…'}`}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={exportCsv} disabled={busy} style={{ minHeight: 44 }}>
          <Download size={15} /> {busy ? 'Working…' : 'Export CSV'}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()} disabled={busy} style={{ minHeight: 44 }}>
          <Upload size={15} /> Import CSV
        </button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={importFile} />
        <Link href="/admin/products/new" className="btn btn-gold" style={{ minHeight: 44 }}>+ New Product</Link>
      </PageHead>

      <div className="bi-stats bi-stats--six">
        {loading && !stats
          ? Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton bi-skel" />)
          : statCards.map(([label, value, hint]) => (
            <div key={label} className="bi-stat">
              <p className="bi-stat-label">{label}</p>
              <p className="bi-stat-value">{value}</p>
              <p className="bi-stat-hint">{hint}</p>
            </div>
          ))}
      </div>

      <section className="bi-panel">
        <div className="bi-toolbar">
          <div className="bi-toolbar-row">
            <div className="bi-search" style={{ position: 'relative' }}>
              <Search size={16} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: '#8a7a52', pointerEvents: 'none' }} />
              <input className="input" placeholder="Search name, SKU or slug…" value={filters.q}
                style={{ paddingLeft: 38 }} aria-label="Search products by name, SKU or slug"
                onChange={(e) => setFilter('q', e.target.value)} />
            </div>
            <div className="bi-viewtoggle" role="group" aria-label="Catalogue view">
              <button type="button" className={view === 'table' ? 'active' : ''} aria-pressed={view === 'table'} onClick={() => pickView('table')}>
                <List size={15} /> Table
              </button>
              <button type="button" className={view === 'grid' ? 'active' : ''} aria-pressed={view === 'grid'} onClick={() => pickView('grid')}>
                <LayoutGrid size={15} /> Grid
              </button>
            </div>
          </div>
          <div className="bi-toolbar-row">
            <select className="select" value={filters.category} aria-label="Category filter"
              onChange={(e) => setFilter('category', e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
            <select className="select" value={filters.collection} aria-label="Collection filter"
              onChange={(e) => setFilter('collection', e.target.value)}>
              <option value="">All collections</option>
              {collections.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
            <select className="select" value={filters.stock} aria-label="Stock status filter"
              onChange={(e) => setFilter('stock', e.target.value)}>
              <option value="">Any stock</option>
              <option value="in">In stock</option>
              <option value="low">Low stock</option>
              <option value="out">Out of stock</option>
            </select>
            <select className="select" value={filters.status} aria-label="Publication filter"
              onChange={(e) => setFilter('status', e.target.value)}>
              <option value="">Published + draft + archived</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
            <select className="select" value={filters.featured} aria-label="Featured filter"
              onChange={(e) => setFilter('featured', e.target.value)}>
              <option value="">Featured: any</option>
              <option value="true">Featured only</option>
              <option value="false">Not featured</option>
            </select>
            <div className="bi-price">
              <input className="input" type="number" min="0" placeholder="Min PKR" value={filters.minPrice}
                aria-label="Minimum price" onChange={(e) => setFilter('minPrice', e.target.value)} />
              <span aria-hidden="true">–</span>
              <input className="input" type="number" min="0" placeholder="Max PKR" value={filters.maxPrice}
                aria-label="Maximum price" onChange={(e) => setFilter('maxPrice', e.target.value)} />
            </div>
            <select className="select" value={filters.sort} aria-label="Sort products"
              onChange={(e) => setFilter('sort', e.target.value)}>
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select className="select" value={limit} aria-label="Products per page"
              onChange={(e) => { const lim = Number(e.target.value); setLimit(lim); load(1, filters, lim); }}>
              {[12, 24, 48, 96].map((n) => <option key={n} value={n}>{n} / page</option>)}
            </select>
            {activeFilterCount > 0 && (
              <button type="button" className="bi-icon-btn" onClick={clearFilters}><X size={14} /> Clear {activeFilterCount} filter(s)</button>
            )}
          </div>
          <p className="bi-filter-count" style={{ margin: 0 }}>
            {loading ? 'Loading products…' : `${total} product(s) match the current filters · page ${page} of ${pages}`}
            {!canDelete && role && <> · Signed in as {role.replace(/_/g, ' ')} — deletion is restricted to Super Admin/Admin, so delete actions are hidden.</>}
          </p>
        </div>

        {selected.size > 0 && (
          <div className="bi-bulkbar" role="group" aria-label="Bulk actions">
            <strong>{selected.size} selected</strong>
            {[['publish', 'Publish'], ['unpublish', 'Unpublish'], ['archive', 'Archive'], ['unarchive', 'Unarchive (to draft)'], ['feature', 'Feature'], ['unfeature', 'Unfeature']].map(([a, l]) => (
              <button key={a} type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => bulk(a)}>
                {busy ? 'Working…' : l}
              </button>
            ))}
            {canDelete && (
              <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => bulk('delete')}>
                {busy ? 'Working…' : 'Delete selected'}
              </button>
            )}
            <button type="button" className="bi-icon-btn" onClick={() => setSelected(new Set())}>Clear selection</button>
          </div>
        )}

        {loading && !rows.length ? (
          <div aria-busy="true" aria-label="Loading products">
            <div className="skeleton bi-skel" style={{ minHeight: 320 }} />
          </div>
        ) : !rows.length ? (
          <div className="bi-empty">
            <p style={{ marginTop: 0 }}>No products match these filters.</p>
            {activeFilterCount > 0
              ? <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>Clear filters</button>
              : <Link href="/admin/products/new" className="btn btn-gold btn-sm">Create the first timepiece</Link>}
          </div>
        ) : view === 'table' ? (
          <div className="bi-table-wrap" tabIndex={0} aria-label="Products table, scrollable">
            <table className="bi-table">
              <thead><tr>
                <th><input type="checkbox" className="bi-check" checked={allChecked}
                  onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r._id)) : new Set())}
                  aria-label="Select all products on this page" /></th>
                <th>Product</th><th>SKU</th><th>Collection</th><th>Category</th>
                <th>Price</th><th>Sale price</th><th>Stock</th><th>Sold</th>
                <th>Publication</th><th>Last updated</th><th>Actions</th>
              </tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p._id} className={selected.has(p._id) ? 'is-selected' : ''}>
                    <td><input type="checkbox" className="bi-check" checked={selected.has(p._id)}
                      onChange={() => toggleSelect(p._id)} aria-label={`Select ${p.name}`} /></td>
                    <td className="bi-wrap-cell">
                      <div style={{ display: 'flex', gap: 12, alignItems: 'center', minWidth: 210 }}>
                        {p.images?.[0]?.url
                          ? <img className="bi-thumb" src={p.images[0].url} alt="" loading="lazy" />
                          : <span className="bi-thumb-none">No image</span>}
                        <div style={{ minWidth: 0 }}>
                          <Link href={`/admin/products/${p._id}`} className="bi-prod-name">{p.name}</Link>
                          <span className="bi-cell-sub">{p.slug}{p.featured ? ' · ★ featured' : ''}{p.variants?.length ? ` · ${p.variants.length} variant(s)` : ''}</span>
                        </div>
                      </div>
                    </td>
                    <td>{p.sku}</td>
                    <td className="bi-wrap-cell">{collectionName(p.collectionSlug)}</td>
                    <td className="bi-wrap-cell">{categoryNames(p.categorySlugs)}</td>
                    <td>{fmtPKR(p.price)}</td>
                    <td>{p.salePrice ? fmtPKR(p.salePrice) : '—'}</td>
                    <td><StockCell row={p} onSaved={patchRow} /></td>
                    <td><strong>{p.soldQty ?? 0}</strong><span className="bi-cell-sub">from orders</span></td>
                    <td><Badge value={p.status} /></td>
                    <td>{fmtDay(p.updatedAt)}</td>
                    <td>{rowActions(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bi-cards">
            {rows.map((p) => (
              <article key={p._id} className={`bi-card${selected.has(p._id) ? ' is-selected' : ''}`}>
                <div className="bi-card-media">
                  {p.images?.[0]?.url
                    ? <img src={p.images[0].url} alt={p.images[0].alt || p.name} loading="lazy" />
                    : <span className="bi-thumb-none">No image yet</span>}
                  <label className="bi-card-check">
                    <input type="checkbox" className="bi-check" checked={selected.has(p._id)}
                      onChange={() => toggleSelect(p._id)} aria-label={`Select ${p.name}`} />
                  </label>
                  <div className="bi-card-badges">
                    <Badge value={p.status} />
                    {p.featured && <span className="badge badge-gold">★ featured</span>}
                    {p.stock <= 0 && <span className="badge badge-red">out of stock</span>}
                  </div>
                </div>
                <div className="bi-card-body">
                  <h4><Link href={`/admin/products/${p._id}`} className="bi-prod-name">{p.name}</Link></h4>
                  <span className="bi-card-meta">{p.sku} · {collectionName(p.collectionSlug)} · {categoryNames(p.categorySlugs)}</span>
                  <span className="bi-card-price">
                    {fmtPKR(p.salePrice && p.salePrice < p.price ? p.salePrice : p.price)}
                    {p.salePrice ? <span className="bi-strike">{fmtPKR(p.price)}</span> : null}
                  </span>
                  <span className="bi-card-meta">{p.soldQty ?? 0} sold (from orders) · updated {fmtDay(p.updatedAt)}</span>
                  <StockCell row={p} onSaved={patchRow} />
                </div>
                <div className="bi-card-foot">{rowActions(p)}</div>
              </article>
            ))}
          </div>
        )}

        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
        <p className="muted" style={{ fontSize: 12.5, marginTop: 14 }}>
          CSV columns: name, sku, slug, description, price, salePrice, stock, status, collectionSlug,
          categories (| separated), gender, movement, caseMaterial, caseSize, dialColor, strapMaterial,
          waterResistance, featured, images (| separated URLs). Import checks every row first and shows a
          report — existing SKUs update in place, nothing is duplicated.
        </p>
      </section>

      {importState && (
        <Modal title={`Import — ${importState.fileName}`} wide onClose={() => !importState.committing && setImportState(null)}>
          {importState.checking || !importState.report ? (
            <div aria-busy="true"><div className="skeleton bi-skel" style={{ minHeight: 180 }} />
              <p className="muted">Validating every row against the catalogue… nothing is saved yet.</p></div>
          ) : (
            <>
              <p style={{ marginTop: 0 }}>
                <strong>{importState.report.total} row(s)</strong> — {importState.report.created}{' '}
                {importState.done ? 'created' : 'new'}, {importState.report.updated}{' '}
                {importState.done ? 'updated' : 'update(s) to existing SKUs'}
                {importState.report.failed ? <>, <strong style={{ color: '#A3332C' }}>{importState.report.failed} with errors</strong></> : ', no errors'}.
                {!importState.done && ' Review the report, then confirm to save. Rows with errors are skipped.'}
              </p>
              <div className="bi-report" tabIndex={0} aria-label="Import row report">
                <table>
                  <thead><tr><th>Row</th><th>SKU</th><th>Name</th><th>Result</th></tr></thead>
                  <tbody>
                    {importState.report.report.map((r) => (
                      <tr key={r.line} className={r.action === 'error' ? 'is-error' : ''}>
                        <td>{r.line}</td><td>{r.sku || '—'}</td><td>{r.name || '—'}</td>
                        <td>{r.action === 'error' ? r.error : r.action.replace('would-', 'will ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex gap" style={{ justifyContent: 'flex-end', marginTop: 18, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-ghost" disabled={importState.committing}
                  onClick={() => setImportState(null)}>
                  {importState.done ? 'Close' : 'Cancel — save nothing'}
                </button>
                {!importState.done && (
                  <button type="button" className="btn btn-gold" disabled={importState.committing}
                    onClick={confirmImport} style={{ minHeight: 46 }}>
                    {importState.committing ? 'Importing…' : `Confirm import (${importState.report.created + importState.report.updated} row(s))`}
                  </button>
                )}
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
