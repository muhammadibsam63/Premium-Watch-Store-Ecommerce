import Link from 'next/link';
import ShopClient from '@/components/ShopClient';
import { getProducts, getCategories, getCollections, ratingMap } from '@/lib/data';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Shop Luxury Watches', description: 'Browse AUREVÉ automatic, chronograph, minimalist and limited edition luxury watches.' };

export default async function ShopPage({ searchParams }) {
  const sp = await searchParams;
  const [products, categories, collections] = await Promise.all([
    getProducts({}, { featured: -1, createdAt: -1 }, 500), getCategories(), getCollections(),
  ]);
  const ratings = await ratingMap(products.map((p) => p.slug));
  const inStock = products.filter((p) => p.stock > 0).length;
  return (
    <>
      <section className="lx-hero">
        <span className="lx-hero-index" aria-hidden="true">01</span>
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span><span aria-current="page">Shop</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">The AUREVÉ Collection</span></div>
          <h1>TIME, <em>CURATED.</em></h1>
          <p className="lx-lead">
            Automatic, chronograph, minimalist and limited edition timepieces — each finished by hand,
            inspected twice, and delivered insured across Pakistan.
          </p>
          <div className="lx-hero-meta">
            <div><b>{products.length} TIMEPIECES</b><span>In the Collection</span></div>
            <div><b>{collections.length}</b><span>Collections</span></div>
            <div><b>{inStock}</b><span>In the Atelier</span></div>
            <div><b>COD</b><span>Pay on Arrival</span></div>
          </div>
          {collections.filter((c) => c.image).length > 0 && (
            <nav className="lx-hero-photos" aria-label="Collections">
              {collections.filter((c) => c.image).slice(0, 4).map((c) => (
                <Link key={c.slug} href={`/collections/${c.slug}`}>
                  <img src={c.image} alt={c.name} loading="lazy" />
                  <span>{c.name}</span>
                </Link>
              ))}
            </nav>
          )}
        </div>
      </section>
      <section className="lx-section tight">
        <div className="container-wide">
          {/* Curated entry points — each maps to a real category/flag with
              genuine products behind it (verified against the catalogue). */}
          <nav className="lx-catnav" aria-label="Shop by category" style={{ paddingTop: 0, marginBottom: '1.6rem' }}>
              <Link href="/shop" className={!sp.category && !sp.new && !sp.best && !sp.featured ? 'active' : ''}>All Pieces</Link>
              {[...categories]
                .map((c) => ({ ...c, count: products.filter((p) => p.categorySlugs?.includes(c.slug)).length }))
                .filter((c) => c.count > 0)
                .sort((a, b) => b.count - a.count)
                .slice(0, 6)
                .map((c) => (
                  <Link key={c.slug} href={`/categories/${c.slug}`}
                    className={sp.category === c.slug ? 'active' : ''}>{c.name}</Link>
                ))}
              <Link href="/shop?new=1" className={sp.new === '1' ? 'active' : ''}>New Arrivals</Link>
              <Link href="/shop?best=1" className={sp.best === '1' ? 'active' : ''}>Best Sellers</Link>
              <Link href="/shop?featured=1" className={sp.featured === '1' ? 'active' : ''}>Featured</Link>
              <Link href="/build-your-watch">Build Your Watch</Link>
          </nav>
          <ShopClient products={products} categories={categories} collections={collections} ratings={ratings}
            initial={{ q: sp.q || '', category: sp.category || '', collection: sp.collection || '', new: sp.new === '1', best: sp.best === '1', featured: sp.featured === '1' }} />
        </div>
      </section>
    </>
  );
}
