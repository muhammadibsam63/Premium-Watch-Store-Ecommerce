import Link from 'next/link';
import { Fragment } from 'react';
import Hero from '@/components/Hero';
import { Reveal, Counter, Magnetic } from '@/components/Motion';
import {
  ProductRow, RecentlyViewed, TrustSection, MaterialsSection, InstagramSection,
  MarqueeStrip, SectionHead,
  SignatureEmerald, AutomaticShowcase, ChronographShowcase,
  SignatureCollections, FeaturedCollections, ComposingPromo, CompareShowcase, HouseChapter, FinalCta,
} from '@/components/HomeSections';
import { getProducts, getCollections, getHeroSlides, getFeaturedTestimonials, getSettings, getJournal, ratingMap, serialize } from '@/lib/data';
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
    getProducts({ bestseller: true }, { soldCount: -1 }, 8),
    getProducts({ newArrival: true }, { createdAt: -1 }, 7),
    getProducts({ limited: true }, { createdAt: -1 }, 4),
    getFeaturedTestimonials(3), getJournal(3),
    Banner.find({ placement: 'promo', active: true }).sort({ sortOrder: 1 }).limit(3).lean().then(serialize),
    getProducts({ collectionSlug: 'emerald-royal' }, { featured: -1, createdAt: -1 }, 4),
    getProducts({ categorySlugs: 'automatic-watches' }, { featured: -1, soldCount: -1 }, 6),
    getProducts({ categorySlugs: 'chronograph' }, { featured: -1, createdAt: -1 }, 4),
  ]);
  const featured = featuredSlugs.length
    ? featuredSlugs.map((slug) => featuredRaw.find((x) => x.slug === slug)).filter(Boolean).slice(0, 4)
    : featuredRaw;
  const signatureWatches = [...bestsellers];
  for (const p of [...featured, ...signature, ...newArrivals]) {
    if (signatureWatches.length >= 8) break;
    if (!signatureWatches.some((x) => x.slug === p.slug)) signatureWatches.push(p);
  }
  const comparePool = [];
  for (const p of [...signatureWatches, ...featured, ...chronographs, ...automatics, ...newArrivals, ...limited]) {
    if (comparePool.length >= 12) break;
    if (!comparePool.some((x) => x.slug === p.slug)) comparePool.push(p);
  }
  const allSlugs = [...featured, ...signatureWatches, ...newArrivals, ...limited, ...signature, ...automatics, ...comparePool].map((p) => p.slug);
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
  const savedOrder = Array.isArray(hp.sectionOrder) ? hp.sectionOrder.filter((k) => knownSections.includes(k)) : [];
  const sectionOrder = [...savedOrder];
  for (const key of knownSections) {
    if (sectionOrder.includes(key)) continue;
    const prev = knownSections.slice(0, knownSections.indexOf(key)).reverse()
      .find((k) => sectionOrder.includes(k));
    sectionOrder.splice(prev ? sectionOrder.indexOf(prev) + 1 : 0, 0, key);
  }

  const sections = {
    collections: (
      <>
        <SignatureCollections collections={collections} />
        <FeaturedCollections
          collections={orderedCollections}
          startIndex={collections.filter((c) => ['emerald-royal', 'limited-editions', 'chronograph-atelier', 'nocturne', 'sovereign-series'].includes(c.slug)).length + 1}
        />
      </>
    ),
    featured: (
      <>{      (
              <>
                <ProductRow title="Featured Timepieces" eyebrow="Signatures of the House" lead="The references that define the house — emerald, champagne gold and restraint, composed to be kept." products={featured} ratings={ratings} href="/shop" stagger variant="editorial" />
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
                    <div className="craft-media" data-parallax="0.08">
                      <img src="/images/skeleton.jpg" alt="AUREVÉ skeleton reference, finished by hand" loading="lazy" />
                      <img className="craft-media-inset" src="/images/goldDate.jpg" alt="Champagne gold AUREVÉ reference" loading="lazy" />
                      <span className="craft-frame" aria-hidden="true" />
                    </div>
                  </Reveal>
                  <Reveal delay={0.1} variant="right">
                    <span className="eyebrow" style={{ color: 'var(--gold-light)' }}>Craftsmanship — The Atelier</span>
                    <h2 className="craft-title">Finished by Hand.<br /><em>Inspected Twice.</em></h2>
                    <p className="muted craft-lead">
                      Every AUREVÉ reference is finished by hand and inspected again before it is
                      sealed for its owner — sapphire crystal over the dial, movement regulated,
                      case polished to a quiet mirror.
                    </p>
                    <ol className="feature-list craft-chapters">
                      <li>
                        <span className="craft-chapter-num" aria-hidden="true">01</span>
                        <span className="fi"><i className="fa-solid fa-gem" aria-hidden="true" /></span>
                        <div><strong>CRAFTED FOR TIME</strong><p className="muted small">Sapphire crystal on every reference, cases finished by hand — composed to be kept for decades.</p></div>
                      </li>
                      <li>
                        <span className="craft-chapter-num" aria-hidden="true">02</span>
                        <span className="fi"><i className="fa-solid fa-gears" aria-hidden="true" /></span>
                        <div><strong>ART OF MOVEMENT</strong><p className="muted small">Automatic and manual calibres regulated and inspected before casing.</p></div>
                      </li>
                      <li>
                        <span className="craft-chapter-num" aria-hidden="true">03</span>
                        <span className="fi"><i className="fa-solid fa-certificate" aria-hidden="true" /></span>
                        <div><strong>DETAIL IS EVERYTHING</strong><p className="muted small">Inspected twice, sealed for one owner. Limited editions are small runs, individually numbered — when a reference closes, it does not return.</p></div>
                      </li>
                    </ol>
                    <div className="craft-stats">
                      <div><Counter value={300} suffix="m" /><span>Maximum Water Resistance</span></div>
                      <div><Counter value={2} suffix="-Year" /><span>Warranty</span></div>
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
                <ProductRow title="Signature Watches" eyebrow="Best Sellers · Most Desired" lead="Our most desired references, ranked by the owners who chose them." products={signatureWatches} ratings={ratings} href="/shop?best=1" tone="sand" limit={8} variant="signature" />
                <AutomaticShowcase products={automatics} ratings={ratings} />
              </>
            )}</>
    ),
    compare: (
      <CompareShowcase products={comparePool} ratings={ratings} />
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
                    <div className="build-media" data-parallax="0.06">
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
                <ProductRow title="NEW ARRIVALS" eyebrow="Fresh From the Atelier" lead="Discover the latest expressions of timeless craftsmanship." products={newArrivals} ratings={ratings} href="/shop?new=1" limit={7} variant="arrivals" cta="VIEW ALL" />
                <ChronographShowcase products={chronographs} />
              </>
            )}</>
    ),
    materials: (
      <>{      <MaterialsSection />}</>
    ),
    limited: (
      <>{      limited.length > 0 && (
              <div className="limited-wrap">
                <span className="ghost-word ghost-word-right" aria-hidden="true">LIMITED</span>
                <ProductRow title="Numbered. Finite. Yours." eyebrow="Limited Editions" lead="Small runs, individually numbered. When a reference closes, it does not return." products={limited} ratings={ratings} href="/collections/limited-editions" cta="View Limited" tone="dark" limit={4} variant="limited" />
              </div>
            )}</>
    ),
    journal: (
      <>{      journal.length > 0 && (
              <section className="section journal-section">
                <div className="container-wide">
                  <SectionHead eyebrow="The Journal" title="Notes From the Atelier" href="/journal" cta="All Stories" index="07" />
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
                    <div className="heritage-media" data-parallax="0.08">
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
                  <SectionHead eyebrow="Client Voices" title="From Verified Owners" align="center" index="08" />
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
                              {r.productSlug && (
                                <Link className="review-product" href={`/product/${r.productSlug}`}>
                                  {r.productSlug.replace(/-/g, ' ')}
                                </Link>
                              )}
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
                        <p>Only genuine owner reviews that have been approved and featured by the atelier appear here — no fabricated praise, ever. Own an AUREVÉ? Share your experience from the product page.</p>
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
  };

  return (
    <>
      <Hero slides={slides} />
      {/* Tonal transition out of the hero: forest ground easing toward
          the ivory chapters, labelled toward the Automatic showcase.
          Section order itself stays Homepage-Studio controlled. */}
      <div className="hero-automatic-divider">
        <div className="container-wide hero-automatic-divider-inner">
          <span className="hero-automatic-label">Automatic — Wound by Your Wrist</span>
          <span className="hero-automatic-rule" aria-hidden="true" />
          <span className="hero-automatic-est">EST. IN EMERALD</span>
          <Link className="hero-automatic-link" href="#automatic">Discover <ArrowRight size={14} /></Link>
        </div>
      </div>
      <MarqueeStrip />
      <HouseChapter />
      <ComposingPromo />

      {promoBanners.length > 0 && (
        <section className="section promo-band" aria-label="Promotions">
          <div className="container-wide promo-band-grid">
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
      <FinalCta />
    </>
  );
}
