import Link from 'next/link';
import { connectDB } from '@/lib/db';
import { Page } from '@/lib/models';
import { Reveal } from '@/components/Motion';

export async function staticMetadata(slug, fallbackTitle) {
  try {
    await connectDB();
    const p = await Page.findOne({ slug }).lean();
    if (p) return { title: p.seoTitle || p.title, description: p.seoDescription };
  } catch {}
  return { title: fallbackTitle };
}

const SIDE_NAV = [
  ['/about', 'About AUREVÉ'],
  ['/our-story', 'Our Story'],
  ['/craftsmanship', 'Craftsmanship'],
  ['/size-guide', 'Size Guide'],
  ['/watch-care', 'Watch Care'],
  ['/warranty', 'Warranty'],
  ['/shipping-policy', 'Shipping Policy'],
  ['/return-policy', 'Return Policy'],
  ['/faq', 'FAQs'],
  ['/contact', 'Contact'],
];

export default async function StaticPage({ slug, eyebrow, title, intro, children }) {
  let cms = null;
  try { await connectDB(); cms = await Page.findOne({ slug, status: 'published' }).lean(); } catch {}
  return (
    <>
      <section className="lx-hero">
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span><span aria-current="page">{title}</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">{eyebrow}</span></div>
          <h1>{cms?.title || title}</h1>
          {intro && <p className="lx-lead">{intro}</p>}
        </div>
      </section>
      <section className="lx-section">
        <div className="container-wide">
          <div className="lx-static-grid">
            <aside className="lx-static-side">
              <span className="lx-eyebrow">The House</span>
              <nav aria-label="House pages">
                {SIDE_NAV.map(([href, label]) => (
                  <Link key={href} href={href} className={href === `/${slug}` ? 'active' : ''}
                    aria-current={href === `/${slug}` ? 'page' : undefined}>{label}</Link>
                ))}
              </nav>
              <div className="lx-static-cta">
                <h3>Speak with the atelier</h3>
                <p>Sizing, warranty or a piece you cannot stop thinking about — a human replies within one working day.</p>
                <a className="lx-btn gold sm block" href="https://wa.me/923228742404" target="_blank" rel="noreferrer">WhatsApp 03228742404</a>
              </div>
            </aside>
            <Reveal>
              <div className="lx-article" style={{ margin: 0 }}>
                {cms?.body
                  ? <article className="lx-prose">{String(cms.body).split(/\n{2,}/).map((para, i) => <p key={i}>{para}</p>)}</article>
                  : children}
              </div>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
