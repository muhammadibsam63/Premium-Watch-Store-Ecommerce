'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { post, toast, fmtPKR } from '@/components/checkout/ui.js';
import { useStore } from '@/components/StoreProvider.js';

export default function WishlistGrid({ initial = [] }) {
  const router = useRouter();
  const store = useStore();
  const [list, setList] = useState(initial);
  const [busySlug, setBusySlug] = useState('');

  async function remove(p) {
    setBusySlug(p.slug);
    try {
      await post('/api/wishlist', { slug: p.slug });
      setList((s) => s.filter((x) => x.slug !== p.slug));
      toast('Removed from wishlist.');
      store?.refreshWish?.();
      router.refresh();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusySlug(''); }
  }
  async function addToCart(p) {
    setBusySlug(p.slug);
    try {
      await post('/api/cart', { action: 'add', slug: p.slug, qty: 1 });
      toast(`${p.name} added to your bag.`);
      store?.refreshCart?.();
      router.refresh();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusySlug(''); }
  }

  if (!list.length) return (
    <div className="empty acct-reveal">
      <i className="fa-regular fa-heart" aria-hidden="true" />
      <p>Your wishlist is empty. Save the pieces you love and return to them anytime.</p>
      <a className="btn btn-gold" href="/shop">Explore the Collection</a>
    </div>
  );
  return (
    <div className="acct-wish">
      {list.map((p) => {
        const img = p.images?.[0]?.url || p.image;
        const onSale = p.salePrice && p.salePrice < p.price;
        const price = onSale ? p.salePrice : p.price;
        const busy = busySlug === p.slug;
        const stock = p.stock ?? 0;
        return (
          <article key={p.slug} className="acct-wish-card acct-reveal">
            <a className="media" href={`/product/${p.slug}`} aria-label={`View ${p.name}`}>
              {img ? <img src={img} alt={p.images?.[0]?.alt || p.name} loading="lazy" /> : null}
              {onSale ? <span className="badge badge-gold sale">Sale</span> : null}
            </a>
            <div className="body">
              <a href={`/product/${p.slug}`} className="name">{p.name}</a>
              <p className="price" style={{ margin: '8px 0 0' }}>{fmtPKR(price)}
                {onSale ? <span className="muted" style={{ textDecoration: 'line-through', marginLeft: 8, fontSize: 13 }}>{fmtPKR(p.price)}</span> : null}
              </p>
              <p style={{ marginTop: 8 }}>
                {stock <= 0
                  ? <span className="badge acct-badge-bad">Out of stock</span>
                  : stock <= (p.lowStockThreshold || 3)
                    ? <span className="badge acct-badge-due">Only {stock} left</span>
                    : <span className="badge acct-badge-good">In stock</span>}
              </p>
              <div className="row">
                <button type="button" className="btn btn-gold" disabled={busy || stock <= 0} aria-busy={busy} onClick={() => addToCart(p)}>
                  {busy ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-bag-shopping" aria-hidden="true" />}
                  {busy ? 'Working…' : 'Add to Bag'}
                </button>
                <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => remove(p)}
                  aria-label={`Remove ${p.name} from wishlist`}>
                  <i className="fa-regular fa-trash-can" aria-hidden="true" /> Remove
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
