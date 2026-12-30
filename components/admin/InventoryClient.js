'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, act, toast, Badge, Empty, Field, Modal, PageHead, Pagination, fmtDate } from './ui';

export default function InventoryClient() {
  const [rows, setRows] = useState([]);
  const [history, setHistory] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [level, setLevel] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [adjust, setAdjust] = useState(null); // {product, variantSku, change, reason}
  const [bulkEdits, setBulkEdits] = useState({});

  const load = useCallback(async (p = 1, query = q, lv = level) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20 });
      if (query) qs.set('q', query);
      if (lv) qs.set('level', lv);
      const d = await api(`/api/admin/inventory?${qs}`);
      setRows(d.rows); setHistory(d.history); setTotal(d.total); setPages(d.pages); setPage(d.page); setBulkEdits({});
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [q, level]);
  useEffect(() => { load(1, '', ''); }, []); // eslint-disable-line

  async function submitAdjust(e) {
    e.preventDefault();
    const r = await act(setBusy, () => api('/api/admin/inventory', {
      method: 'POST',
      body: { productId: adjust.product._id, variantSku: adjust.variantSku || undefined, change: Number(adjust.change), reason: adjust.reason },
    }), (res) => res.message);
    if (r) { setAdjust(null); load(page); }
  }
  async function submitBulk() {
    const updates = Object.entries(bulkEdits).map(([productId, stock]) => ({ productId, stock: Number(stock) }));
    if (!updates.length) return toast('Edit at least one stock value first', 'error');
    const r = await act(setBusy, () => api('/api/admin/inventory/bulk', { method: 'POST', body: { updates, reason: 'Bulk stock update from inventory page' } }), (res) => res.message);
    if (r?.errors?.length) toast(r.errors.join(' · '), 'error');
    if (r) load(page);
  }
  const levelBadge = (p) => p.stock === 0 ? <span className="badge badge-red">out of stock</span>
    : p.stock <= (p.lowStockThreshold ?? 3) ? <span className="badge badge-gold">low stock</span>
    : <span className="badge badge-green">in stock</span>;

  return (
    <div>
      <PageHead eyebrow="Catalogue" title="Inventory" sub={`${total} product(s) tracked. Every adjustment is logged with a reason.`}>
        <button type="button" className="btn btn-gold" disabled={busy || !Object.keys(bulkEdits).length} onClick={submitBulk}>
          {busy ? 'Saving…' : `Save bulk stock (${Object.keys(bulkEdits).length})`}
        </button>
      </PageHead>
      <div className="card" style={{ marginBottom: 18 }}>
        <form className="flex gap" style={{ flexWrap: 'wrap', marginBottom: 14 }} onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input" placeholder="Search name or SKU…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} />
          <select className="select" value={level} onChange={(e) => { setLevel(e.target.value); load(1, q, e.target.value); }} aria-label="Stock level">
            <option value="">All levels</option><option value="low">Low stock</option><option value="out">Out of stock</option>
          </select>
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
          <span className="muted" style={{ alignSelf: 'center', fontSize: 13 }}>Type a new value in “Set stock” then Save bulk stock, or use Adjust for ± with a reason.</span>
        </form>
        {loading ? <div className="skeleton" style={{ height: 200 }} />
          : !rows.length ? <Empty text="No products match this stock filter." />
          : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Product</th><th>SKU</th><th>Stock</th><th>Level</th><th>Variants</th><th>Set stock</th><th>Actions</th></tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p._id}>
                    <td><Link href={`/admin/products/${p._id}`} className="gold">{p.name}</Link> <Badge value={p.status} /></td>
                    <td>{p.sku}</td><td><strong>{p.stock}</strong> <span className="muted">(alert ≤ {p.lowStockThreshold ?? 3})</span></td>
                    <td>{levelBadge(p)}</td>
                    <td>{(p.variants || []).length
                      ? p.variants.map((v) => <div key={v.sku} style={{ fontSize: 13 }}>{v.sku}: {v.stock}</div>)
                      : <span className="muted">—</span>}</td>
                    <td><input className="input" type="number" min="0" style={{ width: 90 }}
                      value={bulkEdits[p._id] ?? p.stock}
                      onChange={(e) => setBulkEdits((s) => ({ ...s, [p._id]: e.target.value }))} aria-label={`Set stock for ${p.name}`} /></td>
                    <td><button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdjust({ product: p, variantSku: '', change: '', reason: '' })}>Adjust ±</button></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>

      <section className="card">
        <h3 style={{ marginTop: 0 }}>Recent stock movements</h3>
        {!history.length ? <Empty text="No stock movements recorded yet." /> : (
          <div className="table-wrap"><table className="tbl">
            <thead><tr><th>When</th><th>Product</th><th>SKU</th><th>Change</th><th>Stock after</th><th>Reason</th><th>By</th></tr></thead>
            <tbody>{history.map((h) => (
              <tr key={h._id}>
                <td>{fmtDate(h.createdAt)}</td><td>{h.productName}</td><td>{h.sku}</td>
                <td style={{ color: h.change > 0 ? '#7fd6a4' : '#e0655f' }}>{h.change > 0 ? '+' : ''}{h.change}</td>
                <td>{h.stockAfter}</td><td>{h.reason}</td><td>{h.by}</td>
              </tr>))}
            </tbody>
          </table></div>
        )}
      </section>

      {adjust && (
        <Modal title={`Adjust stock — ${adjust.product.name}`} onClose={() => setAdjust(null)}>
          <form onSubmit={submitAdjust}>
            {(adjust.product.variants || []).length > 0 && (
              <Field label="Apply to">
                <select className="select" value={adjust.variantSku} onChange={(e) => setAdjust((s) => ({ ...s, variantSku: e.target.value }))}>
                  <option value="">Whole product (stock {adjust.product.stock})</option>
                  {adjust.product.variants.map((v) => <option key={v.sku} value={v.sku}>{v.sku} {v.label} (stock {v.stock})</option>)}
                </select>
              </Field>
            )}
            <Field label="Change (+ add / − remove) *">
              <input className="input" type="number" required value={adjust.change} onChange={(e) => setAdjust((s) => ({ ...s, change: e.target.value }))} placeholder="e.g. 5 or -2" />
            </Field>
            <Field label="Reason *">
              <input className="input" required value={adjust.reason} onChange={(e) => setAdjust((s) => ({ ...s, reason: e.target.value }))} placeholder="e.g. Restock from atelier, damaged piece" />
            </Field>
            <div className="flex gap" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setAdjust(null)}>Cancel</button>
              <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? 'Applying…' : 'Apply adjustment'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
