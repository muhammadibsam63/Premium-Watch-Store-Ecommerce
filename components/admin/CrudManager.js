'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, act, toast, Badge, Empty, Field, Modal, PageHead, Pagination, fmtDay } from './ui';
import { fmtPKR } from '@/lib/utils';
import { ArrowUp, ArrowDown, ArrowUpDown, Trash2, X } from 'lucide-react';

function Cell({ row, col }) {
  const v = row[col.key];
  if (col.format === 'badge') return <Badge value={v} />;
  if (col.format === 'money') return <span>{fmtPKR(v)}</span>;
  if (col.format === 'date') return <span>{fmtDay(v)}</span>;
  if (col.format === 'bool') return v ? <span className="badge badge-green">yes</span> : <span className="badge">no</span>;
  if (col.format === 'image') return v ? <img src={v} alt="" style={{ width: 52, height: 40, objectFit: 'cover', borderRadius: 6 }} /> : <span className="muted">—</span>;
  if (Array.isArray(v)) return <span>{v.join(', ') || '—'}</span>;
  return <span>{v === '' || v == null ? '—' : String(v)}</span>;
}

function FormField({ f, value, onChange }) {
  if (f.type === 'checkbox') {
    return (
      <label className="check" style={{ display: 'flex', gap: 10, alignItems: 'center', paddingTop: 22 }}>
        <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /> {f.label}
      </label>
    );
  }
  const common = { value: value ?? '', onChange: (e) => onChange(e.target.value), required: f.required, placeholder: f.placeholder };
  return (
    <Field label={f.label + (f.required ? ' *' : '')} hint={f.hint}>
      {f.type === 'textarea' ? <textarea className="textarea" rows={f.rows || 4} {...common} />
        : f.type === 'select' ? (
          <select className="select" {...common}>
            {(f.options || []).map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}
          </select>
        ) : f.type === 'number' ? <input className="input" type="number" step="any" {...common} />
        : f.type === 'date' ? <input className="input" type="date" {...common} value={value ? String(value).slice(0, 10) : ''} />
        : f.type === 'tags' ? <input className="input" {...common} value={Array.isArray(value) ? value.join(', ') : (value ?? '')} placeholder="comma, separated" />
        : <input className="input" type={f.type === 'email' ? 'email' : f.type === 'password' ? 'password' : 'text'} {...common} />}
      {f.type === 'image' && value && <img src={value} alt="Preview" style={{ marginTop: 8, width: 160, height: 110, objectFit: 'cover', borderRadius: 8 }} />}
    </Field>
  );
}

/**
 * Config-driven CRUD table + modal form.
 * props: title, eyebrow, sub, endpoint, fields, columns, defaults,
 *        rowAction {label, suffix, method, confirm}, groupBy, search, filter {param,label,options}
 */
