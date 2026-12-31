import Link from 'next/link';
import { Reveal } from '@/components/Motion';
import { getCollections, getProducts } from '@/lib/data';
import { ArrowRight } from 'lucide-react';
import { fmtPKR, productPrice } from '@/lib/utils';
import { curatedCollectionImage } from '@/lib/collectionImages';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Collections', description: 'Explore AUREVÉ collections: Emerald Royal, Heritage, Chronograph Atelier, Minimalist and Limited Editions.' };

export default async function CollectionsPage() {
  const [collections, products] = await Promise.all([getCollections(), getProducts({}, {}, 500)]);
  return (
    <div className="lx-editorial">
      <section className="lx-hero">
        <span className="lx-hero-index" aria-hidden="true">02</span>
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span><span aria-current="page">Collections</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">Collections</span></div>
          <h1>{collections.length} expression{collections.length === 1 ? '' : 's'} of <em>one house</em></h1>
          <p className="lx-lead">From the signature Emerald Royal to numbered limited editions — find the expression that keeps your time.</p>
          <div className="lx-hero-meta">
            <div><b>{collections.length}</b><span>Collections</span></div>
            <div><b>{products.length}</b><span>References</span></div>
            <div><b>2 Years</b><span>International Warranty</span></div>
          </div>
        </div>
      </section>
      <section className="lx-section">
        <div className="container-wide">
          {collections.length ? (
            <div className="fc-col-grid">
              {collections.map((c, i) => {
                const inCollection = products.filter((p) => p.collectionSlug === c.slug);
                const count = inCollection.length;
                const fromPrice = count ? Math.min(...inCollection.map((p) => productPrice(p))) : null;
                return (
                  <Reveal key={c.slug} delay={i * 0.07}>
                    <Link href={`/collections/${c.slug}`} className="collection-card">
                      {curatedCollectionImage(c.slug, c.image) && <img src={curatedCollectionImage(c.slug, c.image)} alt={c.name} loading="lazy" />}
                      <span className="lx-card-index" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                      <div className="cc-body">
                        <span className="lx-eyebrow on-dark">{c.tagline || 'AUREVÉ Collection'}</span>
                        <h3 style={{ marginTop: '.5rem' }}>{c.name}</h3>
                        {c.description && <p className="small" style={{ color: 'rgba(234,226,211,.85)', marginTop: '.45rem', lineHeight: 1.65 }}>{c.description}</p>}
                        <span className="lx-explore-link">
                          Explore {count ? `· ${count} piece${count === 1 ? '' : 's'}` : ''}
                          {fromPrice ? ` · from ${fmtPKR(fromPrice)}` : ''} <ArrowRight size={15} />
                        </span>
                      </div>
                    </Link>
                  </Reveal>
                );
              })}
            </div>
          ) : (
            <div className="lx-empty">
              <h3>Collections are being composed</h3>
              <p>The atelier is preparing its expressions. Browse the full boutique meanwhile.</p>
              <div className="lx-empty-actions"><Link className="lx-btn gold" href="/shop">Shop All Pieces</Link></div>
            </div>
          )}
          <Reveal>
            <div className="lx-dark" style={{ borderRadius: 'var(--radius-lg)', padding: 'clamp(2rem,4.5vw,3.4rem)', marginTop: '3rem', textAlign: 'center' }}>
              <span className="lx-eyebrow on-dark center">None Quite Yours?</span>
              <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 550, fontSize: 'clamp(1.9rem,3.8vw,2.8rem)', margin: '.9rem 0 .7rem' }}>
                Compose <em style={{ color: 'var(--champagne)' }}>your own expression</em> yourself
              </h2>
              <p style={{ color: 'rgba(234,226,211,.8)', maxWidth: 560, margin: '0 auto 1.6rem', lineHeight: 1.8 }}>
                Model, case, dial, strap and movement — chosen by you, hand-assembled by the atelier.
              </p>
              <Link className="lx-btn gold" href="/build-your-watch">Build Your Watch <ArrowRight size={16} /></Link>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
