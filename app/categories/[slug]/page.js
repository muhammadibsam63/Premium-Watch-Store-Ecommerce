import Link from 'next/link';
import { notFound } from 'next/navigation';
import ShopClient from '@/components/ShopClient';
import { getProducts, getCategories, getCollections, ratingMap } from '@/lib/data';
import { connectDB } from '@/lib/db';
import { Category } from '@/lib/models';
export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }) {
  const { slug } = await params; await connectDB();
  const c = await Category.findOne({ slug }).lean();
  return c ? { title: c.name, description: c.description } : {};
}
export default async function CategoryPage({ params }) {
  const { slug } = await params; await connectDB();
  const category = await Category.findOne({ slug, active: true }).lean();
  if (!category) notFound();
  const [products, categories, collections] = await Promise.all([
    getProducts({ categorySlugs: slug }, { featured: -1 }, 500), getCategories(), getCollections(),
  ]);
  const ratings = await ratingMap(products.map((p) => p.slug));
  const heroImg = products.find((p) => p.images?.[0]?.url)?.images[0].url;
  return (
    <>
      <section className="lx-hero-img" style={{ minHeight: 'min(48vh,440px)' }}>
        {heroImg && <img src={heroImg} alt={category.name} />}
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/categories">Categories</Link><span className="sep">/</span>
            <span aria-current="page">{category.name}</span>
          </nav>
          <div style={{ marginTop: '1.5rem' }}><span className="lx-eyebrow on-dark">Category</span></div>
          <h1>{category.name}</h1>
          {category.description && <p className="lx-lead">{category.description}</p>}
          <div className="lx-hero-meta">
            <div><b>{products.length}</b><span>References</span></div>
            <div><b>{products.filter((p) => p.stock > 0).length}</b><span>In the Atelier</span></div>
          </div>
        </div>
      </section>
      <section className="lx-section tight">
        <div className="container-wide">
          <nav className="lx-catnav" aria-label="Other categories" style={{ paddingTop: 0, marginBottom: '1.6rem' }}>
            <Link href="/shop">All Pieces</Link>
            {categories.map((c) => (
              <Link key={c.slug} href={`/categories/${c.slug}`} className={c.slug === slug ? 'active' : ''}>{c.name}</Link>
            ))}
          </nav>
          <ShopClient products={products} categories={categories} collections={collections} ratings={ratings}
            initial={{ category: slug }} locked={{ category: slug }} />
        </div>
      </section>
    </>
  );
}
