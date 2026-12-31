'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck, Truck, RotateCcw, Award, Gem, Cog, Layers, Droplets,
  Instagram, ArrowRight, ArrowUpRight, X, Watch, Scale, Plus,
} from 'lucide-react';
import ProductCard, { readCompare, writeCompare, toggleCompare, compareSnapshot, COMPARE_EVENT } from './ProductCard';
import { fmtPKR, productPrice } from '@/lib/utils';
import { Reveal, Magnetic, Stagger } from './Motion';
import { api, useStore } from './StoreProvider';
import { curatedCollectionImage } from '@/lib/collectionImages';

export function SectionHead({ eyebrow, title, lead, href, cta = 'View All', dark = false, align = 'split', index }) {
  return (
    <Reveal>
      <div className={`section-head ${align === 'center' ? 'section-head-center' : ''}`}>
        <div className="section-head-copy">
          <span className="eyebrow" style={dark ? { color: 'var(--gold-light)' } : undefined}>
            {index && <span className="section-index" aria-hidden="true">{index}</span>}
            {eyebrow}
          </span>
          <h2>{title}</h2>
          {lead && <p className="section-lead">{lead}</p>}
        </div>
        {href && align !== 'center' && (href.startsWith('http') ? (
          <a className={`btn section-view-all ${dark ? 'btn-light' : 'btn-ghost'}`} href={href} target="_blank" rel="noreferrer"><span>{cta}</span> <ArrowRight size={15} /></a>
        ) : (
          <Link className={`btn section-view-all ${dark ? 'btn-light' : 'btn-ghost'}`} href={href}><span>{cta}</span> <ArrowRight size={15} /></Link>
        ))}
      </div>
    </Reveal>
  );
}

/* ── Product showcase grid (V6) ──────────────────────────────────────
   Every homepage product showcase is an elegant responsive grid —
   no horizontal-scrolling rails anywhere. Variants alternate the
   editorial composition so no two showcases read identically:
     editorial  Featured: offset columns on ivory
     signature  Signature Watches: numbered 4-col on sand
     arrivals   New Arrivals: lead piece spans two columns
     limited    Limited: dark ground
     compact    Recently Viewed: quiet sand
   GSAP stagger reveal via lib/motion (reduced-motion safe, cleaned
   up on unmount / client navigation). */
const VARIANT_INDEX = { editorial: '01', signature: '02', arrivals: '03', limited: '04', compact: '05', automatic: '06' };

/* Featured magazine spread: the lead reference gets an asymmetric
   editorial panel (photograph + real spec ledger), the remaining
   references sit in a clean 3-column row beneath it. Every value is
   read from the catalogue record; nothing is invented. */
