'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Heart, ShoppingBag, Trash2, ArrowRight } from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import { api, useStore } from '@/components/StoreProvider';

/* Wishlist — persistent for guests (guest id) and accounts alike.
   Move-to-bag adds via the server-priced cart, then removes the piece
   from the wishlist; remove is a toggle on the same endpoint. */
export default function WishlistPage() {
  const { addToCart, toggleWish, refreshWish } = useStore();
  const [products, setProducts] = useState(null);
  const [busySlug, setBusySlug] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api('/api/wishlist')
      .then((d) => { setProducts(d.products || []); setError(''); })
      .catch((e) => { setProducts([]); setError(e.message); });
  }, []);
  useEffect(() => { load(); }, [load]);

  const remove = async (p) => {
    setBusySlug(p.slug);
    const v = await toggleWish(p.slug);
    if (v === false) setProducts((list) => (list || []).filter((x) => x.slug !== p.slug));
    setBusySlug('');
  };
  const moveToBag = async (p) => {
    setBusySlug(p.slug);
    const ok = await addToCart({ slug: p.slug });
    if (ok) {
      const v = await toggleWish(p.slug);
      if (v === false) setProducts((list) => (list || []).filter((x) => x.slug !== p.slug));
      refreshWish();
    }
    setBusySlug('');
  };

  return (
    <div className="lx-scope">
      <section className="lx-hero">
        <span className="lx-hero-index" aria-hidden="true">\u2661</span>
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/shop">Shop</Link><span className="sep">/</span>
            <span aria-current="page">Wishlist</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">Wishlist</span></div>
          <h1>Saved <em>timepieces</em></h1>
          <p className="lx-lead">
            Pieces you are keeping close. Your wishlist is saved on this device as a guest,
            and follows your account when you sign in.
          </p>
          {products?.length > 0 && (
            <div className="lx-hero-meta">
              <div><b>{products.length}</b><span>Saved Piece{products.length === 1 ? '' : 's'}</span></div>
              <div><b>{products.filter((p) => p.stock > 0).length}</b><span>In the Atelier</span></div>
              <div><b>COD</b><span>Pay on Arrival</span></div>
            </div>
          )}
        </div>
      </section>

      <section className="lx-section tight">
        <div className="container-wide">
          {products === null ? (
            <div aria-live="polite" aria-label="Loading your wishlist">
              <div className="lx-skel-grid">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="lx-skel-card">
                    <div className="media lx-skel" />
                    <div className="lines"><i className="lx-skel short" /><i className="lx-skel" /><i className="lx-skel short" /></div>
                  </div>
                ))}
              </div>
            </div>
          ) : error ? (
            <div className="lx-empty">
              <div className="lx-empty-mark"><Heart size={28} /></div>
              <h3>Your wishlist could not be opened</h3>
              <p role="alert">{error}</p>
              <div className="lx-empty-actions">
                <button className="lx-btn gold" onClick={() => { setProducts(null); load(); }}>Try Again</button>
                <Link className="lx-btn ghost" href="/shop">Explore Watches</Link>
              </div>
            </div>
          ) : products.length ? (
            <div className="lx-wish-grid">
              {products.map((p) => (
                <div key={p.slug} className="lx-wish-cell">
                  <ProductCard product={p} />
                  <div className="lx-wish-actions">
                    <button className="lx-btn gold" disabled={busySlug === p.slug || p.stock <= 0}
                      onClick={() => moveToBag(p)}>
                      <ShoppingBag size={15} />
                      {p.stock <= 0 ? 'Sold Out' : busySlug === p.slug ? 'Moving\u2026' : 'Move to Bag'}
                    </button>
                    <button className="lx-btn ghost" disabled={busySlug === p.slug}
                      onClick={() => remove(p)} aria-label={`Remove ${p.name} from wishlist`}>
                      <Trash2 size={15} /> Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="lx-empty">
              <div className="lx-empty-mark"><Heart size={30} /></div>
              <h3>Your wishlist is empty</h3>
              <p>Tap the heart on any timepiece to keep it here \u2014 no account needed.</p>
              <div className="lx-empty-actions">
                <Link className="lx-btn gold" href="/shop">Explore Watches <ArrowRight size={15} /></Link>
                <Link className="lx-btn ghost" href="/collections">Browse Collections</Link>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
