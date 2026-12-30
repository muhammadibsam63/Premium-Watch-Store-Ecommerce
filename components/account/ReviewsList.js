'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, toast, fmtDate, StatusBadge } from '@/components/checkout/ui.js';

const stars = (n) => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);

/* My Reviews: the customer's own reviews with product, moderation status and
   delete. `prompts` are delivered pieces they have not reviewed yet. */
export default function ReviewsList({ initial = [], prompts = [] }) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [busyId, setBusyId] = useState('');

  async function remove(r) {
    if (!window.confirm('Delete this review?')) return;
    setBusyId(r._id);
    try {
      await api('/api/account/reviews', { method: 'DELETE', body: JSON.stringify({ id: r._id }) });
      setList((s) => s.filter((x) => x._id !== r._id));
      toast('Review deleted.');
      router.refresh();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusyId(''); }
  }

  return (
    <div>
      {prompts.length ? (
        <section className="card acct-reveal" style={{ marginBottom: '1.4rem' }}>
          <div className="acct-card-head">
            <h2>Awaiting your review</h2>
          </div>
          {prompts.map((p) => (
            <div key={p.slug} className="acct-row">
              {p.image
                ? <img className="acct-thumb" style={{ width: 52, height: 52 }} src={p.image} alt={p.name} loading="lazy" />
                : <span className="acct-thumb acct-thumb-fallback" style={{ width: 52, height: 52 }} aria-hidden="true"><i className="fa-regular fa-clock" /></span>}
              <span className="grow">
                <span className="num" style={{ color: 'var(--forest)' }}>{p.name}</span>
                <span className="sub">Delivered in order {p.orderNumber} · {fmtDate(p.deliveredAt)}</span>
              </span>
              <a className="btn btn-gold" href={`/product/${p.slug}#reviews`}>Write a Review</a>
            </div>
          ))}
        </section>
      ) : null}

      {!list.length ? (
        <div className="empty acct-reveal">
          <i className="fa-regular fa-star" aria-hidden="true" />
          <p>You have not reviewed a timepiece yet. Your words help other collectors choose well.</p>
          <a className="btn btn-gold" href="/shop">Explore the Collection</a>
        </div>
      ) : (
        <div className="acct-reviews">
          {list.map((r) => (
            <article key={r._id} className="card acct-review acct-reveal">
              <div className="flex" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <span className="stars" aria-label={`${r.rating} out of 5 stars`}>{stars(r.rating)}</span>
                <StatusBadge status={r.status} />
              </div>
              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem', flexWrap: 'wrap' }}>
                {r.productImage
                  ? <img className="acct-thumb" src={r.productImage} alt={r.productName || ''} loading="lazy" />
                  : null}
                <div style={{ flex: 1, minWidth: 220 }}>
                  {r.productName ? (
                    <p style={{ margin: '0 0 .3rem' }}>
                      <a href={`/product/${r.productSlug}`} className="gold-link" style={{ fontFamily: 'var(--font-head)', fontSize: '1.1rem' }}>
                        {r.productName}
                      </a>
                    </p>
                  ) : null}
                  {r.title ? <h2 style={{ fontSize: '1.25rem', margin: '0 0 4px' }}>{r.title}</h2> : null}
                  <p className="muted" style={{ lineHeight: 1.75, margin: 0 }}>{r.body}</p>
                  <p className="muted" style={{ fontSize: 13 }}>
                    {r.verifiedPurchase ? 'Verified purchase · ' : ''}{fmtDate(r.createdAt)}
                    {r.status === 'pending' ? ' · Awaiting moderation' : ''}
                    {r.status === 'rejected' ? ' · Not published' : ''}
                  </p>
                </div>
              </div>
              <div className="acct-acts" style={{ marginTop: '.9rem' }}>
                {r.productSlug ? <a className="btn btn-ghost" href={`/product/${r.productSlug}`}>View Product</a> : null}
                <button type="button" className="btn btn-danger" disabled={busyId === r._id} aria-busy={busyId === r._id}
                  onClick={() => remove(r)} aria-label="Delete this review">
                  {busyId === r._id ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-regular fa-trash-can" aria-hidden="true" />}
                  {busyId === r._id ? 'Deleting…' : 'Delete Review'}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
