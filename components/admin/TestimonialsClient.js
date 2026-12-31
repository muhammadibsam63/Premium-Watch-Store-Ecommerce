'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, act, toast, Badge, Empty, PageHead, Pagination, fmtDate } from './ui';

/* Testimonials admin: moderation over genuine customer reviews.
   Approve → can feature; featured + approved is exactly what the
   homepage reads (lib/data getFeaturedTestimonials). Hide keeps the
   review but removes it from the storefront and un-features it. */
const FILTERS = [['all', 'All'], ['featured', 'Featured'], ['approved', 'Approved'],
  ['pending', 'Pending'], ['hidden', 'Hidden'], ['rejected', 'Rejected']];

export default function TestimonialsClient() {
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (p = 1, f = filter, query = q) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20, filter: f });
      if (query) qs.set('q', query);
      const d = await api(`/api/admin/testimonials?${qs}`);
      setRows(d.rows); setCounts(d.counts || {}); setTotal(d.total);
      setPages(d.pages); setPage(d.page);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [filter, q]);
  useEffect(() => { load(1, 'all', ''); }, []); // eslint-disable-line

  async function moderate(r, body) {
    const res = await act(setBusy,
      () => api(`/api/admin/reviews/${r._id}`, { method: 'PATCH', body }),
      (x) => x.message);
    if (res?.review) {
      setRows((s) => s.map((x) => (x._id === r._id ? res.review : x)));
      load(page);
    }
  }

  return (
    <div>
      <PageHead eyebrow="Content" title="Testimonials"
        sub="Feature genuine approved reviews for the homepage. Hidden or rejected reviews never appear on the storefront." />
      <div className="stat-grid" style={{ marginBottom: 18 }}>
        {[['Featured on homepage', counts.featured || 0], ['Approved', counts.approved || 0],
          ['Pending review', counts.pending || 0], ['Hidden', counts.hidden || 0]].map(([label, n]) => (
          <div key={label} className="stat-card"><p className="muted">{label}</p><h2>{n}</h2></div>
        ))}
      </div>
      <div className="card">
        <form className="adm-toolbar" onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input" placeholder="Search author, review, product…"
            value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
          <span className="muted" style={{ fontSize: 13 }}>{total} review(s)</span>
        </form>
        <div className="tabs" style={{ marginBottom: 14 }}>
          {FILTERS.map(([v, l]) => (
            <button key={v} type="button" className={`tab ${filter === v ? 'active' : ''}`}
              onClick={() => { setFilter(v); load(1, v, q); }}>{l}</button>
          ))}
        </div>
        {loading ? <div className="skeleton" style={{ height: 220 }} />
          : !rows.length ? <Empty text="No reviews match. Testimonials come from real customer reviews — nothing is fabricated here." />
          : (
            <div style={{ display: 'grid', gap: 14 }}>
              {rows.map((r) => (
                <article key={r._id} className="card" style={{ margin: 0 }}>
                  <div className="flex gap" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="gold" aria-label={`${r.rating} stars`}>
                      {'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}
                    </span>
                    <strong>{r.title || 'Review'}</strong>
                    <Badge value={r.status} />
                    {r.featured && r.status === 'approved' && <span className="badge badge-green">featured testimonial</span>}
                    {r.verifiedPurchase && <span className="badge badge-green">verified purchase</span>}
                    <span className="muted" style={{ fontSize: 13 }}>
                      {r.authorName || 'Customer'} · {r.productSlug || ''} · {fmtDate(r.createdAt)}
                    </span>
                  </div>
                  <p style={{ margin: '10px 0' }}>{r.body}</p>
                  <div className="flex gap" style={{ flexWrap: 'wrap' }}>
                    {r.status !== 'approved' && (
                      <button type="button" className="btn btn-gold btn-sm" disabled={busy}
                        onClick={() => moderate(r, { status: 'approved' })}>Approve</button>
                    )}
                    {r.status === 'approved' && !r.featured && (
                      <button type="button" className="btn btn-gold btn-sm" disabled={busy}
                        onClick={() => moderate(r, { featured: true })}>★ Feature as testimonial</button>
                    )}
                    {r.featured && (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                        onClick={() => moderate(r, { featured: false })}>Unfeature</button>
                    )}
                    {r.status !== 'hidden' && (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                        onClick={() => moderate(r, { status: 'hidden' })}>Hide</button>
                    )}
                    {r.status === 'hidden' && (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                        onClick={() => moderate(r, { status: 'approved' })}>Restore (approve)</button>
                    )}
                    {r.status !== 'rejected' && (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                        onClick={() => moderate(r, { status: 'rejected' })}>Reject</button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>
    </div>
  );
}
