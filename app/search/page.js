import Link from 'next/link';
import ShopClient from '@/components/ShopClient';
import SearchClient from './SearchClient.js';
import { getProducts, getCategories, getCollections, ratingMap } from '@/lib/data';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Search' };
export default async function SearchPage({ searchParams }) {
  const sp = await searchParams;
  const [products, categories, collections] = await Promise.all([
    getProducts({}, { featured: -1 }, 500), getCategories(), getCollections(),
  ]);
  const ratings = await ratingMap(products.map((p) => p.slug));
  return (
    <>
      <section className="lx-hero">
        <span className="lx-hero-index" aria-hidden="true">⌕</span>
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span><Link href="/shop">Shop</Link>
            <span className="sep">/</span><span aria-current="page">Search</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">Search the Boutique</span></div>
          <h1>{sp.q ? <>Results for <em>“{sp.q}”</em></> : <>Find your <em>reference</em></>}</h1>
          <p className="lx-lead">Search by name, movement, collection, material or reference — then refine with the atelier filters.</p>
        </div>
      </section>
      <section className="lx-section tight">
        <div className="container-wide">
          <SearchClient initialQuery={sp.q || ''} />
          <ShopClient key={sp.q || 'all'} products={products} categories={categories} collections={collections} ratings={ratings}
            initial={{ q: sp.q || '' }} />
        </div>
      </section>
    </>
  );
}