function FeaturedSpread({ product, rating }) {
  const p = product;
  const specs = [
    ['Case', [p.caseSize, p.caseMaterial].filter(Boolean).join(' · ')],
    ['Movement', p.movement],
    ['Dial', p.dialColor],
    ['Strap', [p.strapColor, p.strapMaterial].filter(Boolean).join(' ')],
    ['Availability', p.stock <= 0 ? 'Out of stock' : p.stock <= 3 ? `Only ${p.stock} left` : 'In stock'],
  ].filter(([, v]) => v);
  return (
    <Reveal variant="mask" className="featured-spread-wrap">
      <article className="featured-spread">
        <Link href={`/product/${p.slug}`} className="featured-spread-media" aria-label={`View ${p.name}`} data-parallax="0.08">
          {p.images?.[0]?.url && <img src={p.images[0].url} alt={p.images[0].alt || p.name} loading="lazy" />}
          <span className="featured-spread-index" aria-hidden="true">N° 01</span>
        </Link>
        <div className="featured-spread-body">
          <span className="eyebrow">{(p.collectionSlug || 'AUREVÉ').replace(/-/g, ' ')}</span>
          <h3><Link href={`/product/${p.slug}`}>{p.name}</Link></h3>
          {p.description && <p className="featured-spread-desc">{p.description}</p>}
          {rating?.count > 0 && (
            <p className="featured-spread-rating">{rating.avg} ★ from {rating.count} approved review{rating.count === 1 ? '' : 's'}</p>
          )}
          <dl className="featured-spread-specs">
            {specs.map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
          <div className="featured-spread-foot">
            <span className="featured-spread-price">{fmtPKR(productPrice(p))}</span>
            <Magnetic>
              <Link className="btn btn-gold" href={`/product/${p.slug}`}>View Details <ArrowRight size={15} /></Link>
            </Magnetic>
          </div>
        </div>
      </article>
    </Reveal>
  );
}

export function ProductRow({
  title, eyebrow, lead, products, ratings = {}, href = '/shop',
  tone = 'ivory', stagger = false, limit = 4, variant = 'editorial', cta,
}) {
  if (!products?.length) return null;
  const dark = tone === 'dark';
  const items = products.slice(0, limit);
  const isEditorial = variant === 'editorial' && items.length > 1;
  const gridItems = isEditorial ? items.slice(1) : items;
  return (
    <section className={`section product-row showcase showcase-${variant} ${dark ? 'dark-section' : ''} ${tone === 'sand' ? 'tone-sand' : ''}`}>
      <div className="container-wide">
        <SectionHead eyebrow={eyebrow} title={title} lead={lead} href={href} cta={cta} dark={dark} index={VARIANT_INDEX[variant]} />
        {isEditorial && <FeaturedSpread product={items[0]} rating={ratings[items[0].slug]} />}
        <Stagger className={`showcase-grid showcase-grid-${variant} ${stagger && !isEditorial ? 'showcase-offset' : ''}`} stagger={0.09}>
          {gridItems.map((p, i) => (
            <div key={p.slug} className={`showcase-cell ${variant === 'arrivals' && i === 0 ? 'showcase-cell-lead' : ''}`}>
              <ProductCard product={p} rating={ratings[p.slug]} />
            </div>
          ))}
          {variant === 'signature' && (
            <div className="showcase-cell showcase-tile-cell">
              <Link href={href} className="showcase-tile">
                <span className="eyebrow">Signature Watches</span>
                <strong>View All Best Sellers</strong>
                <span className="showcase-tile-cta">Explore the Collection <ArrowRight size={15} /></span>
              </Link>
            </div>
          )}
        </Stagger>
      </div>
    </section>
  );
}

export function RecentlyViewed({ ratings = {} }) {
  const [products, setProducts] = useState([]);
  useEffect(() => {
    try {
      const slugs = JSON.parse(localStorage.getItem('aureve_recent') || '[]');
      if (!slugs.length) return;
      api('/api/products').then((d) => {
        const map = Object.fromEntries((d.products || []).map((p) => [p.slug, p]));
        setProducts(slugs.map((s) => map[s]).filter(Boolean).slice(0, 4));
      }).catch(() => {});
    } catch {}
  }, []);
  if (!products.length) return null;
  return <ProductRow title="Recently Viewed" eyebrow="Continue Exploring" products={products} ratings={ratings} tone="sand" variant="compact" />;
}

export function MarqueeStrip() {
  const words = ['TIMELESS BY DESIGN', 'EMERALD ROYAL', 'PRECISION ENGINEERING', 'EXCLUSIVE EDITIONS', 'SWISS-INSPIRED CRAFTSMANSHIP', 'SAPPHIRE CRYSTAL', 'HAND FINISHED'];
  const row = [...words, ...words];
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {[0, 1].map((half) => (
          <span className="marquee-half" key={half}>
            {row.map((w, i) => (
              <span className="marquee-item" key={`${half}-${i}`}>{w}<i /></span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

export function TrustSection() {
  const items = [
    [Truck, 'Insured Delivery', 'Complimentary insured shipping on orders above PKR 300,000, nationwide.'],
    [Award, '2-Year Warranty', 'Every AUREVÉ movement is covered by an international warranty.'],
    [RotateCcw, '14-Day Returns', 'Unworn pieces may be returned or exchanged within 14 days.'],
    [ShieldCheck, 'Secure & COD', 'Cash on Delivery across Pakistan, with tracking at every step.'],
  ];
  return (
    <section className="section why-section">
      <div className="container-wide">
        <SectionHead eyebrow="Service Promise" title="Composed to Be Kept" lead="Warranty, insured delivery, honest Cash on Delivery and 14-day returns — stated plainly, honoured exactly." align="center" />
        <div className="trust-grid">
          {items.map(([Icon, t, d], i) => (
            <Reveal key={t} delay={i * 0.08}>
              <div className="trust-card">
                <span className="trust-num">{String(i + 1).padStart(2, '0')}</span>
                <div className="fi"><Icon size={23} /></div>
                <h3>{t}</h3>
                <p className="muted small">{d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export function MaterialsSection() {
  /* The Art of Watchmaking — every claim traces to catalogue data:
     sapphire crystal (glass spec on all references), hand finishing
     (product story), 300m diver rating (Abyss Diver), steel/titanium cases. */
  const items = [
    [Cog, 'Precision', 'Movements are regulated and inspected before casing, so the watch that reaches your wrist keeps time the way the atelier intended.'],
    [Watch, 'The Movement', 'Automatic, manual and chronograph calibres across the collection — chosen per reference, never as an afterthought.'],
    [Layers, 'Materials', 'Stainless steel and titanium cases, leather and mesh straps, champagne gold-tone finishes — selected for how gracefully they age.'],
    [Gem, 'Finishing', 'Sapphire crystal over every dial and cases finished by hand, then inspected again before a reference is sealed for its owner.'],
    [Droplets, 'Design & Sealing', 'From dress-watch splash resistance to the 300m Abyss Diver, each reference is sealed to its stated water-resistance rating.'],
  ];
  return (
    <section className="section dark-section materials-section">
      <div className="container-wide">
        <div className="materials-layout">
          <Reveal variant="left">
            <div className="materials-intro">
              <span className="eyebrow" style={{ color: 'var(--gold-light)' }}>The Art of Watchmaking</span>
              <h2>Chosen for<br />How They Age</h2>
              <p className="muted">Watchmaking at AUREVÉ is not a specification sheet — it is a promise about the next thirty years. Precision, movement, materials, finishing and design each earn their place.</p>
              <Link className="btn btn-light" href="/craftsmanship">Inside the Atelier <ArrowRight size={15} /></Link>
            </div>
          </Reveal>
          <div className="material-list">
            {items.map(([Icon, t, d], i) => (
              <Reveal key={t} delay={i * 0.08} variant="right">
                <div className="material-row">
                  <span className="material-idx">{String(i + 1).padStart(2, '0')}</span>
                  <span className="material-icon"><Icon size={22} /></span>
                  <div>
                    <h3>{t}</h3>
                    <p className="muted small">{d}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function InstagramSection({ images }) {
  if (!images?.length) return null;
  return (
    <section className="section insta-section">
      <div className="container-wide">
        <SectionHead eyebrow="On Instagram" title="@muhammad_ibsam_09" href="https://www.instagram.com/muhammad_ibsam_09/" cta="Follow" />
        <div className="insta-grid">
          {images.slice(0, 6).map((src, i) => (
            <Reveal key={`${src}-${i}`} delay={i * 0.06} variant="scale">
              <a href="https://www.instagram.com/muhammad_ibsam_09/" target="_blank" rel="noreferrer" aria-label="AUREVÉ on Instagram">
                <img src={src} alt="AUREVÉ timepiece" loading="lazy" />
                <span className="insta-veil"><Instagram size={20} /></span>
              </a>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}


/* ── Signature Emerald showcase: dark editorial split, real Emerald Royal
      collection pieces listed beside the hero reference. ── */
export function SignatureEmerald({ products, ratings = {} }) {
  if (!products?.length) return null;
  const leadIdx = Math.max(0, products.findIndex((p) => /emerald/i.test(p.dialColor || '') || /emerald/i.test(p.name)));
  const lead = products[leadIdx];
  const rest = products.filter((_, i) => i !== leadIdx);
  return (
    <section className="section dark-section signature-section">
      <span className="ghost-word" aria-hidden="true">SIGNATURE</span>
      <div className="container-wide signature-layout">
        <Reveal variant="mask" className="signature-media-wrap">
          <Link href={`/product/${lead.slug}`} className="signature-media">
            <img src={lead.images?.[0]?.url} alt={lead.name} loading="lazy" />
            <span className="signature-media-tag">
              <span className="eyebrow">Signature Emerald</span>
              <strong>{lead.name}</strong>
              <span>{fmtPKR(productPrice(lead))}</span>
            </span>
          </Link>
        </Reveal>
        <div className="signature-body">
          <Reveal variant="right">
            <span className="eyebrow" style={{ color: 'var(--gold-light)' }}>Signature Emerald</span>
            <h2>Deep Emerald,<br /><em>Champagne Gold</em></h2>
            <p className="muted">
              The house signature: emerald dials in deep forest tones, champagne
              indices, and cases finished by hand to be kept for decades.
            </p>
          </Reveal>
          <ul className="signature-list">
            {rest.slice(0, 3).map((p, i) => (
              <Reveal key={p.slug} delay={i * 0.08} variant="right">
                <li>
                  <Link href={`/product/${p.slug}`}>
                    <img src={p.images?.[0]?.url} alt={p.name} loading="lazy" />
                    <span className="signature-list-body">
                      <strong>{p.name}</strong>
                      <span>{[p.caseSize, p.movement, p.stock <= 0 ? 'Out of stock' : p.stock <= 3 ? `Only ${p.stock} left` : 'In stock'].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="signature-list-price">{fmtPKR(productPrice(p))}</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </li>
              </Reveal>
            ))}
          </ul>
          <Reveal delay={0.15}>
            <Magnetic><Link className="btn btn-gold" href="/collections/emerald-royal">Explore Emerald Royal <ArrowRight size={15} /></Link></Magnetic>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ── Automatic showcase: editorial 1 large + 2 supporting ──────────
   Root cause of the old dead space: a sticky intro column (~360px)
   sat beside a 3-col × 2-row grid (~1,110px at 1440px), leaving
   ~750px of empty sand under the intro, and any count under six
   left blank cells in row two. Fix: the intro becomes a full-width
   header row and exactly three genuine automatics render — one
   large lead, two supporting. Column ratio (1.28fr/1fr/1fr) and
   media ratios (lead 1.18/1, supporting 4/4.35) are chosen so all
   three media frames land at the same height (474px vs 475px at a
   1480px container), so no card leaves a void beneath it. The full
   automatic catalogue stays one tap away via All Automatic. ── */
export function AutomaticShowcase({ products, ratings = {} }) {
  if (!products?.length) return null;
  const items = products.slice(0, 3);
  return (
    <section className="section automatic-section showcase showcase-automatic" id="automatic">
      <div className="container-wide">
        <div className="automatic-head">
          <Reveal variant="left">
            <span className="eyebrow">Automatic Movements</span>
            <h2>Wound by <em>Your Wrist</em></h2>
          </Reveal>
          <Reveal variant="right" className="automatic-head-side">
            <p className="section-lead">
              Self-winding calibres, regulated and inspected before casing —
              no battery, no compromise. Each reference below is a genuine
              automatic from the current catalogue.
            </p>
            <Magnetic>
              <Link className="btn btn-ghost section-view-all" href="/categories/automatic-watches">
                <span>All Automatic</span> <ArrowRight size={15} />
              </Link>
            </Magnetic>
          </Reveal>
        </div>
        <Stagger className={`automatic-editorial automatic-count-${items.length}`} stagger={0.09}>
          {items.map((p, i) => (
            <div key={p.slug} className={`showcase-cell automatic-cell ${i === 0 ? 'automatic-cell-lead' : ''}`}>
              <span className="automatic-index" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <ProductCard product={p} rating={ratings[p.slug]} />
            </div>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

/* ── Chronograph showcase: numbered instrument rows on forest. ── */
export function ChronographShowcase({ products }) {
  if (!products?.length) return null;
  return (
    <section className="section dark-section chrono-section">
      <div className="container-wide">
        <SectionHead eyebrow="Chronograph Atelier" title="Measured in Moments" href="/categories/chronograph" cta="All Chronographs" dark />
        <ol className="chrono-rows">
          {products.slice(0, 4).map((p, i) => (
            <Reveal key={p.slug} delay={i * 0.07}>
              <li>
                <Link href={`/product/${p.slug}`} className="chrono-row">
                  <span className="chrono-idx">{String(i + 1).padStart(2, '0')}</span>
                  <img src={p.images?.[0]?.url} alt={p.name} loading="lazy" />
                  <span className="chrono-body">
                    <strong>{p.name}</strong>
                    <span>{[p.movement, p.caseSize, p.waterResistance && `${p.waterResistance} water resistance`].filter(Boolean).join(' · ')}</span>
                    <span className={`chrono-stock ${p.stock <= 0 ? 'out' : p.stock <= 3 ? 'low' : ''}`}>
                      {p.stock <= 0 ? 'Out of stock' : p.stock <= 3 ? `Only ${p.stock} left` : 'In stock'}
                    </span>
                  </span>
                  <span className="chrono-price">{fmtPKR(productPrice(p))}</span>
                  <span className="chrono-cta">Discover <ArrowRight size={15} /></span>
                </Link>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}


/* ── Signature Collections — asymmetric editorial ────────────────────────
   The four signature compositions. Records come from the database; when a
   collection record is not present yet the card still renders with its
   editorial photography and links to the collections index instead of a
   dead slug (graceful absence). */
const SIGNATURE_COLLECTIONS = [
  {
    slug: 'emerald-royal', name: 'Emerald Royal', tagline: 'The signature of the house',
    image: '/images/hero-emerald.webp',
    desc: 'Deep emerald tones, champagne gold details and sculpted cases — the definitive AUREVÉ expression.',
  },
  {
    slug: 'limited-editions', name: 'Skeleton Royale', tagline: 'Mechanics, refined',
    image: '/images/gilt-skeleton-chronograph-43.jpg',
    desc: 'Skeletonised movements in numbered small runs — when a reference closes, it does not return.',
  },
  {
    slug: 'chronograph-atelier', name: 'Chronograph Atelier', tagline: 'Measured in moments',
    image: '/images/chronoBlue.jpg',
    desc: 'Precision chronographs with layered dials and instrument-grade finishing.',
  },
  {
    slug: 'nocturne', name: 'Nocturne Collection', tagline: 'Composed after dark',
    image: '/images/obsidian-skeleton-chronograph.jpg',
    desc: 'Nocturne black dials and quiet steel — references drawn for the hours after midnight.',
  },
  {
    slug: 'sovereign-series', name: 'Sovereign Series', tagline: 'Champagne authority',
    image: '/images/goldDate.jpg',
    desc: 'Champagne gold-tone cases and sovereign proportions, finished by hand in small runs.',
  },
];

export function SignatureCollections({ collections = [] }) {
  const bySlug = Object.fromEntries(collections.map((c) => [c.slug, c]));
  /* Real collections only: a composition renders only when its
     collection record exists in the catalogue. Editorial photography
     and copy remain the house fallback for a record without them. */
  const present = SIGNATURE_COLLECTIONS.filter((def) => bySlug[def.slug]);
  if (!present.length) return null;
  const names = present.map((def) => def.name).join(', ');
  return (
    <section className="section sig-collections" id="collections">
      <div className="container-wide">
        <SectionHead eyebrow="Chapter 02 — Collections" title={present.length === 5 ? 'Five Compositions' : present.length === 1 ? 'One Composition' : `${present.length} Compositions`} lead={`${names} — real collections from the house catalogue, numbered as composed.`} href="/collections" cta="All Collections" />
        <div className={`sig-grid sig-count-${present.length}`}>
          {present.map((def, i) => {
            const rec = bySlug[def.slug];
            const displayName = def.slug === 'limited-editions' ? def.name : (rec.name || def.name);
            return (
              <Reveal key={def.slug} delay={i * 0.08} variant={i === 0 ? 'mask' : 'up'} className={`sig-cell sig-cell-${i}`}>
                <Link href={`/collections/${def.slug}`} className="sig-card" aria-label={`Discover the ${displayName}`}>
                  <img src={curatedCollectionImage(def.slug, rec.image || def.image)} alt={`${displayName} — ${def.tagline}`} loading="lazy" />
                  <span className="sig-index">{String(i + 1).padStart(2, '0')} / {displayName.toUpperCase()}</span>
                  <span className="sig-body">
                    <span className="eyebrow">{rec.tagline || def.tagline}</span>
                    <h3>{displayName}</h3>
                    <p className="sig-desc">{rec.description || def.desc}</p>
                    <span className="cc-cta">Discover <ArrowRight size={15} /></span>
                  </span>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ── Featured Collections — editorial index rows for the remaining
      database collections (heritage, minimalist, limited, …). ── */
export function FeaturedCollections({ collections = [], startIndex = 6 }) {
  const signature = new Set(SIGNATURE_COLLECTIONS.map((c) => c.slug));
  const rest = collections.filter((c) => !signature.has(c.slug));
  if (!rest.length) return null;
  return (
    <section className="section featured-collections">
      <div className="container-wide">
        <SectionHead eyebrow="Featured Collections" title="More From the Maison" href="/collections" cta="All Collections" />
        <ol className="fc-rows">
          {rest.map((c, i) => (
            <Reveal key={c.slug} delay={i * 0.07}>
              <li>
                <Link href={`/collections/${c.slug}`} className="fc-row">
                  <span className="fc-idx">{String(i + startIndex).padStart(2, '0')} /</span>
                  {curatedCollectionImage(c.slug, c.image) && <img src={curatedCollectionImage(c.slug, c.image)} alt="" loading="lazy" />}
                  <span className="fc-body">
                    <strong>{c.name}</strong>
                    <span>{c.tagline || c.description}</span>
                  </span>
                  <span className="fc-cta">Discover <ArrowRight size={15} /></span>
                </Link>
              </li>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ── "Now Composing" invitation — scroll-gated, dismissible ─────────────
   FIX for the premature promotional element: this card previously sat in
   the hero and was visible on load, covering the flagship composition.
   It now renders nothing until the visitor has scrolled past ~70% of the
   viewport height, can be dismissed for the session, and sits in the
   bottom corner clear of page content (above the mobile bottom nav). */
export function ComposingPromo() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(true);
  const ticking = useRef(false);

  useEffect(() => {
    try { setDismissed(sessionStorage.getItem('aureve_composing_dismissed') === '1'); }
    catch { setDismissed(false); }
  }, []);

  useEffect(() => {
    if (dismissed) return;
    const onScroll = () => {
      if (ticking.current) return;
      ticking.current = true;
      requestAnimationFrame(() => {
        ticking.current = false;
        setVisible(window.scrollY > window.innerHeight * 0.7);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [dismissed]);

  if (dismissed || !visible) return null;
  const dismiss = () => {
    setDismissed(true);
    try { sessionStorage.setItem('aureve_composing_dismissed', '1'); } catch {}
  };
  return (
    <aside className="composing-promo" aria-label="Build your watch invitation">
      <button className="composing-promo-close" onClick={dismiss} aria-label="Dismiss invitation"><X size={15} /></button>
      <span className="eyebrow">Now Composing</span>
      <strong>Build Your Watch</strong>
      <p>Case, dial, strap and movement — composed by you, finished by our atelier.</p>
      <Link className="composing-promo-cta" href="/build-your-watch">Start Building <ArrowRight size={14} /></Link>
    </aside>
  );
}

/* ── Watch comparison showcase ───────────────────────────────────────
   A real compare entry on the homepage: pick any two or three
   references from the live catalogue pool and read their genuine
   specifications and prices side by side. The same compare tray
   (ProductCard localStorage state) powers the shop, so a selection
   made here opens there without re-picking. Ratings come only from
   approved owner reviews; absence is stated, never filled in. */
const COMPARE_ROWS = [
  ['Price', (p) => fmtPKR(productPrice(p))],
  ['Collection', (p) => (p.collectionSlug || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) || '—'],
  ['Movement', (p) => p.movement || '—'],
  ['Case', (p) => [p.caseMaterial, p.caseSize].filter(Boolean).join(' · ') || '—'],
  ['Dial', (p) => p.dialColor || '—'],
  ['Strap', (p) => [p.strapColor, p.strapMaterial].filter(Boolean).join(' ') || '—'],
  ['Crystal', (p) => p.glass || '—'],
  ['Water Resistance', (p) => p.waterResistance || '—'],
  ['Warranty', (p) => p.warranty || '—'],
  ['Availability', (p) => (p.stock <= 0 ? 'Out of stock' : p.stock <= 3 ? `Only ${p.stock} left` : 'In stock')],
];

export function CompareShowcase({ products = [], ratings = {} }) {
  const { toast } = useStore();
  const pool = products.filter((p) => p?.slug && p.images?.[0]?.url);
  const [count, setCount] = useState(pool.length >= 3 ? 3 : 2);
  const [picks, setPicks] = useState(() => {
    /* Default: three references from different collections when possible. */
    const chosen = [];
    for (const p of pool) {
      if (chosen.length >= 3) break;
      if (!chosen.some((c) => c.collectionSlug === p.collectionSlug)) chosen.push(p.slug);
    }
    for (const p of pool) {
      if (chosen.length >= 3) break;
      if (!chosen.includes(p.slug)) chosen.push(p.slug);
    }
    return chosen;
  });
  const [inTray, setInTray] = useState([]);
  useEffect(() => {
    const sync = () => setInTray(readCompare().map((x) => x.slug));
    sync();
    window.addEventListener(COMPARE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(COMPARE_EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);
  if (pool.length < 2) return null;
  const bySlug = Object.fromEntries(pool.map((p) => [p.slug, p]));
  const slots = picks.slice(0, count).map((slug) => bySlug[slug]).filter(Boolean);

  const choose = (slot, slug) => {
    setPicks((prev) => {
      const next = [...prev];
      const other = next.indexOf(slug);
      if (other !== -1 && other !== slot) next[other] = next[slot]; // swap, never duplicate
      next[slot] = slug;
      return next;
    });
  };
  const onTray = (p) => {
    const r = toggleCompare(p);
    if (r.full) toast('Compare holds up to 3 pieces — remove one first.', 'error');
    else toast(r.added ? `${p.name} added to compare` : `${p.name} removed from compare`);
  };
  const openInShop = () => writeCompare(slots.map(compareSnapshot));

  return (
    <section className="section dark-section compare-showcase" id="compare-showcase" aria-label="Compare AUREVÉ timepieces">
      <span className="ghost-word" aria-hidden="true">COMPARE</span>
      <div className="container-wide">
        <SectionHead
          dark
          eyebrow="Side by Side"
          title="Compare the References"
          lead="Choose two or three pieces from the boutique and read them against each other — movement, case, crystal and price, exactly as recorded."
          href="/shop"
          cta="Open the Boutique"
        />
        <Stagger className={`compare-grid compare-grid-${slots.length}`} stagger={0.1}>
          {slots.map((p, slot) => {
            const rating = ratings[p.slug];
            const tray = inTray.includes(p.slug);
            return (
              <article key={`${slot}-${p.slug}`} className="compare-col">
                <label className="compare-picker">
                  <span>Reference {String(slot + 1).padStart(2, '0')}</span>
                  <select
                    value={p.slug}
                    onChange={(e) => choose(slot, e.target.value)}
                    aria-label={`Choose watch ${slot + 1} to compare`}
                  >
                    {pool.map((o) => (
                      <option key={o.slug} value={o.slug}>{o.name} — {fmtPKR(productPrice(o))}</option>
                    ))}
                  </select>
                </label>
                <Link href={`/product/${p.slug}`} className="compare-media" aria-label={`View ${p.name}`}>
                  <img src={p.images[0].url} alt={p.images[0].alt || p.name} loading="lazy" />
                </Link>
                <span className="eyebrow compare-col-eyebrow">
                  {(p.collectionSlug || 'AUREVÉ').replace(/-/g, ' ')}
                </span>
                <h3><Link href={`/product/${p.slug}`}>{p.name}</Link></h3>
                <p className="compare-price">
                  {fmtPKR(productPrice(p))}
                  {p.salePrice && p.salePrice < p.price && <span className="price-old">{fmtPKR(p.price)}</span>}
                </p>
                <p className="compare-rating">
                  {rating?.count
                    ? `${rating.avg} ★ from ${rating.count} approved review${rating.count === 1 ? '' : 's'}`
                    : 'No approved reviews yet'}
                </p>
                <dl className="compare-specs">
                  {COMPARE_ROWS.slice(2).map(([label, fn]) => (
                    <div key={label}><dt>{label}</dt><dd>{fn(p)}</dd></div>
                  ))}
                </dl>
                <div className="compare-actions">
                  <Link className="btn btn-gold btn-sm" href={`/product/${p.slug}`}>View Piece</Link>
                  <button
                    type="button"
                    className={`btn btn-light btn-sm ${tray ? 'is-active' : ''}`}
                    aria-pressed={tray}
                    onClick={() => onTray(p)}
                  >
                    <Scale size={14} /> {tray ? 'In Compare Tray' : 'Add to Tray'}
                  </button>
                </div>
              </article>
            );
          })}
        </Stagger>
        <Reveal>
          <div className="compare-foot">
            {pool.length >= 3 && (
              <button
                type="button"
                className="btn btn-light btn-sm"
                onClick={() => setCount((c) => (c === 3 ? 2 : 3))}
                aria-expanded={count === 3}
              >
                {count === 3 ? <><X size={14} /> Compare Two</> : <><Plus size={14} /> Add a Third Reference</>}
              </button>
            )}
            <Magnetic>
              <Link className="btn btn-gold" href="/shop" onClick={openInShop}>
                Open These in the Shop Compare Tray <ArrowRight size={15} />
              </Link>
            </Magnetic>
            <span className="compare-note">Specifications and prices are read from the live catalogue record for each reference.</span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ── Chapter 01 — The House ──────────────────────────────────────────
   Opening chapter after the hero: manifesto copy beside an atmospheric
   full-watch frame. No invented figures — the house story only. */
export function HouseChapter() {
  return (
    <section className="section house-chapter" aria-label="Chapter 01 — The House">
      <span className="ghost-word" aria-hidden="true">AUREVÉ</span>
      <div className="container-wide house-layout">
        <Reveal variant="left">
          <span className="eyebrow">Chapter 01 — The House</span>
          <h2 className="house-title">TIME, COMPOSED<br /><em>WITH INTENTION.</em></h2>
          <p className="house-lead">
            AUREVÉ began with a single conviction: deep emerald and champagne gold,
            composed with restraint, could carry a lifetime. Classical forms, modern
            hearts — every reference finished by hand, inspected twice, and sealed
            for one owner at a time.
          </p>
          <ul className="house-principles">
            {['Restraint over ornament', 'Materials that age gracefully', 'Small runs, honestly numbered'].map((t, i) => (
              <li key={t}><span>{String(i + 1).padStart(2, '0')}</span>{t}</li>
            ))}
          </ul>
          <div className="house-ctas">
            <Magnetic><Link className="btn btn-gold" href="/our-story">Read Our Story <ArrowRight size={15} /></Link></Magnetic>
            <Magnetic><Link className="btn btn-ghost" href="/craftsmanship">Inside the Atelier</Link></Magnetic>
          </div>
        </Reveal>
        <Reveal variant="mask" className="house-media-wrap">
          <div className="house-media" data-parallax="0.06">
            <img src="/images/hero-emerald.webp" alt="AUREVÉ Emerald Royal automatic watch, shown in full" loading="lazy" />
            <span className="house-media-tag">
              <span className="eyebrow">Emerald Royal</span>
              <strong>The signature of the house</strong>
            </span>
            <span className="house-orbit" aria-hidden="true" />
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ── Final cinematic CTA ─────────────────────────────────────────────
   Closing chapter: full-bleed forest ground, contained watch frame,
   the house line, and the two real routes into the boutique. */
export function FinalCta() {
  return (
    <section className="final-cta" aria-label="Begin with AUREVÉ">
      <span className="final-cta-orbit" aria-hidden="true" />
      <div className="container-wide final-cta-layout">
        <Reveal variant="left">
          <span className="eyebrow final-cta-eyebrow">AUREVÉ® — Emerald Royal Atelier</span>
          <h2 className="final-cta-title">TIME IS YOUR<br /><em>SIGNATURE.</em></h2>
          <p className="final-cta-lead">
            Choose a reference from the collection, or compose one of one in the
            atelier. Insured delivery across Pakistan, Cash on Delivery, and a
            2-year warranty on every movement.
          </p>
          <div className="final-cta-actions">
            <Magnetic><Link className="btn btn-gold btn-lg" href="/shop">Explore the Collection <ArrowRight size={16} /></Link></Magnetic>
            <Magnetic><Link className="btn btn-light btn-lg" href="/build-your-watch">Build Your Watch</Link></Magnetic>
          </div>
          <div className="final-cta-trust">
            <span><ShieldCheck size={15} /> 2-Year Warranty</span>
            <span><Truck size={15} /> Insured Delivery</span>
            <span><RotateCcw size={15} /> 14-Day Returns</span>
          </div>
        </Reveal>
        <Reveal variant="mask" className="final-cta-media-wrap">
          <div className="final-cta-media">
            <img src="/images/roseCream.jpg" alt="AUREVÉ ivory and rose-gold-tone watch with mesh strap, shown in full" loading="lazy" />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
