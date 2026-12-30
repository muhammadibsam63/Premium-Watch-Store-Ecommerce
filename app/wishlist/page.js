'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import { api } from '@/components/StoreProvider';
export default function WishlistPage() {
  const [products, setProducts] = useState(null);
  useEffect(() => { api('/api/wishlist').then((d) => setProducts(d.products || [])).catch(() => setProducts([])); }, []);
  return (
    <>
      <section className="page-hero"><div className="container-wide">
        <span className="eyebrow" style={{ color: 'var(--gold-light)' }}>Wishlist</span>
        <h1 style={{ marginTop: '.8rem' }}>Saved Timepieces</h1>
        <p>Pieces you are keeping close. Sign in and your wishlist follows your account.</p>
      </div></section>
      <section className="section"><div className="container-wide">
        {products === null ? <div className="skeleton" style={{ height: 320 }} />
          : products.length ? <div className="grid-4">{products.map((p) => <ProductCard key={p.slug} product={p} />)}</div>
          : <div className="empty card"><Heart size={38} style={{ margin: '0 auto 1rem', color: 'var(--gold-muted)' }} /><h3>Your wishlist is empty</h3><p>Tap the heart on any timepiece to save it here.</p><Link className="btn btn-gold" href="/shop" style={{ marginTop: '1.2rem' }}>Explore Watches</Link></div>}
      </div></section>
    </>
  );
}
