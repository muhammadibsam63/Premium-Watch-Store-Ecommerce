'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Percent, X } from 'lucide-react';
import { api, act, toast, Badge, Empty, PageHead } from './ui';
import { fmtPKR } from '@/lib/utils';

/* Sale discounts on real product fields: price = compare-at, salePrice =
   what the customer pays (productPrice/checkout). Coupon codes live in
   Coupons; this page is the distinct product-sale manager. */
export default function DiscountsClient({ collections }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ total: 0, onSaleCount: 0, avgDiscountPct: 0 });
  const [q, setQ] = useState('');
  const [collection, setCollection] = useState('');
  const [saleOnly, setSaleOnly] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [percent, setPercent] = useState(10);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState({}); // id -> salePrice input

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (collection) qs.set('collection', collection);
      if (saleOnly) qs.set('sale', '1');
      const d = await api(`/api/admin/discounts?${qs}`);
      setRows(d.rows); setMeta(d);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [q, collection, saleOnly]);
  useEffect(() => { load(); }, [load]);

  const toggle = (id) => setSelected((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  async function bulk(clear) {
    if (!selected.size) return toast('Select at least one product', 'error');
    if (!clear && (!percent || percent < 1 || percent > 99)) return toast('Enter a discount between 1% and 99%', 'error');
    if (!window.confirm(clear
      ? `Remove the sale price from ${selected.size} product(s)?`
      : `Apply ${percent}% off to ${selected.size} product(s)? Existing sale prices will be replaced.`)) return;
    const r = await act(setBusy,
      () => api('/api/admin/discounts', { method: 'POST', body: { ids: [...selected], percent: clear ? undefined : Number(percent), clear } }),
      (res) => res.message);
    if (r) { setSelected(new Set()); load(); }
  }

  async function saveOne(p) {
    const raw = editing[p._id];
    if (raw === undefined) return;
    const body = raw === '' ? { id: p._id, salePrice: null } : { id: p._id, salePrice: Number(raw) };
    const r = await act(setBusy, () => api('/api/admin/discounts', { method: 'PATCH', body }), (res) => res.message);
    if (r) { setEditing((s) => { const n = { ...s }; delete n[p._id]; return n; }); load(); }
  }

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r._id));
  return (
    <div>
      <PageHead eyebrow="Sales" title="Discounts"
        sub="Product sale prices (compare-at price → sale price), charged exactly as shown. Discount codes are managed under Coupons.">
      </PageHead>
      <div className="tabs" role="navigation" aria-label="Discounts and coupons">
        <span className="tab active" aria-current="page">Product discounts</span>
        <Link href="/admin/coupons" className="tab">Coupon codes</Link>
      </div>

      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat-card"><p className="muted">Products on sale</p><h2>{meta.onSaleCount}</h2><p className="muted" style={{ fontSize: 12 }}>of {meta.total} in this view</p></div>
        <div className="stat-card"><p className="muted">Average discount</p><h2>{meta.avgDiscountPct ? `${meta.avgDiscountPct}%` : '—'}</h2><p className="muted" style={{ fontSize: 12 }}>across products on sale</p></div>
        <div className="stat-card"><p className="muted">Selected</p><h2>{selected.size}</h2><p className="muted" style={{ fontSize: 12 }}>for bulk sale actions</p></div>
      </div>

      <div className="card">
        <form className="adm-toolbar" onSubmit={(e) => { e.preventDefault(); load(); }}>
          <input className="input" placeholder="Search name, SKU, slug…" value={q}
            onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} aria-label="Search products" />
          <select className="select" value={collection} onChange={(e) => setCollection(e.target.value)} aria-label="Collection">
            <option value="">All collections</option>
            {collections.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
          <label className="check" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={saleOnly} onChange={(e) => setSaleOnly(e.target.checked)} /> On sale only
          </label>
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
        </form>

        {selected.size > 0 && (
          <div className="adm-bulkbar">
            <strong>{selected.size} selected</strong>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input className="input" type="number" min="1" max="99" value={percent}
                onChange={(e) => setPercent(e.target.value)} style={{ width: 90, minHeight: 40 }} aria-label="Discount percent" /> % off
            </label>
            <button type="button" className="btn btn-gold btn-sm" disabled={busy} onClick={() => bulk(false)}>
              {busy ? <span className="adm-spin" /> : <Percent size={14} />} Apply sale
            </button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => bulk(true)}>
              <X size={14} /> Remove sale
            </button>
          </div>
        )}

        {loading ? <div className="skeleton" style={{ height: 220 }} />
          : !rows.length ? <Empty text={saleOnly ? 'No products are on sale in this view.' : 'No products match.'} />
          : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr>
                <th><input type="checkbox" checked={allChecked} aria-label="Select all"
                  onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r._id)) : new Set())} /></th>
                <th>Product</th><th>Compare-at</th><th>Sale price (PKR)</th><th>Discount</th><th>Stock</th><th>Status</th><th />
              </tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p._id} className={selected.has(p._id) ? 'is-selected' : ''}>
                    <td><input type="checkbox" checked={selected.has(p._id)} onChange={() => toggle(p._id)}
                      aria-label={`Select ${p.name}`} /></td>
                    <td>
                      <div className="flex gap" style={{ alignItems: 'center' }}>
                        {p.images?.[0]?.url && <img src={p.images[0].url} alt="" style={{ width: 38, height: 38, objectFit: 'cover', borderRadius: 7 }} />}
                        <span>{p.name}<div className="muted" style={{ fontSize: 12 }}>{p.sku} · {p.collectionSlug || 'no collection'}</div></span>
                      </div>
                    </td>
                    <td>{fmtPKR(p.price)}</td>
                    <td>
                      <input className="input" type="number" min="0" placeholder="No sale"
                        value={editing[p._id] ?? (p.salePrice ?? '')}
                        onChange={(e) => setEditing((s) => ({ ...s, [p._id]: e.target.value }))}
                        style={{ width: 150, minHeight: 40 }} aria-label={`Sale price for ${p.name}`} />
                    </td>
                    <td>{p.onSale
                      ? <span className="badge badge-gold">−{p.discountPct}% · save {fmtPKR(p.saving)}</span>
                      : <span className="muted">—</span>}</td>
                    <td>{p.stock}</td>
                    <td><Badge value={p.status} /></td>
                    <td>{editing[p._id] !== undefined && (
                      <button type="button" className="btn btn-gold btn-sm" disabled={busy} onClick={() => saveOne(p)}>
                        {busy ? 'Saving…' : 'Save'}
                      </button>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
          Clearing a sale price (empty field, then Save) restores the compare-at price everywhere,
          including cart and checkout pricing.
        </p>
      </div>
    </div>
  );
}
