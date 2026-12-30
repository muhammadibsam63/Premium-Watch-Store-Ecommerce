import Link from 'next/link';
import { Fragment } from 'react';
import Hero from '@/components/Hero';
import ProductCard from '@/components/ProductCard';
import { Reveal, Counter, Magnetic } from '@/components/Motion';
import {
  ProductRow, RecentlyViewed, TrustSection, MaterialsSection, InstagramSection,
  NewsletterSection, MarqueeStrip, FinalCTA, SectionHead,
  SignatureEmerald, AutomaticShowcase, ChronographShowcase, EditorialCampaign,
} from '@/components/HomeSections';
import { getProducts, getCollections, getHeroSlides, getApprovedReviews, getSettings, getJournal, ratingMap, serialize } from '@/lib/data';
import { connectDB } from '@/lib/db';
import { Banner } from '@/lib/models';
import { HOMEPAGE_SECTIONS } from '@/lib/utils';
import { Star, ArrowRight, ArrowUpRight } from 'lucide-react';

export const dynamic = 'force-dynamic';

/* Display names per spec; slugs/hrefs always come from the real records. */
const DISPLAY_NAMES = {
  'emerald-royal': 'Emerald Royal',
  heritage: 'Heritage Classics',
  'chronograph-atelier': 'Chronograph Atelier',
  minimalist: 'Minimalist',
  'limited-editions': 'Limited Editions',
};
const COLLECTION_ORDER = ['emerald-royal', 'heritage', 'chronograph-atelier', 'minimalist', 'limited-editions'];

