import Link from 'next/link';
import { Reveal } from '@/components/Motion';
import { getJournal } from '@/lib/data';
import { ArrowRight, BookOpen } from 'lucide-react';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Journal', description: 'Atelier notes, guides and watch care from AUREVÉ.' };

const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
/* Reading time from the real article body (200 wpm), never invented. */
const readMins = (post) => Math.max(1, Math.round(
  `${post?.excerpt || ''} ${post?.body || ''}`.trim().split(/\s+/).filter(Boolean).length / 200,
));

export default async function JournalPage({ searchParams }) {
  const all = await getJournal(60);
  const categories = [...new Set(all.map((p) => p.category).filter(Boolean))];
  const active = (await searchParams)?.category || '';
  const posts = active ? all.filter((p) => p.category === active) : all;
  const [feature, ...rest] = posts;
  return (
    <div className="lx-editorial fc-journal">
      <section className="lx-hero">
        <span className="lx-hero-index" aria-hidden="true">04</span>
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span><span aria-current="page">Journal</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">The Journal</span></div>
          <h1>Notes from <em>the atelier</em></h1>
          <p className="lx-lead">Craftsmanship, guides and the quiet art of keeping time beautifully.</p>
        </div>
      </section>
      <section className="lx-section">
        <div className="container-wide">
          {categories.length > 1 && (
            <nav className="fc-cat-row" aria-label="Journal categories">
              <Link href="/journal" className={!active ? 'active' : ''}>All Stories</Link>
              {categories.map((c) => (
                <Link key={c} href={`/journal?category=${encodeURIComponent(c)}`}
                  className={active === c ? 'active' : ''}>{c}</Link>
              ))}
            </nav>
          )}
          {posts.length ? (
            <>
              <Reveal>
                <article className="lx-journal-feature">
                  <Link href={`/journal/${feature.slug}`} className="media" aria-label={feature.title}>
                    {feature.image && <img src={feature.image} alt={feature.title} />}
                  </Link>
                  <div className="jb">
                    <span className="badge badge-gold" style={{ alignSelf: 'flex-start' }}>{feature.category}</span>
                    <h2><Link href={`/journal/${feature.slug}`}>{feature.title}</Link></h2>
                    {feature.excerpt && <p>{feature.excerpt}</p>}
                    <p className="meta fc-read-meta">
                      <span>{feature.author}</span>
                      {feature.publishedAt && <span>{fmtDate(feature.publishedAt)}</span>}
                      <span>{readMins(feature)} min read</span>
                    </p>
                    <Link href={`/journal/${feature.slug}`} className="lx-explore-link" style={{ marginTop: '1.2rem' }}>
                      Read the Story <ArrowRight size={15} />
                    </Link>
                  </div>
                </article>
              </Reveal>
              {rest.length > 0 && (
                <div className="fc-journal-grid">
                  {rest.map((p, i) => (
                    <Reveal key={p.slug} delay={(i % 3) * 0.07}>
                      <article className="lx-journal-card">
                        <Link href={`/journal/${p.slug}`} className="media">
                          {p.image && <img src={p.image} alt={p.title} loading="lazy" />}
                        </Link>
                        <div className="jb">
                          <span className="badge badge-gold" style={{ alignSelf: 'flex-start' }}>{p.category}</span>
                          <h3><Link href={`/journal/${p.slug}`}>{p.title}</Link></h3>
                          {p.excerpt && <p className="excerpt">{p.excerpt}</p>}
                          <p className="meta fc-read-meta">
                            <span>{p.author}</span>
                            {p.publishedAt && <span>{fmtDate(p.publishedAt)}</span>}
                            <span>{readMins(p)} min read</span>
                          </p>
                        </div>
                      </article>
                    </Reveal>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="lx-empty">
              <div className="lx-empty-mark"><BookOpen size={28} /></div>
              <h3>{active ? `No stories in ${active} yet` : 'The journal is being written'}</h3>
              <p>First entries arrive soon. Meanwhile, the boutique is open.</p>
              <div className="lx-empty-actions"><Link className="lx-btn gold" href="/shop">Shop the Collection</Link></div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
