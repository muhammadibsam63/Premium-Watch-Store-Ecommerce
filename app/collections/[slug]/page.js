import Link from 'next/link';
import { notFound } from 'next/navigation';
import ShopClient from '@/components/ShopClient';
import { getProducts, getCategories, getCollections, ratingMap } from '@/lib/data';
import { connectDB } from '@/lib/db';
import { Collection } from '@/lib/models';
import { fmtPKR, productPrice } from '@/lib/utils';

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
        {collection.image && <img src={collection.image} alt={collection.name} />}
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