export default async function HomePage() {
  const settings = await getSettings();
  const hp = settings.homepage || {};
  /* Homepage Studio picks: explicit slug lists win, in the saved order;
     empty lists fall back to the Featured flags / collection sort order. */
  const featuredSlugs = Array.isArray(hp.featuredProductSlugs) ? hp.featuredProductSlugs : [];
  const collectionSlugs = Array.isArray(hp.featuredCollectionSlugs) ? hp.featuredCollectionSlugs : [];
  await connectDB();
  const [slides, collections, featuredRaw, bestsellers, newArrivals, limited, reviews, journal, promoBanners, signature, automatics, chronographs] = await Promise.all([
    getHeroSlides(), getCollections(),
    featuredSlugs.length
      ? getProducts({ slug: { $in: featuredSlugs } }, {}, 24)
      : getProducts({ featured: true }, { createdAt: -1 }, 4),
    getProducts({ bestseller: true }, { soldCount: -1 }, 4),
    getProducts({ newArrival: true }, { createdAt: -1 }, 4),
    getProducts({ limited: true }, { createdAt: -1 }, 4),
    getApprovedReviews(3), getJournal(3),
    Banner.find({ placement: 'promo', active: true }).sort({ sortOrder: 1 }).limit(3).lean().then(serialize),
    getProducts({ collectionSlug: 'emerald-royal' }, { featured: -1, createdAt: -1 }, 4),
    getProducts({ categorySlugs: 'automatic-watches' }, { featured: -1, soldCount: -1 }, 6),
    getProducts({ categorySlugs: 'chronograph' }, { featured: -1, createdAt: -1 }, 4),
  ]);
  const featured = featuredSlugs.length
    ? featuredSlugs.map((slug) => featuredRaw.find((x) => x.slug === slug)).filter(Boolean).slice(0, 4)
    : featuredRaw;
  const allSlugs = [...featured, ...bestsellers, ...newArrivals, ...limited, ...signature, ...automatics].map((p) => p.slug);
  const ratings = await ratingMap([...new Set(allSlugs)]);
  const instaImgs = [...new Set([...featured, ...bestsellers, ...newArrivals].map((p) => p.images?.[0]?.url).filter(Boolean))];
  const orderedCollections = collectionSlugs.length
    ? collectionSlugs.map((slug) => collections.find((c) => c.slug === slug)).filter(Boolean).slice(0, 5)
    : [...collections].sort(
      (a, b) => COLLECTION_ORDER.indexOf(a.slug) - COLLECTION_ORDER.indexOf(b.slug),
    ).slice(0, 5);
  /* Section visibility + order from Homepage Studio (flat booleans +
     sectionOrder in StoreSettings.homepage). */
  const knownSections = HOMEPAGE_SECTIONS.map(([k]) => k);
  const sectionOrder = [...(Array.isArray(hp.sectionOrder) ? hp.sectionOrder.filter((k) => knownSections.includes(k)) : []),
    ...knownSections.filter((k) => !(hp.sectionOrder || []).includes(k))];

  const sections = {
    collections: (
      <>{      orderedCollections.length > 0 && (
              <section className="section collections-section" id="collections">
                <div className="container-wide">
                  <SectionHead eyebrow="Collections" title="Composed in Emerald Royal" href="/collections" cta="All Collections" />
                  <div className="collection-grid">
                    {orderedCollections.map((c, i) => (
                      <Reveal key={c.slug} delay={i * 0.08} variant={i === 0 ? 'mask' : 'up'} className={`collection-cell cell-${i}`}>
                        <Link href={`/collections/${c.slug}`} className="collection-card">
                          {c.image && <img src={c.image} alt={DISPLAY_NAMES[c.slug] || c.name} loading="lazy" />}
                          <span className="cc-index">{String(i + 1).padStart(2, '0')}</span>
                          <div className="cc-body">
                            <span className="eyebrow">{c.tagline}</span>
                            <h3>{DISPLAY_NAMES[c.slug] || c.name}</h3>
                            {c.description && <p className="cc-desc">{c.description}</p>}
                            <span className="cc-cta">Discover <ArrowRight size={15} /></span>
                          </div>
                        </Link>
                      </Reveal>
                    ))}
                  </div>
                </div>
              </section>
            )}</>
    ),
    featured: (
      <>{      (
              <>
                <ProductRow title="Featured Timepieces" eyebrow="Signatures of the House" products={featured} ratings={ratings} href="/shop" stagger />
                <SignatureEmerald products={signature} ratings={ratings} />
              </>
            )}</>
    ),
    craftsmanship: (
      <>{      (
              <section className="section dark-section craft-section">
                <span className="ghost-word" aria-hidden="true">ATELIER</span>
                <div className="container-wide craft-layout">
                  <Reveal variant="mask" className="craft-media-wrap">
                    <div className="craft-media">
                      <img src="/images/skeleton.jpg" alt="AUREVÉ skeleton movement, finished by hand" loading="lazy" />
                      <img className="craft-media-inset" src="/images/goldDate.jpg" alt="Champagne gold AUREVÉ reference" loading="lazy" />
                      <span className="craft-frame" aria-hidden="true" />
                    </div>
                  </Reveal>
                  <Reveal delay={0.1} variant="right">
                    <span className="eyebrow" style={{ color: 'var(--gold-light)' }}>Craftsmanship</span>
                    <h2 className="craft-title">Finished by Hand.<br /><em>Inspected Twice.</em></h2>
                    <p className="muted craft-lead">
                      Every AUREVÉ reference passes through the hands of our watchmakers — dial lacquered,
                      hands set, movement regulated, case polished — then inspected again before it is
                      sealed for its owner.
                    </p>
                    <ul className="feature-list">
                      <li>
                        <span className="fi"><i className="fa-solid fa-gem" aria-hidden="true" /></span>
                        <div><strong>Sapphire &amp; Hand Finishing</strong><p className="muted small">Mirror-polished bevels and anti-reflective sapphire on every reference.</p></div>
                      </li>
                      <li>
                        <span className="fi"><i className="fa-solid fa-gears" aria-hidden="true" /></span>
                        <div><strong>Regulated Movements</strong><p className="muted small">Automatic calibres timed in five positions before casing.</p></div>
                      </li>
                      <li>
                        <span className="fi"><i className="fa-solid fa-certificate" aria-hidden="true" /></span>
                        <div><strong>Numbered Limited Editions</strong><p className="muted small">Small runs, individually numbered. When a reference closes, it does not return.</p></div>
                      </li>
                    </ul>
                    <div className="craft-stats">
                      <div><Counter value={5} /><span>Regulation Positions</span></div>
                      <div><Counter value={2} suffix="-Year" /><span>International Warranty</span></div>
                      <div><Counter value={14} suffix="-Day" /><span>Returns &amp; Exchanges</span></div>
                    </div>
                    <Magnetic><Link className="btn btn-gold" href="/craftsmanship">Inside the Atelier <ArrowRight size={15} /></Link></Magnetic>
                  </Reveal>
                </div>
              </section>
            )}</>
    ),
    bestsellers: (
      <>{      (
              <>
                <ProductRow title="Best Sellers" eyebrow="Most Desired" products={bestsellers} ratings={ratings} href="/shop?best=1" tone="sand" />
                <AutomaticShowcase products={automatics} ratings={ratings} />
              </>
            )}</>
    ),
    buildYourWatch: (
      <>{      (
              <section className="section build-section">
                <div className="container-wide build-layout">
                  <Reveal variant="left">
                    <span className="eyebrow">Build Your Watch</span>
                    <h2 className="build-title">Your Watch,<br /><em>Composed by You</em></h2>
                    <p className="muted build-lead">
                      Choose the model, case, dial, strap and movement. Watch the price compose itself
                      in real time — then our atelier builds your configuration to order.
                    </p>
                    <ol className="build-steps">
                      {[
                        ['Choose', 'Model, case and finish'],
                        ['Compose', 'Dial, hands and strap'],
                        ['Regulate', 'Movement, timed by hand'],
                        ['Seal', 'Inspected, numbered, delivered'],
                      ].map(([t, d], i) => (
                        <li key={t}>
                          <span className="build-step-num">{String(i + 1).padStart(2, '0')}</span>
                          <div><strong>{t}</strong><span>{d}</span></div>
                        </li>
                      ))}
                    </ol>
                    <div className="flex gap wrap build-badges">
                      {['11 Steps', 'Live Pricing', 'Save & Resume', 'Built to Order'].map((t) => <span key={t} className="badge badge-gold">{t}</span>)}
                    </div>
                    <Magnetic><Link className="btn btn-gold btn-lg" href="/build-your-watch">Start Building <ArrowUpRight size={16} /></Link></Magnetic>
                  </Reveal>
                  <Reveal delay={0.1} variant="mask" className="build-media-wrap">
                    <div className="build-media">
                      <img src="/images/creamChrono.jpg" alt="Custom AUREVÉ chronograph, composed to order" loading="lazy" />
                      <span className="build-media-card">
                        <span className="eyebrow">Atelier Commission</span>
                        <strong>One of one — yours.</strong>
                      </span>
                    </div>
                  </Reveal>
                </div>
              </section>
            )}</>
    ),
    newArrivals: (
      <>{      (
              <>
                <ProductRow title="New Arrivals" eyebrow="Fresh From the Atelier" products={newArrivals} ratings={ratings} href="/shop?new=1" stagger />
                <ChronographShowcase products={chronographs} />
              </>
            )}</>
    ),
    materials: (
      <>{      <MaterialsSection />}</>
    ),
    limited: (
      <>{      limited.length > 0 && (
              <section className="section dark-section limited-section">
                <span className="ghost-word ghost-word-right" aria-hidden="true">LIMITED</span>
                <div className="container-wide">
                  <SectionHead eyebrow="Limited Editions" title="Numbered. Finite. Yours." href="/collections/limited-editions" cta="View Limited" dark />
                  <div className="grid-4">
                    {limited.slice(0, 4).map((p, i) => (
                      <Reveal key={p.slug} delay={i * 0.09}><ProductCard product={p} rating={ratings[p.slug]} /></Reveal>
                    ))}
                  </div>
                </div>
              </section>
            )}</>
    ),
    journal: (
      <>{      journal.length > 0 && (
              <section className="section journal-section">
                <div className="container-wide">
                  <SectionHead eyebrow="The Journal" title="Notes From the Atelier" href="/journal" cta="All Stories" />
                  <div className="journal-grid">
                    {journal.map((post, i) => (
                      <Reveal key={post.slug} delay={i * 0.09} className={i === 0 ? 'journal-cell-lead' : ''}>
                        <Link href={`/journal/${post.slug}`} className="journal-card-home">
                          {post.image && <span className="journal-media"><img src={post.image} alt={post.title} loading="lazy" /></span>}
                          <span className="journal-body">
                            <span className="eyebrow">{post.category || 'Journal'}</span>
                            <strong>{post.title}</strong>
                            {post.excerpt && <span className="journal-excerpt">{post.excerpt}</span>}
                            <span className="cc-cta">Read the Story <ArrowRight size={14} /></span>
                          </span>
                        </Link>
                      </Reveal>
                    ))}
                  </div>
                </div>
              </section>
            )}</>
    ),
    story: (
      <>{      (
              <section className="section heritage-section">
                <div className="container-wide heritage-layout">
                  <Reveal variant="mask" className="heritage-media-wrap">
                    <div className="heritage-media">
                      <img src="/images/pocket.jpg" alt="Heritage pocket watch — classical forms, modern hearts" loading="lazy" />
                      <img className="heritage-media-inset" src="/images/tanRock.jpg" alt="AUREVÉ field watch in natural light" loading="lazy" />
                    </div>
                  </Reveal>
                  <Reveal delay={0.1} variant="right">
                    <span className="eyebrow">Heritage · Our Story</span>
                    <p className="heritage-quote">
                      “A watch is not an accessory. It is a companion measured in <em>decades</em>.”
                    </p>
                    <p className="muted">
                      AUREVÉ began with a single conviction: deep emerald and champagne gold, composed
                      with restraint, could carry a lifetime. Classical forms, modern hearts — timeless
                      by design is not our slogan, it is our specification.
                    </p>
                    <div className="heritage-principles">
                      {['Restraint over ornament', 'Materials that age gracefully', 'Small runs, honestly numbered'].map((t) => (
                        <span key={t}><i aria-hidden="true" />{t}</span>
                      ))}
                    </div>
                    <Magnetic><Link className="btn btn-ghost" href="/our-story">Read Our Story <ArrowRight size={15} /></Link></Magnetic>
                  </Reveal>
                </div>
              </section>
            )}</>
    ),
    trust: (
      <>{      <TrustSection />}</>
    ),
    reviews: (
      <>{      (
              <section className="section reviews-section tone-sand">
                <div className="container-wide">
                  <SectionHead eyebrow="Client Voices" title="From Verified Owners" align="center" />
                  {reviews.length ? (
                    <div className="grid-3">
                      {reviews.map((r, i) => (
                        <Reveal key={r._id} delay={i * 0.09}>
                          <figure className="review-card">
                            <span className="review-mark" aria-hidden="true">“</span>
                            <span className="stars" aria-label={`Rated ${r.rating} of 5`}>
                              {Array.from({ length: 5 }).map((_, n) => (
                                <Star key={n} size={14} fill={n < r.rating ? 'currentColor' : 'none'} />
                              ))}
                            </span>
                            {r.title && <h3>{r.title}</h3>}
                            <blockquote>{r.body}</blockquote>
                            <figcaption>
                              <strong>{r.authorName}</strong>
                              {r.verifiedPurchase && <span className="badge badge-green">Verified Purchase</span>}
                            </figcaption>
                          </figure>
                        </Reveal>
                      ))}
                    </div>
                  ) : (
                    <Reveal>
                      <div className="empty card reviews-empty">
                        <Star size={32} aria-hidden="true" />
                        <h3>The first reviews are being written</h3>
                        <p>Only verified owner reviews appear here — no fabricated praise, ever. Own an AUREVÉ? Share your experience from the product page.</p>
                        <Link className="btn btn-ghost" href="/shop">Explore the Collection</Link>
                      </div>
                    </Reveal>
                  )}
                </div>
              </section>
            )}</>
    ),
    instagram: (
      <>{      instaImgs.length >= 3 && <InstagramSection images={instaImgs} />}</>
    ),
    recentlyViewed: (
      <>{      <RecentlyViewed ratings={ratings} />}</>
    ),
    newsletter: (
      <>{      <><EditorialCampaign /><NewsletterSection /></>}</>
    ),
  };

  return (
    <>
      <Hero slides={slides} />
      <MarqueeStrip />

      {promoBanners.length > 0 && (
        <section className="section" aria-label="Promotions" style={{ paddingTop: 0 }}>
          <div className="container-wide" style={{ display: 'grid', gap: 16 }}>
            {promoBanners.map((b) => (
              <Link key={b._id} href={b.ctaHref || '/shop'} style={{ display: 'block', position: 'relative', overflow: 'hidden', borderRadius: 18 }}>
                {b.image && <img src={b.image} alt={b.title || ''} loading="lazy" style={{ width: '100%', maxHeight: 340, objectFit: 'cover', display: 'block' }} />}
                {(b.title || b.subtitle) && (
                  <span style={{ position: 'absolute', left: 24, bottom: 20, color: '#EAE2D3', textShadow: '0 2px 18px rgba(0,0,0,.55)' }}>
                    {b.title && <strong style={{ display: 'block', fontSize: '1.6rem' }}>{b.title}</strong>}
                    {b.subtitle && <span>{b.subtitle}</span>}
                    {b.ctaLabel && <span style={{ display: 'block', marginTop: 6, letterSpacing: 2, fontSize: 12, textTransform: 'uppercase' }}>{b.ctaLabel} →</span>}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}
      {sectionOrder.map((key) => (hp[key] !== false
        ? <Fragment key={key}>{sections[key]}</Fragment>
        : null))}
      <FinalCTA />
    </>
  );
}
