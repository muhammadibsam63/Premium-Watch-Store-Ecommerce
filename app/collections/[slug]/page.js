import Link from 'next/link';
import { notFound } from 'next/navigation';
import ShopClient from '@/components/ShopClient';
import { getProducts, getCategories, getCollections, ratingMap } from '@/lib/data';
import { connectDB } from '@/lib/db';
import { Collection } from '@/lib/models';
import { fmtPKR, productPrice } from '@/lib/utils';
import { Reveal } from '@/components/Motion';
import { ArrowRight } from 'lucide-react';
import { curatedCollectionImage } from '@/lib/collectionImages';

export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }) {
  const { slug } = await params;
  await connectDB();
  const c = await Collection.findOne({ slug }).lean();
  return c ? { title: `${c.name} Collection`, description: c.description } : {};
}
export default async function CollectionPage({ params }) {
  const { slug } = await params;
  await connectDB();
  const collection = await Collection.findOne({ slug, active: true }).lean();
  if (!collection) notFound();
  const [products, categories, collections] = await Promise.all([
    getProducts({ collectionSlug: slug }, { featured: -1 }, 500), getCategories(), getCollections(),
  ]);
  const ratings = await ratingMap(products.map((p) => p.slug));
  const others = collections.filter((c) => c.slug !== slug);
  const fromPrice = products.length ? Math.min(...products.map((p) => productPrice(p))) : null;
  const movements = [...new Set(products.map((p) => p.movement).filter(Boolean))];
  return (
    <>
      <section className="lx-hero-img">
        {curatedCollectionImage(collection.slug, collection.image) && <img src={curatedCollectionImage(collection.slug, collection.image)} alt={collection.name} />}
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/collections">Collections</Link><span className="sep">/</span>
            <span aria-current="page">{collection.name}</span>
          </nav>
          <div style={{ marginTop: '1.5rem' }}>
            <span className="lx-eyebrow on-dark">{collection.tagline || 'AUREVÉ Collection'}</span>
          </div>
          <h1>{collection.name}</h1>
          {collection.description && <p className="lx-lead">{collection.description}</p>}
          {movements.length > 0 && (
            <p className="lx-lead lx-collection-movements">
              Movements in this expression: {movements.join(' · ')} — each regulated and inspected twice before dispatch.
            </p>
          )}
          <div className="lx-hero-meta">
            <div><b>{products.length}</b><span>References</span></div>
            <div><b>{products.filter((p) => p.stock > 0).length}</b><span>In the Atelier</span></div>
            {fromPrice && <div><b>{fmtPKR(fromPrice)}</b><span>References From</span></div>}
            <div><b>COD</b><span>Pay on Arrival</span></div>
          </div>
        </div>
      </section>

      {/* ── Campaign statement · story · craftsmanship (real counts only) ── */}
      <section className="fc-campaign">
        <div className="container-wide">
          <div className="fc-campaign-grid">
            <Reveal>
              <div>
                <span className="fc-eyebrow">The Campaign</span>
                <h2 className="fc-display">{collection.tagline || collection.name}</h2>
                {collection.description && <p className="fc-lead">{collection.description}</p>}
                <p className="fc-lead" style={{ marginTop: '1rem' }}>
                  Every reference in {collection.name} is finished, regulated and inspected
                  twice before dispatch, then sent insured across Pakistan with signature on
                  arrival — payable in cash when it reaches your wrist.
                </p>
                <div className="fc-stat-row" aria-label="Collection facts">
                  <div className="fc-stat"><b>{products.length}</b><span>References</span></div>
                  <div className="fc-stat"><b>{products.filter((p) => p.stock > 0).length}</b><span>In the Atelier</span></div>
                  {fromPrice && <div className="fc-stat"><b>{fmtPKR(fromPrice)}</b><span>References From</span></div>}
                  {movements.length > 0 && <div className="fc-stat"><b>{movements.length}</b><span>Movement{movements.length === 1 ? '' : 's'}</span></div>}
                </div>
              </div>
            </Reveal>
            {curatedCollectionImage(collection.slug, collection.image) && (
              <Reveal delay={0.1}>
                <figure className="fc-campaign-media">
                  <img src={curatedCollectionImage(collection.slug, collection.image)} alt={collection.name} loading="lazy" />
                  <figcaption>{collection.name} · AUREVÉ</figcaption>
                </figure>
              </Reveal>
            )}
          </div>

          <Reveal>
            <div className="fc-craft">
              <span className="fc-eyebrow on-dark">Craftsmanship</span>
              <div className="fc-craft-grid">
                <div><div className="n">01</div><h3>Finished by hand</h3>
                  <p>Cases are polished and brushed by hand, dials inspected under magnification before a movement is seated.</p></div>
                <div><div className="n">02</div><h3>Regulated twice</h3>
                  <p>{movements.length ? `Movements in this expression — ${movements.join(' · ')} — are` : 'Each movement is'} regulated and inspected twice before dispatch.</p></div>
                <div><div className="n">03</div><h3>Kept, not just sold</h3>
                  <p>Every piece carries a 2-year warranty, 14-day returns and insured delivery across Pakistan.</p></div>
              </div>
            </div>
          </Reveal>

          {products.some((p) => p.images?.[0]?.url) && (
            <div className="fc-photo-strip" aria-label={`${collection.name} photography`}>
              {products.filter((p) => p.images?.[0]?.url).slice(0, 3).map((p) => (
                <figure key={p.slug}>
                  <Link href={`/product/${p.slug}`} aria-label={p.name}>
                    <img src={p.images[0].url} alt={p.name} loading="lazy" />
                  </Link>
                </figure>
              ))}
            </div>
          )}
        </div>
      </section>
      <section className="lx-section tight">
        <div className="container-wide">
          <nav className="lx-catnav" aria-label="Other collections" style={{ paddingTop: 0, marginBottom: '1.6rem' }}>
            <Link href="/collections">All Collections</Link>
            {collections.map((c) => (
              <Link key={c.slug} href={`/collections/${c.slug}`} className={c.slug === slug ? 'active' : ''}>{c.name}</Link>
            ))}
          </nav>
          <ShopClient products={products} categories={categories} collections={collections} ratings={ratings}
            initial={{ collection: slug }} locked={{ collection: slug }} />

          <Reveal>
            <div className="fc-final-cta">
              <span className="fc-eyebrow on-dark" style={{ justifyContent: 'center' }}>The {collection.name} Expression</span>
              <h2>Time, composed <em>to be kept.</em></h2>
              <p>
                {products.length} reference{products.length === 1 ? '' : 's'}
                {fromPrice ? <> from {fmtPKR(fromPrice)}</> : null} — or compose a piece
                that exists only for you in the atelier.
              </p>
              <div className="fc-cta-row">
                <Link className="lx-btn gold" href="/shop">Shop All Pieces <ArrowRight size={16} /></Link>
                <Link className="lx-btn light" href="/build-your-watch">Build Your Watch</Link>
              </div>
            </div>
          </Reveal>
          {others.length > 0 && (
            <p style={{ textAlign: 'center', marginTop: '3rem', color: 'var(--muted-dark)' }}>
              Continue to{' '}
              {others.slice(0, 3).map((c, i) => (
                <span key={c.slug}>
                  {i > 0 && ' · '}
                  <Link href={`/collections/${c.slug}`} style={{ color: 'var(--gold-muted)', fontWeight: 700 }}>{c.name}</Link>
                </span>
              ))}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