export default function CrudManager({ title, eyebrow, sub, endpoint, fields, columns, defaults = {}, rowAction, groupBy, filter, children }) {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [q, setQ] = useState('');
  const [filterVal, setFilterVal] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null); // null | {} new | row
  const [selected, setSelected] = useState(() => new Set());
  const [sort, setSort] = useState(null); // {key, dir} — sorts the loaded page

  const load = useCallback(async (p = page, query = q, fv = filterVal) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20 });
      if (query) qs.set('q', query);
      if (filter && fv) qs.set(filter.param, fv);
      const d = await api(`${endpoint}?${qs}`);
      setRows(d.rows); setTotal(d.total); setPages(d.pages); setPage(d.page); setSelected(new Set());
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [endpoint, page, q, filterVal, filter]);

  useEffect(() => { load(1, '', ''); /* initial */ }, []); // eslint-disable-line

  async function save(e) {
    e.preventDefault();
    const payload = { ...editing };
    for (const f of fields) if (f.type === 'number' && payload[f.key] !== '' && payload[f.key] != null) payload[f.key] = Number(payload[f.key]);
    const isNew = !editing._id;
    const r = await act(setBusy, () => api(isNew ? endpoint : `${endpoint}/${editing._id}`, { method: isNew ? 'POST' : 'PATCH', body: payload }),
      isNew ? `${title.replace(/s$/, '')} created` : 'Saved');
    if (r) { setEditing(null); load(page); }
  }
  async function remove(row) {
    if (!window.confirm(`Delete “${row.name || row.title || row.code || row.email || row._id}”? This cannot be undone.`)) return;
    const r = await act(setBusy, () => api(`${endpoint}/${row._id}`, { method: 'DELETE' }), 'Deleted');
    if (r) load(page);
  }
  async function runRowAction(row) {
    if (rowAction.confirm && !window.confirm(rowAction.confirm.replace('{name}', row.name || row.title || ''))) return;
    const r = await act(setBusy, () => api(`${endpoint}/${row._id}${rowAction.suffix}`, { method: rowAction.method || 'POST', body: {} }),
      (res) => res?.message || `${rowAction.label} done`);
    if (r) load(page);
  }

  async function bulkRemove() {
    const ids = [...selected];
    if (!ids.length) return;
    if (!window.confirm(`Delete ${ids.length} selected ${title.toLowerCase()}? This cannot be undone.`)) return;
    setBusy(true);
    let ok = 0; const failed = [];
    for (const id of ids) {
      try { await api(`${endpoint}/${id}`, { method: 'DELETE' }); ok++; }
      catch (e) { failed.push(e.message); }
    }
    setBusy(false);
    if (ok) toast(`Deleted ${ok} record${ok === 1 ? '' : 's'}`);
    if (failed.length) toast(`${failed.length} could not be deleted: ${failed[0]}`, 'error');
    load(page);
  }
  const toggleRow = (id) => setSelected((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const sortedRows = sort ? [...rows].sort((a, b) => {
    const av = a[sort.key]; const bv = b[sort.key];
    const cmp = typeof av === 'number' && typeof bv === 'number'
      ? av - bv : String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true });
    return sort.dir === 'asc' ? cmp : -cmp;
  }) : rows;
  const toggleSort = (key) => setSort((cur) => (
    cur?.key !== key ? { key, dir: 'asc' } : cur.dir === 'asc' ? { key, dir: 'desc' } : null));

  const groups = groupBy ? [...new Set(sortedRows.map((r) => r[groupBy] || 'Other'))] : [null];

  return (
    <div>
      <PageHead eyebrow={eyebrow} title={title} sub={sub}>
        <button type="button" className="btn btn-gold" onClick={() => setEditing({ ...defaults })}>+ New</button>
      </PageHead>
      {children}
      <div className="card">
        <form className="adm-toolbar" onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input" placeholder={`Search ${title.toLowerCase()}…`} value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 220 }} />
          {filter && (
            <select className="select" value={filterVal} onChange={(e) => { setFilterVal(e.target.value); load(1, q, e.target.value); }} aria-label={filter.label}>
              <option value="">{filter.label}: all</option>
              {filter.options.map((o) => <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>)}
            </select>
          )}
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
          {(q || filterVal) && (
            <button className="btn btn-ghost btn-sm" type="button"
              onClick={() => { setQ(''); setFilterVal(''); load(1, '', ''); }}>
              <X size={14} /> Clear
            </button>
          )}
          <span className="muted" style={{ alignSelf: 'center' }}>{total} record{total === 1 ? '' : 's'}</span>
        </form>
        {selected.size > 0 && (
          <div className="adm-bulkbar" role="status">
            <strong>{selected.size} selected</strong>
            <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={bulkRemove}>
              {busy ? <span className="adm-spin" /> : <Trash2 size={14} />} Delete selected
            </button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setSelected(new Set())}>
              Clear selection
            </button>
          </div>
        )}
        {loading ? <div className="skeleton" style={{ height: 180 }} aria-label="Loading records" />
          : !rows.length ? <Empty text={`No ${title.toLowerCase()} yet. Create the first one.`} />
          : groups.map((g) => (
            <div key={g || 'all'}>
              {g && <h3 className="gold" style={{ margin: '18px 0 8px', textTransform: 'capitalize' }}>{g}</h3>}
              <div className="table-wrap">
                <table className="tbl">
                  <thead><tr>
                    <th style={{ width: 44 }}>
                      <input type="checkbox" aria-label="Select all rows on this page"
                        checked={sortedRows.length > 0 && sortedRows.every((r) => selected.has(r._id))}
                        onChange={(e) => setSelected(e.target.checked ? new Set(sortedRows.map((r) => r._id)) : new Set())} />
                    </th>
                    {columns.map((c) => (
                      <th key={c.key} aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                        <button type="button" className="adm-sort" onClick={() => toggleSort(c.key)}
                          title={`Sort by ${c.label} (this page)`}>
                          {c.label}
                          {sort?.key === c.key
                            ? (sort.dir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />)
                            : <ArrowUpDown size={13} style={{ opacity: 0.45 }} />}
                        </button>
                      </th>
                    ))}
                    <th>Actions</th>
                  </tr></thead>
                  <tbody>
                    {sortedRows.filter((r) => !g || (r[groupBy] || 'Other') === g).map((row) => (
                      <tr key={row._id} className={selected.has(row._id) ? 'is-selected' : ''}>
                        <td>
                          <input type="checkbox" aria-label={`Select ${row.name || row.title || row.code || 'row'}`}
                            checked={selected.has(row._id)} onChange={() => toggleRow(row._id)} />
                        </td>
                        {columns.map((c) => <td key={c.key}><Cell row={row} col={c} /></td>)}
                        <td>
                          <div className="flex gap" style={{ flexWrap: 'wrap' }}>
                            {rowAction && <button type="button" className="btn btn-gold btn-sm" disabled={busy} onClick={() => runRowAction(row)}>{busy ? '…' : rowAction.label}</button>}
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing({ ...row })}>Edit</button>
                            <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => remove(row)}>Delete</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>

      {editing && (
        <Modal title={editing._id ? `Edit ${title.replace(/s$/, '')}` : `New ${title.replace(/s$/, '')}`} onClose={() => setEditing(null)} wide>
          <form onSubmit={save}>
            <div className="form-grid">
              {fields.map((f) => (
                <div key={f.key} style={f.full ? { gridColumn: '1 / -1' } : undefined}>
                  <FormField f={f} value={editing[f.key]} onChange={(v) => setEditing((s) => ({ ...s, [f.key]: v }))} />
                </div>
              ))}
            </div>
            <div className="flex gap" style={{ marginTop: 18, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
              <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? <><span className="adm-spin" /> Saving…</> : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
