'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, post, toast, fmtDate } from '@/components/checkout/ui.js';
import ProductMiniCard from './ProductMiniCard.js';

/* Recently Viewed: account history from the database. Guest views kept in
   this browser (aureve_recent) are synced into the account on first visit,
   after which the database is the source of truth. */
export default function RecentlyViewedGrid({ initial = [] }) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let slugs = [];
    try { slugs = JSON.parse(localStorage.getItem('aureve_recent') || '[]'); } catch {}
    if (!Array.isArray(slugs) || !slugs.length) return;
    post('/api/account/recently-viewed', { slugs })
      .then((d) => { if (d.synced) { setList(d.products || []); router.refresh(); } })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function clearHistory() {
    if (!window.confirm('Clear your recently viewed history?')) return;
    setBusy(true);
    try {
      await api('/api/account/recently-viewed', { method: 'DELETE' });
      try { localStorage.removeItem('aureve_recent'); } catch {}
      setList([]);
      toast('Viewing history cleared.');
      router.refresh();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  if (!list.length) return (
    <div className="empty acct-reveal">
      <i className="fa-regular fa-eye" aria-hidden="true" />
      <p>Nothing here yet. Timepieces you view while signed in are remembered here so you can return to them.</p>
      <a className="btn btn-gold" href="/shop">Explore the Collection</a>
    </div>
  );

  return (
    <div>
      <div className="acct-acts" style={{ justifyContent: 'flex-end', marginBottom: '1.1rem' }}>
        <button type="button" className="btn btn-ghost" disabled={busy} aria-busy={busy} onClick={clearHistory}>
          {busy ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-regular fa-trash-can" aria-hidden="true" />}
          {busy ? 'Clearing…' : 'Clear History'}
        </button>
      </div>
      <div className="acct-rec-grid">
        {list.map((p) => (
          <ProductMiniCard key={p.slug} product={p}
            viewedLabel={p.viewedAt ? `Viewed ${fmtDate(p.viewedAt)}` : undefined} />
        ))}
      </div>
    </div>
  );
}
