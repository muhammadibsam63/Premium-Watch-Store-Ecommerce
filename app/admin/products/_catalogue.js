'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  LayoutGrid, List, Star, Copy, Trash2, Eye, EyeOff, Pencil, Download, Upload,
  Search, X, Check, SlidersHorizontal, Archive, ArchiveRestore, PackageSearch, TriangleAlert,
} from 'lucide-react';
import { api, act, toast, Pagination, Modal, fmtDay } from '@/components/admin/ui';
import { Drawer, DrawerSection, OverflowMenu } from '@/components/admin/Drawer';
import { fmtPKR } from '@/lib/utils';
import { apiUrl, guestHeaders } from '@/lib/api.js';

/* AUREVÉ CATALOGUE CONTROL (stream B).
   Same API / RBAC / audit / toasts as before — presentation re-architected:
   compact fixed-layout table that fits without horizontal scroll, secondary
   detail in a right-hand quick-view drawer, mobile cards + filter sheet. */

const SORTS = [
  ['updated_desc', 'Recently updated'], ['updated_asc', 'Oldest updated'],
  ['created_desc', 'Newest created'], ['name_asc', 'Name A–Z'], ['name_desc', 'Name Z–A'],
  ['price_asc', 'Price low → high'], ['price_desc', 'Price high → low'],
  ['stock_asc', 'Stock low → high'], ['stock_desc', 'Stock high → low'],
  ['sold_desc', 'Best selling'], ['sold_asc', 'Least selling'],
];
const VIEW_KEY = 'aureve-admin-products-view';
const EMPTY_FILTERS = {
  q: '', status: '', collection: '', category: '', stock: '', featured: '',
  minPrice: '', maxPrice: '', sort: 'updated_desc',
};

export function StatusPill({ status }) {
  const cls = status === 'published' ? 'is-green' : status === 'archived' ? 'is-grey' : 'is-gold';
  return <span className={`admB-badge ${cls}`}>{String(status || 'draft').replace(/_/g, ' ')}</span>;
}

