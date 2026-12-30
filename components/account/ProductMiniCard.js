'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { post, toast, fmtPKR } from '@/components/checkout/ui.js';
import { useStore } from '@/components/StoreProvider.js';

/* Real product card for overview recommendations + recently viewed.
   Add-to-bag / wishlist hit the real cart & wishlist APIs. */
export default function ProductMiniCard({ product, viewedLabel }) {
  const router = useRouter();
  const store = useStore();
  const [busy, setBusy] = useState('');
  const img = product.images?.[0]?.url || product.image;
  const onSale = product.salePrice && product.salePrice < product.price;
  const price = onSale ? product.salePrice : product.price;
  const out = (product.stock ?? 0) <= 0;

  async function addToCart() {
    setBusy('cart');
    try {
      await post('/api/cart', { action: 'add', slug: product.slug, qty: 1 });
      toast(`${product.name} added to your bag.`);
      store?.refreshCart?.();
      router.refresh();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(''); }
  }
  async function toggleWish() {
    setBusy('wish');
    try {
      const r = await post('/api/wishlist', { slug: product.slug });
      toast(r.wishlisted ? 'Saved to your wishlist.' : 'Removed from your wishlist.');
      store?.refreshWish?.();
      router.refresh();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(''); }
  }
  return (
    <article className="acct-rec-card acct-reveal">
      <a className="media" href={`/product/${product.slug}`} aria-label={`View ${product.name}`}>
        {img ? <img src={img} alt={product.images?.[0]?.alt || product.name} loading="lazy" /> : null}
      </a>
      <div className="body">
        <a className="name" href={`/product/${product.slug}`}>{product.name}</a>
        <p className="meta">
          {viewedLabel ? `${viewedLabel} · ` : ''}
          {out ? 'Out of stock' : product.stock <= (product.lowStockThreshold || 3) ? `Only ${product.stock} left` : 'In stock'}
          {onSale ? ' · Sale' : ''}
        </p>
        <p className="price" style={{ margin: '0 0 .8rem' }}>{fmtPKR(price)}
          {onSale ? <span className="muted" style={{ textDecoration: 'line-through', marginLeft: 8, fontSize: 13 }}>{fmtPKR(product.price)}</span> : null}
        </p>
        <div className="acct-acts">
          <button type="button" className="btn btn-gold" disabled={!!busy || out} aria-busy={busy === 'cart'} onClick={addToCart}>
            {busy === 'cart' ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-solid fa-bag-shopping" aria-hidden="true" />}
            {busy === 'cart' ? 'Adding…' : 'Add to Bag'}
          </button>
          <button type="button" className="btn btn-ghost" disabled={!!busy} aria-busy={busy === 'wish'}
            aria-label={`Save ${product.name} to wishlist`} onClick={toggleWish}>
            <i className="fa-regular fa-heart" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
