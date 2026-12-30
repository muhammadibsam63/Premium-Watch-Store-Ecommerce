import Link from 'next/link';
import { getCategories, getProducts } from '@/lib/data';
import { Reveal } from '@/components/Motion';
import { ArrowRight } from 'lucide-react';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Categories' };
export default async function CategoriesPage() {
  const [categories, products] = await Promise.all([getCategories(), getProducts({}, {}, 500)]);
  return (
    <div className="lx-editorial">
      <section className="lx-hero">
        <span className="lx-hero-index" aria-hidden="true">03</span>
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span><span aria-current="page">Categories</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">Categories</span></div>
          <h1>Browse by <em>character</em></h1>
          <p className="lx-lead">{categories.length
              ? categories.map((c) => c.name).join(' · ')
              : 'Browse the boutique by character.'}</p>
            <div className="lx-hero-meta">
              <div><b>{categories.length}</b><span>Categories</span></div>
              <div><b>{products.length}</b><span>References</span></div>
              <div><b>{products.filter((p) => p.stock > 0).length}</b><span>In the Atelier</span></div>
            </div>
        </div>
      </section>
      <section className="lx-section">
        <div className="container-wide">
          {categories.length ? (
            <div className="lx-cat-grid">
              {categories.map((c, i) => {
                const first = products.find((p) => p.categorySlugs?.includes(c.slug));
                const count = products.filter((p) => p.categorySlugs?.includes(c.slug)).length;
                return (
                  <Reveal key={c.slug} delay={(i % 3) * 0.07}>
                    <Link href={`/categories/${c.slug}`} className="lx-cat-card">
                      {(c.image || first?.images?.[0]?.url) && <img src={c.image || first.images[0].url} alt={c.name} loading="lazy" />}
                      <span className="lx-card-index" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                      <div className="cc-body">
                        <h3>{c.name}</h3>
                        <span className="count">{count} timepiece{count === 1 ? '' : 's'}</span>
                        <span className="lx-explore-link">Explore <ArrowRight size={15} /></span>
                      </div>
                    </Link>
                  </Reveal>
                );
              })}
            </div>
          ) : (
            <div className="lx-empty">
              <h3>Categories are being arranged</h3>
              <p>Browse the full boutique while the atelier tidies the shelves.</p>
              <div className="lx-empty-actions"><Link className="lx-btn gold" href="/shop">Shop All Pieces</Link></div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
