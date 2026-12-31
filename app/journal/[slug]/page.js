import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connectDB } from '@/lib/db';
import { BlogPost } from '@/lib/models';
import { getJournal } from '@/lib/data';
import { Reveal } from '@/components/Motion';
import { ArrowRight } from 'lucide-react';
export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }) {
  const { slug } = await params; await connectDB();
  const p = await BlogPost.findOne({ slug }).lean();
  return p ? { title: p.seoTitle || p.title, description: p.seoDescription || p.excerpt, openGraph: { images: [p.image].filter(Boolean) } } : {};
}
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
/* Reading time from the real article body (200 wpm), never invented. */
const readMins = (post) => Math.max(1, Math.round(
  `${post?.excerpt || ''} ${post?.body || ''}`.trim().split(/\s+/).filter(Boolean).length / 200,
));
export default async function JournalPost({ params }) {
  const { slug } = await params; await connectDB();
  const post = await BlogPost.findOne({ slug, status: 'published' }).lean();
  if (!post) notFound();
  const more = (await getJournal(4)).filter((p) => p.slug !== slug).slice(0, 3);
  return (
    <div className="lx-editorial fc-journal">
      <section className="lx-hero-img">
        {post.image && <img src={post.image} alt={post.title} />}
        <div className="container-narrow lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/journal">Journal</Link><span className="sep">/</span>
            <span aria-current="page">{post.category}</span>
          </nav>
          <div style={{ marginTop: '1.5rem' }}><span className="badge badge-gold">{post.category}</span></div>
          <h1>{post.title}</h1>
          <p className="lx-lead fc-read-meta" style={{ fontSize: '.8rem' }}>
            <span>{post.author}</span>
            {post.publishedAt && <span>{fmtDate(post.publishedAt)}</span>}
            <span>{readMins(post)} min read</span>
          </p>
        </div>
      </section>
      <section className="lx-section">
        <div className="container">
          <Reveal>
            <article className="lx-article lx-prose fc-article">
              <div className="fc-article-meta">
                <span>{post.category}</span><span>{post.author}</span>
                {post.publishedAt && <span>{fmtDate(post.publishedAt)}</span>}
                <span>{readMins(post)} min read</span>
              </div>
              {post.excerpt && <p className="fc-standfirst">{post.excerpt}</p>}
              <div className="fc-body">
                {String(post.body || '').split(/\n{2,}/).filter(Boolean).map((para, i) => <p key={i}>{para}</p>)}
              </div>
              <hr className="lx-rule" style={{ margin: '2.6rem 0' }} />
              <p style={{ textAlign: 'center' }}>
                <span className="lx-eyebrow center">AUREVÉ · Timeless by Design</span>
              </p>
            </article>
          </Reveal>
          {more.length > 0 && (
            <div style={{ marginTop: 'clamp(3rem,6vw,4.5rem)' }}>
              <div className="lx-rail-head">
                <div><span className="lx-eyebrow">Continue Reading</span><h2>More from <em>the Atelier</em></h2></div>
                <Link className="lx-btn ghost sm" href="/journal">All Stories <ArrowRight size={15} /></Link>
              </div>
              <div className="fc-journal-grid">
                {more.map((p, i) => (
                  <Reveal key={p.slug} delay={i * 0.07}>
                    <article className="lx-journal-card">
                      <Link href={`/journal/${p.slug}`} className="media">
                        {p.image && <img src={p.image} alt={p.title} loading="lazy" />}
                      </Link>
                      <div className="jb">
                        <span className="badge badge-gold" style={{ alignSelf: 'flex-start' }}>{p.category}</span>
                        <h3><Link href={`/journal/${p.slug}`}>{p.title}</Link></h3>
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
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