function StockCell({ row, onSaved, compact = false }) {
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
    <div data-no-drawer>
      <div className="admB-stock">
        <input type="number" min="0" step="1" value={value} disabled={busy}
          aria-label={`Stock for ${row.name}`}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (dirty) save(); } if (e.key === 'Escape') setValue(String(row.stock ?? 0)); }}
          onBlur={() => { if (dirty && !busy) save(); }} />
        {dirty && (
          <button type="button" className="admB-iconbtn is-on" disabled={busy} onClick={save}
            aria-label={`Save stock for ${row.name}`} style={{ width: 34, height: 38 }}>
            {busy ? '…' : <Check size={15} />}
          </button>
        )}
      </div>
      {!compact && (row.stock <= 0
        ? <span className="admB-stock-note is-out">Out of stock</span>
        : row.stock <= (row.lowStockThreshold ?? 3)
          ? <span className="admB-stock-note is-low">Low · ≤ {row.lowStockThreshold ?? 3}</span>
          : null)}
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
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [drawerSnap, setDrawerSnap] = useState(null);
  const [filters, setFilters] = useState({
    ...EMPTY_FILTERS, q: initialQ, status: initialStatus, stock: initialStock,
    sort: SORTS.some(([v]) => v === initialSort) ? initialSort : 'updated_desc',
  });
  const [importState, setImportState] = useState(null);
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
      setLoadError('');
    } catch (e) {
      if (seq.current === mine) { setLoadError(e.message); toast(e.message, 'error'); }
    } finally {
      if (seq.current === mine) setLoading(false);
    }
  }, [filters, limit, queryString]);

  useEffect(() => { if (firstLoad.current) { firstLoad.current = false; load(1); } }, []); // eslint-disable-line

  const searchTimer = useRef(null);
  function setFilter(key, value, immediate = false) {
    const next = { ...filters, [key]: value };
    setFilters(next);
    if (['q', 'minPrice', 'maxPrice'].includes(key) && !immediate) {
      clearTimeout(searchTimer.current);
      searchTimer.current = setTimeout(() => load(1, next), 420);
    } else load(1, next);
  }
  function patchFilters(patch) {
    const next = { ...filters, ...patch };
    setFilters(next);
    load(1, next);
  }
  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    load(1, EMPTY_FILTERS);
  }
  const collectionName = (slug) => collections.find((c) => c.slug === slug)?.name || slug || '—';
  const categoryNames = (slugs) => (slugs || []).map((s) => categories.find((c) => c.slug === s)?.name || s).join(', ') || '—';

  const chips = [];
  if (filters.q) chips.push(['q', `Search “${filters.q}”`]);
  if (filters.category) chips.push(['category', categoryNames([filters.category])]);
  if (filters.collection) chips.push(['collection', collectionName(filters.collection)]);
  if (filters.stock) chips.push(['stock', { in: 'In stock', low: 'Low stock', out: 'Out of stock' }[filters.stock]]);
  if (filters.status) chips.push(['status', filters.status[0].toUpperCase() + filters.status.slice(1)]);
  if (filters.featured) chips.push(['featured', filters.featured === 'true' ? 'Featured only' : 'Not featured']);
  if (filters.minPrice) chips.push(['minPrice', `From ${fmtPKR(filters.minPrice)}`]);
  if (filters.maxPrice) chips.push(['maxPrice', `Up to ${fmtPKR(filters.maxPrice)}`]);
  const activeFilterCount = chips.length;

  const toggleSelect = (id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r._id));

  function patchRow(updated) {
    setRows((rs) => rs.map((r) => (r._id === updated._id ? { ...r, ...updated } : r)));
    setDrawerSnap((s) => (s && s._id === updated._id ? { ...s, ...updated } : s));
  }
  const drawerProduct = drawerSnap
    ? (rows.find((r) => r._id === drawerSnap._id) || drawerSnap)
    : null;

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
    if (r) { setDrawerSnap((s) => (s?._id === row._id ? null : s)); load(page); }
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
      const res = await fetch(apiUrl(`/api/admin/products/export?${queryString(filters, 1, limit)}`), {
        credentials: 'include', headers: { ...guestHeaders() },
      });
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

  function menuItems(row) {
    const rowBusy = busy || busyId === row._id;
    const items = [
      {
        label: row.featured ? 'Remove from featured' : 'Feature product',
        icon: <Star size={15} fill={row.featured ? 'currentColor' : 'none'} />,
        disabled: rowBusy,
        onClick: () => quick(row, { featured: !row.featured },
          row.featured ? `“${row.name}” unfeatured` : `“${row.name}” featured`),
      },
      row.status === 'published'
        ? {
          label: 'Unpublish to draft', icon: <EyeOff size={15} />, disabled: rowBusy,
          onClick: () => quick(row, { status: 'draft' }, `“${row.name}” unpublished (draft)`),
        }
        : {
          label: 'Publish product', icon: <Eye size={15} />, disabled: rowBusy,
          onClick: () => quick(row, { status: 'published' }, `“${row.name}” published`),
        },
      row.status === 'archived'
        ? {
          label: 'Unarchive to draft', icon: <ArchiveRestore size={15} />, disabled: rowBusy,
          onClick: () => quick(row, { status: 'draft' }, `“${row.name}” unarchived (draft)`),
        }
        : {
          label: 'Archive product', icon: <Archive size={15} />, disabled: rowBusy,
          onClick: () => quick(row, { status: 'archived' }, `“${row.name}” archived`),
        },
    ];
    if (canDelete) {
      items.push({
        label: 'Delete permanently', icon: <Trash2 size={15} />, danger: true,
        separatorBefore: true, disabled: rowBusy, onClick: () => remove(row),
      });
    }
    return items;
  }

  function rowActions(row) {
    const rowBusy = busy || busyId === row._id;
    return (
      <div className="admB-actions" data-no-drawer>
        <Link href={`/admin/products/${row._id}`} className="admB-iconbtn"
          aria-label={`Edit ${row.name}`} title="Edit product">
          <Pencil size={15} />
        </Link>
        <button type="button" className="admB-iconbtn" disabled={rowBusy}
          aria-label={`Duplicate ${row.name}`} title="Duplicate as draft"
          onClick={() => duplicate(row)}>
          <Copy size={15} />
        </button>
        <button type="button" className={`admB-iconbtn${row.featured ? ' is-on' : ''}`} disabled={rowBusy}
          aria-label={row.featured ? `Remove ${row.name} from featured` : `Feature ${row.name}`}
          aria-pressed={!!row.featured}
          title={row.featured ? 'Remove from featured' : 'Feature product'}
          onClick={() => quick(row, { featured: !row.featured },
            row.featured ? `“${row.name}” unfeatured` : `“${row.name}” featured`)}>
          <Star size={15} fill={row.featured ? 'currentColor' : 'none'} />
        </button>
        <button type="button" className="admB-iconbtn" disabled={rowBusy}
          aria-label={row.status === 'published' ? `Unpublish ${row.name}` : `Publish ${row.name}`}
          title={row.status === 'published' ? 'Unpublish to draft' : 'Publish product'}
          onClick={() => quick(row, { status: row.status === 'published' ? 'draft' : 'published' },
            row.status === 'published' ? `“${row.name}” unpublished (draft)` : `“${row.name}” published`)}>
          {row.status === 'published' ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
        <span className="hc-action-sep" aria-hidden="true" />
        <OverflowMenu items={menuItems(row)} label={`Archive or delete ${row.name}`} disabled={rowBusy} />
      </div>
    );
  }

  const openDrawer = (row) => setDrawerSnap(row);
  const rowClick = (row) => (e) => {
    if (e.target.closest('a,button,input,select,textarea,label,[data-no-drawer]')) return;
    openDrawer(row);
  };

  const statCards = stats ? [
    { label: 'Total products', value: stats.total, hint: 'whole catalogue', dark: true,
      active: !filters.status && !filters.stock && !filters.featured,
      onClick: () => patchFilters({ status: '', stock: '', featured: '' }) },
    { label: 'Published', value: stats.published, hint: 'live in store',
      active: filters.status === 'published',
      onClick: () => patchFilters({ status: filters.status === 'published' ? '' : 'published' }) },
    { label: 'Featured', value: stats.featured, hint: 'homepage eligible',
      active: filters.featured === 'true',
      onClick: () => patchFilters({ featured: filters.featured === 'true' ? '' : 'true' }) },
    { label: 'Low stock', value: stats.lowStock, hint: 'at / below threshold',
      active: filters.stock === 'low',
      onClick: () => patchFilters({ stock: filters.stock === 'low' ? '' : 'low' }) },
    { label: 'Out of stock', value: stats.outOfStock, hint: 'zero units',
      active: filters.stock === 'out',
      onClick: () => patchFilters({ stock: filters.stock === 'out' ? '' : 'out' }) },
    { label: 'Draft', value: stats.draft, hint: 'not visible',
      active: filters.status === 'draft',
      onClick: () => patchFilters({ status: filters.status === 'draft' ? '' : 'draft' }) },
  ] : [];

  const thumb = (p, size) => (p.images?.[0]?.url
    ? <img className="admB-thumb" src={p.images[0].url} alt="" loading="lazy"
      style={size ? { width: size, height: size } : undefined} />
    : <span className="admB-thumb-none" style={size ? { width: size, height: size } : undefined}>No image</span>);

  const priceCell = (p) => (
    <>
      <span className="admB-price-cell">
        {fmtPKR(p.salePrice && p.salePrice < p.price ? p.salePrice : p.price)}
      </span>
      {p.salePrice && p.salePrice < p.price
        ? <span className="admB-cell-sub"><span className="hc-sale-badge">SALE</span>{' '}
            <span style={{ textDecoration: 'line-through' }} title={fmtPKR(p.price)}>{fmtPKR(p.price).replace(/^PKR\s*/, '')}</span></span>
        : <span className="admB-cell-sub">regular price</span>}
    </>
  );

  return (
    <div className="admB">
      <div className="admB-head">
        <div>
          <p className="admB-eyebrow">AUREVÉ · Catalogue Control</p>
          <h1 className="admB-title">Products</h1>
          <p className="admB-sub">
            {total} timepiece(s) match{stats ? ` · ${stats.total} in the house catalogue` : ' · loading catalogue…'}
          </p>
        </div>
        <div className="admB-head-actions">
          <button type="button" className="admB-btn" onClick={exportCsv} disabled={busy}>
            <Download size={15} /> {busy ? 'Working…' : 'Export CSV'}
          </button>
          <button type="button" className="admB-btn" onClick={() => fileRef.current?.click()} disabled={busy}>
            <Upload size={15} /> Import CSV
          </button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={importFile} />
          <Link href="/admin/products/new" className="admB-btn is-gold">+ New Product</Link>
        </div>
      </div>

      <div className="admB-stats">
        {loading && !stats
          ? Array.from({ length: 6 }, (_, i) => <div key={i} className="admB-skel" style={{ minHeight: 96 }} />)
          : statCards.map((s) => (
            <button key={s.label} type="button" onClick={s.onClick} aria-pressed={!!s.active}
              className={`admB-stat${s.dark ? ' is-dark' : ''}${s.active ? ' is-active' : ''}`}>
              <p className="admB-stat-label">{s.label}</p>
              <p className="admB-stat-value">{s.value}</p>
              <p className="admB-stat-hint">{s.hint}</p>
            </button>
          ))}
      </div>

      <section className="admB-panel">
        <div className="admB-toolbar">
          <div className="admB-toolbar-row">
            <div className="admB-search">
              <Search size={16} />
              <input className="admB-input" placeholder="Search name, SKU or slug…" value={filters.q}
                aria-label="Search products by name, SKU or slug"
                onChange={(e) => setFilter('q', e.target.value)} />
            </div>
            <button type="button" className="admB-btn admB-filterbtn" onClick={() => setSheetOpen(true)}>
              <SlidersHorizontal size={15} /> Filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
            </button>
            <div className="admB-viewtoggle" role="group" aria-label="Catalogue view">
              <button type="button" className={view === 'table' ? 'active' : ''} aria-pressed={view === 'table'} onClick={() => pickView('table')}>
                <List size={15} /> Table
              </button>
              <button type="button" className={view === 'grid' ? 'active' : ''} aria-pressed={view === 'grid'} onClick={() => pickView('grid')}>
                <LayoutGrid size={15} /> Grid
              </button>
            </div>
          </div>

          {sheetOpen && <div className="admB-sheet-backdrop" onClick={() => setSheetOpen(false)} aria-hidden="true" />}
          <div className={`admB-filters${sheetOpen ? ' is-open' : ''}`} role={sheetOpen ? 'dialog' : undefined}
            aria-label={sheetOpen ? 'Product filters' : undefined}>
            <div className="admB-sheet-head">
              <strong>Filters</strong>
              <button type="button" className="admB-iconbtn" aria-label="Close filters" onClick={() => setSheetOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <select className="admB-select" value={filters.category} aria-label="Category filter"
              onChange={(e) => setFilter('category', e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
            <select className="admB-select" value={filters.collection} aria-label="Collection filter"
              onChange={(e) => setFilter('collection', e.target.value)}>
              <option value="">All collections</option>
              {collections.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
            <select className="admB-select" value={filters.stock} aria-label="Stock status filter"
              onChange={(e) => setFilter('stock', e.target.value)}>
              <option value="">Any stock</option>
              <option value="in">In stock</option>
              <option value="low">Low stock</option>
              <option value="out">Out of stock</option>
            </select>
            <select className="admB-select" value={filters.status} aria-label="Publication filter"
              onChange={(e) => setFilter('status', e.target.value)}>
              <option value="">Published + draft + archived</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
            <select className="admB-select" value={filters.featured} aria-label="Featured filter"
              onChange={(e) => setFilter('featured', e.target.value)}>
              <option value="">Featured: any</option>
              <option value="true">Featured only</option>
              <option value="false">Not featured</option>
            </select>
            <button type="button" className={`admB-btn${advancedOpen ? ' is-emerald' : ''}`}
              aria-expanded={advancedOpen} onClick={() => setAdvancedOpen((v) => !v)}>
              <SlidersHorizontal size={15} /> Advanced
            </button>
            {advancedOpen && (
              <div className="admB-advanced" style={{ flexBasis: '100%' }}>
                <span className="admB-adv-label">Price</span>
                <div className="admB-price">
                  <input className="admB-input" type="number" min="0" placeholder="Min PKR" value={filters.minPrice}
                    aria-label="Minimum price" onChange={(e) => setFilter('minPrice', e.target.value)} />
                  <span aria-hidden="true">–</span>
                  <input className="admB-input" type="number" min="0" placeholder="Max PKR" value={filters.maxPrice}
                    aria-label="Maximum price" onChange={(e) => setFilter('maxPrice', e.target.value)} />
                </div>
                <span className="admB-adv-label">Sort</span>
                <select className="admB-select" value={filters.sort} aria-label="Sort products"
                  onChange={(e) => setFilter('sort', e.target.value)}>
                  {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <select className="admB-select" value={limit} aria-label="Products per page"
                  onChange={(e) => { const lim = Number(e.target.value); setLimit(lim); load(1, filters, lim); }}>
                  {[12, 24, 48, 96].map((n) => <option key={n} value={n}>{n} / page</option>)}
                </select>
              </div>
            )}
            <div className="admB-sheet-head">
              <button type="button" className="admB-chip-clear" onClick={clearFilters}>Clear all</button>
              <button type="button" className="admB-btn is-emerald" onClick={() => setSheetOpen(false)}>
                Show {total} product(s)
              </button>
            </div>
          </div>

          {activeFilterCount > 0 && (
            <div className="admB-chips" aria-label="Active filters">
              {chips.map(([key, label]) => (
                <span key={key} className="admB-chip">
                  {label}
                  <button type="button" aria-label={`Remove filter ${label}`}
                    onClick={() => setFilter(key, '', true)}>
                    <X size={12} />
                  </button>
                </span>
              ))}
              <button type="button" className="admB-chip-clear" onClick={clearFilters}>Clear all</button>
            </div>
          )}
          <p className="admB-countline">
            {loading ? 'Loading products…' : <><strong>{total}</strong> product(s) match · page {page} of {pages}</>}
            {!canDelete && role && <> · Signed in as {role.replace(/_/g, ' ')} — deletion is restricted to Super Admin/Admin, so delete actions are hidden.</>}
          </p>
        </div>

        {selected.size > 0 && (
          <div className="admB-bulkbar" role="group" aria-label="Bulk actions">
            <strong>{selected.size} selected</strong>
            {[['publish', 'Publish'], ['unpublish', 'Unpublish'], ['archive', 'Archive'],
              ['unarchive', 'Unarchive'], ['feature', 'Feature'], ['unfeature', 'Unfeature']].map(([a, l]) => (
              <button key={a} type="button" className="admB-btn is-sm" disabled={busy} onClick={() => bulk(a)}>
                {busy ? 'Working…' : l}
              </button>
            ))}
            {canDelete && (
              <button type="button" className="admB-btn is-sm is-danger" disabled={busy} onClick={() => bulk('delete')}>
                {busy ? 'Working…' : 'Delete selected'}
              </button>
            )}
            <button type="button" className="admB-btn is-sm" onClick={() => setSelected(new Set())}>
              Clear selection
            </button>
          </div>
        )}

        {loadError && !loading && (
          <div className="admB-error" role="alert" style={{ marginBottom: 14 }}>
            <div>
              <strong>Catalogue could not be loaded</strong>
              <p>{loadError}</p>
            </div>
            <button type="button" className="admB-btn" onClick={() => load(page)}>Retry</button>
          </div>
        )}

        {loading && !rows.length ? (
          <div className="admB-skel-rows" aria-busy="true" aria-label="Loading products">
            {Array.from({ length: 6 }, (_, i) => <div key={i} className="admB-skel" />)}
          </div>
        ) : !rows.length && !loadError ? (
          <div className="admB-empty">
            <PackageSearch size={34} />
            <h3>No timepieces match</h3>
            <p>{activeFilterCount
              ? 'Nothing in the catalogue matches these filters. Loosen one or clear them all.'
              : 'The catalogue is empty — create the first timepiece.'}</p>
            {activeFilterCount > 0
              ? <button type="button" className="admB-btn" onClick={clearFilters}>Clear all filters</button>
              : <Link href="/admin/products/new" className="admB-btn is-gold">Create the first timepiece</Link>}
          </div>
        ) : view === 'table' ? (
          <>
            <div className="admB-tablewrap is-desktop">
              <table className="admB-table">
                <colgroup>
                  <col style={{ width: '3%' }} /><col style={{ width: '6%' }} />
                  <col style={{ width: '18%' }} /><col style={{ width: '11%' }} />
                  <col style={{ width: '11.5%' }} /><col style={{ width: '8%' }} />
                  <col style={{ width: '5.5%' }} /><col style={{ width: '9.5%' }} />
                  <col style={{ width: '10.5%' }} /><col style={{ width: '17%' }} />
                </colgroup>
                <thead><tr>
                  <th>
                    <input type="checkbox" className="admB-check" checked={allChecked}
                      onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r._id)) : new Set())}
                      aria-label="Select all products on this page" />
                  </th>
                  <th aria-label="Image" />
                  <th>Product</th><th>Category</th><th>Price / Sale</th>
                  <th>Stock</th><th>Sold</th><th>Status</th><th>Updated</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr></thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p._id} className={`is-clickable${selected.has(p._id) ? ' is-selected' : ''}`}
                      onClick={rowClick(p)}>
                      <td data-no-drawer>
                        <input type="checkbox" className="admB-check" checked={selected.has(p._id)}
                          onChange={() => toggleSelect(p._id)} aria-label={`Select ${p.name}`} />
                      </td>
                      <td style={{ paddingInline: '.35rem' }}>{thumb(p, 52)}</td>
                      <td>
                        <button type="button" className="admB-namebtn" onClick={() => openDrawer(p)}
                          aria-label={`Quick view ${p.name}`}>{p.name}</button>
                        <span className="admB-cell-sub" title={`${p.sku} · ${collectionName(p.collectionSlug)}`}>
                          {p.sku} · {collectionName(p.collectionSlug)}{p.featured ? ' · ★ featured' : ''}
                        </span>
                      </td>
                      <td><span className="admB-ellipsis" title={categoryNames(p.categorySlugs)}>
                        {categoryNames(p.categorySlugs)}</span></td>
                      <td>{priceCell(p)}</td>
                      <td><StockCell row={p} onSaved={patchRow} compact /></td>
                      <td><span className="hc-sold">{p.soldQty ?? 0}</span></td>
                      <td><StatusPill status={p.status} /></td>
                      <td><span className="admB-ellipsis">{fmtDay(p.updatedAt)}</span></td>
                      <td>{rowActions(p)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="admB-mcards">
              {rows.map((p) => (
                <article key={p._id} className={`admB-mcard${selected.has(p._id) ? ' is-selected' : ''}`}
                  onClick={rowClick(p)}>
                  {thumb(p, 62)}
                  <div className="admB-mcard-main">
                    <button type="button" className="admB-namebtn" onClick={() => openDrawer(p)}>{p.name}</button>
                    <span className="admB-card-meta">{p.sku} · {categoryNames(p.categorySlugs)}</span>
                    <span>{priceCell(p)}</span>
                    <span className="admB-card-meta">{p.soldQty ?? 0} sold · updated {fmtDay(p.updatedAt)}</span>
                    <span className="admB-card-meta">
                      Stock {p.stock ?? 0}
                      {p.stock <= 0 ? ' · out of stock' : p.stock <= (p.lowStockThreshold ?? 3) ? ' · low' : ''}
                    </span>
                  </div>
                  <div className="admB-mcard-side">
                    <StatusPill status={p.status} />
                    <div className="admB-actions" data-no-drawer>
                      <input type="checkbox" className="admB-check" checked={selected.has(p._id)}
                        onChange={() => toggleSelect(p._id)} aria-label={`Select ${p.name}`} />
                      <Link href={`/admin/products/${p._id}`} className="admB-iconbtn" aria-label={`Edit ${p.name}`}>
                        <Pencil size={15} />
                      </Link>
                      <OverflowMenu items={menuItems(p)} label={`More actions for ${p.name}`}
                        disabled={busy || busyId === p._id} />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        ) : (
          <div className="admB-cards">
            {rows.map((p) => (
              <article key={p._id} className={`admB-card${selected.has(p._id) ? ' is-selected' : ''}`}>
                <div className="admB-card-media" onClick={rowClick(p)} role="presentation">
                  {p.images?.[0]?.url
                    ? <img src={p.images[0].url} alt={p.images[0].alt || p.name} loading="lazy" />
                    : <span className="admB-thumb-none">No image yet</span>}
                  <label className="admB-card-check" data-no-drawer>
                    <input type="checkbox" className="admB-check" checked={selected.has(p._id)}
                      onChange={() => toggleSelect(p._id)} aria-label={`Select ${p.name}`} />
                  </label>
                  <div className="admB-card-badges">
                    <StatusPill status={p.status} />
                    {p.featured && <span className="admB-badge is-gold">★ Featured</span>}
                    {p.stock <= 0 && <span className="admB-badge is-red">Out of stock</span>}
                  </div>
                </div>
                <div className="admB-card-body">
                  <h4>
                    <button type="button" className="admB-namebtn" style={{ whiteSpace: 'normal' }}
                      onClick={() => openDrawer(p)}>{p.name}</button>
                  </h4>
                  <span className="admB-card-meta">{p.sku} · {collectionName(p.collectionSlug)}</span>
                  <span>{priceCell(p)}</span>
                  <span className="admB-card-meta">{p.soldQty ?? 0} sold · updated {fmtDay(p.updatedAt)}</span>
                  <StockCell row={p} onSaved={patchRow} />
                </div>
                <div className="admB-card-foot">
                  <Link href={`/admin/products/${p._id}`} className="admB-btn is-sm">
                    <Pencil size={14} /> Edit
                  </Link>
                  <button type="button" className="admB-btn is-sm" onClick={() => openDrawer(p)}>Quick view</button>
                  <span style={{ marginLeft: 'auto' }}>
                    <OverflowMenu items={menuItems(p)} label={`More actions for ${p.name}`}
                      disabled={busy || busyId === p._id} />
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}

        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
        <p className="admB-note">
          CSV columns: name, sku, slug, description, price, salePrice, stock, status, collectionSlug,
          categories (| separated), gender, movement, caseMaterial, caseSize, dialColor, strapMaterial,
          waterResistance, featured, images (| separated URLs). Import checks every row first and shows a
          report — existing SKUs update in place, nothing is duplicated.
        </p>
      </section>

      {/* ── Quick-view drawer ── */}
      <Drawer
        open={!!drawerProduct}
        onClose={() => setDrawerSnap(null)}
        eyebrow="Catalogue · Quick view"
        title={drawerProduct?.name}
        label={drawerProduct ? `Quick view ${drawerProduct.name}` : 'Product quick view'}
        subtitle={drawerProduct && (
          <>
            <StatusPill status={drawerProduct.status} />
            {drawerProduct.featured && <span className="admB-badge is-gold">★ Featured</span>}
            <span>{drawerProduct.sku}</span>
          </>
        )}
        footer={drawerProduct && (
          <>
            <Link href={`/admin/products/${drawerProduct._id}`} className="admB-btn is-gold">
              <Pencil size={15} /> Edit product
            </Link>
            <button type="button" className="admB-btn" disabled={busyId === drawerProduct._id}
              onClick={() => duplicate(drawerProduct)}>
              <Copy size={15} /> {busyId === drawerProduct._id ? 'Working…' : 'Duplicate'}
            </button>
          </>
        )}
      >
        {drawerProduct && (
          <>
            <DrawerSection>
              <div className="drw-hero">
                {drawerProduct.images?.[0]?.url
                  ? <img src={drawerProduct.images[0].url} alt={drawerProduct.images[0].alt || drawerProduct.name} />
                  : <span className="admB-thumb-none">No image yet</span>}
                <div className="drw-hero-badges">
                  <StatusPill status={drawerProduct.status} />
                  {drawerProduct.stock <= 0 && <span className="admB-badge is-red">Out of stock</span>}
                </div>
              </div>
            </DrawerSection>

            <DrawerSection title="Price & stock">
              <div className="drw-value-grid" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
                <div className="drw-value">
                  <p>Price</p><strong>{fmtPKR(drawerProduct.price)}</strong>
                </div>
                <div className="drw-value">
                  <p>Sale price</p>
                  <strong>{drawerProduct.salePrice ? fmtPKR(drawerProduct.salePrice) : '—'}</strong>
                </div>
                <div className="drw-value">
                  <p>Sold</p><strong>{drawerProduct.soldQty ?? 0}</strong>
                </div>
              </div>
              <div style={{ marginTop: 14 }}>
                <span className="admB-label">Stock on hand (inline edit)</span>
                <StockCell row={drawerProduct} onSaved={patchRow} />
              </div>
            </DrawerSection>

            <DrawerSection title="Catalogue detail">
              <dl className="drw-kv">
                <div><dt>SKU</dt><dd>{drawerProduct.sku || '—'}</dd></div>
                <div><dt>Slug</dt><dd>{drawerProduct.slug || '—'}</dd></div>
                <div><dt>Collection</dt><dd>{collectionName(drawerProduct.collectionSlug)}</dd></div>
                <div><dt>Category</dt><dd>{categoryNames(drawerProduct.categorySlugs)}</dd></div>
                <div><dt>Featured</dt><dd>{drawerProduct.featured ? 'Yes' : 'No'}</dd></div>
                <div><dt>Publication</dt><dd>{String(drawerProduct.status || 'draft').replace(/_/g, ' ')}</dd></div>
                <div><dt>Created</dt><dd>{fmtDay(drawerProduct.createdAt)}</dd></div>
                <div><dt>Last updated</dt><dd>{fmtDay(drawerProduct.updatedAt)}</dd></div>
                {drawerProduct.gender && <div><dt>Gender</dt><dd>{drawerProduct.gender}</dd></div>}
                {drawerProduct.movement && <div><dt>Movement</dt><dd>{drawerProduct.movement}</dd></div>}
                {drawerProduct.caseMaterial && <div><dt>Case</dt><dd>{drawerProduct.caseMaterial}{drawerProduct.caseSize ? ` · ${drawerProduct.caseSize}` : ''}</dd></div>}
                {drawerProduct.dialColor && <div><dt>Dial</dt><dd>{drawerProduct.dialColor}</dd></div>}
                {drawerProduct.strapMaterial && <div><dt>Strap</dt><dd>{drawerProduct.strapMaterial}</dd></div>}
                {drawerProduct.waterResistance && <div><dt>Water resistance</dt><dd>{drawerProduct.waterResistance}</dd></div>}
              </dl>
            </DrawerSection>

            <DrawerSection title={`Variants (${drawerProduct.variants?.length || 0})`}>
              {drawerProduct.variants?.length ? (
                <div className="drw-lines">
                  {drawerProduct.variants.map((v, i) => (
                    <div key={v._id || v.sku || i} className="drw-line">
                      <div className="drw-line-main">
                        <strong>{v.name || v.label || v.sku || `Variant ${i + 1}`}</strong>
                        <span>
                          {[v.sku, v.stock != null ? `stock ${v.stock}` : null].filter(Boolean).join(' · ') || '—'}
                        </span>
                      </div>
                      {v.price != null && <div className="drw-line-side">{fmtPKR(v.price)}</div>}
                    </div>
                  ))}
                </div>
              ) : <p className="drw-text">No variants — this timepiece sells as a single configuration.</p>}
            </DrawerSection>

            <DrawerSection title="Description">
              <p className="drw-text">
                {drawerProduct.description || 'No description written yet — add one in the editor.'}
              </p>
            </DrawerSection>

            <DrawerSection title="Actions">
              <div className="drw-actions">
                <button type="button" className="admB-btn" disabled={busyId === drawerProduct._id}
                  onClick={() => quick(drawerProduct, { featured: !drawerProduct.featured },
                    drawerProduct.featured ? `“${drawerProduct.name}” unfeatured` : `“${drawerProduct.name}” featured`)}>
                  <Star size={15} fill={drawerProduct.featured ? 'currentColor' : 'none'} />
                  {drawerProduct.featured ? 'Remove from featured' : 'Feature product'}
                </button>
                {drawerProduct.status === 'published' ? (
                  <button type="button" className="admB-btn" disabled={busyId === drawerProduct._id}
                    onClick={() => quick(drawerProduct, { status: 'draft' }, `“${drawerProduct.name}” unpublished (draft)`)}>
                    <EyeOff size={15} /> Unpublish to draft
                  </button>
                ) : (
                  <button type="button" className="admB-btn" disabled={busyId === drawerProduct._id}
                    onClick={() => quick(drawerProduct, { status: 'published' }, `“${drawerProduct.name}” published`)}>
                    <Eye size={15} /> Publish product
                  </button>
                )}
                {drawerProduct.status === 'archived' ? (
                  <button type="button" className="admB-btn" disabled={busyId === drawerProduct._id}
                    onClick={() => quick(drawerProduct, { status: 'draft' }, `“${drawerProduct.name}” unarchived (draft)`)}>
                    <ArchiveRestore size={15} /> Unarchive to draft
                  </button>
                ) : (
                  <button type="button" className="admB-btn" disabled={busyId === drawerProduct._id}
                    onClick={() => quick(drawerProduct, { status: 'archived' }, `“${drawerProduct.name}” archived`)}>
                    <Archive size={15} /> Archive product
                  </button>
                )}
              </div>
              {canDelete && (
                <div className="drw-danger-zone" style={{ marginTop: 14 }}>
                  <p>
                    <TriangleAlert size={14} style={{ verticalAlign: -2 }} /> Deleting removes the product
                    page permanently. Past orders keep their own snapshot.
                  </p>
                  <button type="button" className="admB-btn is-danger" disabled={busyId === drawerProduct._id}
                    onClick={() => remove(drawerProduct)}>
                    <Trash2 size={15} /> Delete permanently
                  </button>
                </div>
              )}
            </DrawerSection>
          </>
        )}
      </Drawer>

      {importState && (
        <Modal title={`Import — ${importState.fileName}`} wide onClose={() => !importState.committing && setImportState(null)}>
          {importState.checking || !importState.report ? (
            <div aria-busy="true"><div className="admB-skel" style={{ minHeight: 180 }} />
              <p className="muted">Validating every row against the catalogue… nothing is saved yet.</p></div>
          ) : (
            <>
              <p style={{ marginTop: 0 }}>
                <strong>{importState.report.total} row(s)</strong> — {importState.report.created}{' '}
                {importState.done ? 'created' : 'new'}, {importState.report.updated}{' '}
                {importState.done ? 'updated' : 'update(s) to existing SKUs'}
                {importState.report.failed ? <>, <strong style={{ color: '#FFB4AE' }}>{importState.report.failed} with errors</strong></> : ', no errors'}.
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
