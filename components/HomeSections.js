'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck, Truck, RotateCcw, Award, Gem, Cog, Layers, Droplets,
  Instagram, ArrowRight, ArrowUpRight, X, Watch,
} from 'lucide-react';
import ProductCard from './ProductCard';
import { fmtPKR, productPrice } from '@/lib/utils';
import { Reveal, Magnetic } from './Motion';
import { NewsletterForm } from './Footer';
import { api } from './StoreProvider';

export function SectionHead({ eyebrow, title, href, cta = 'View All', dark = false, align = 'split' }) {
  return (
    <Reveal>
      <div className={`section-head ${align === 'center' ? 'section-head-center' : ''}`}>
        <div>
          <span className="eyebrow" style={dark ? { color: 'var(--gold-light)' } : undefined}>{eyebrow}</span>
          <h2>{title}</h2>
        </div>
        {href && align !== 'center' && (href.startsWith('http') ? (
          <a className={`btn ${dark ? 'btn-light' : 'btn-ghost'}`} href={href} target="_blank" rel="noreferrer">{cta} <ArrowRight size={15} /></a>
        ) : (
          <Link className={`btn ${dark ? 'btn-light' : 'btn-ghost'}`} href={href}>{cta} <ArrowRight size={15} /></Link>
        ))}
      </div>
    </Reveal>
  );
}

export function ProductRow({ title, eyebrow, products, ratings = {}, href = '/shop', tone = 'ivory', stagger = false, limit = 4 }) {
  if (!products?.length) return null;
  const dark = tone === 'dark';
  return (
    <section className={`section product-row ${dark ? 'dark-section' : ''} ${tone === 'sand' ? 'tone-sand' : ''}`}>
      <div className="container-wide">
        <SectionHead eyebrow={eyebrow} title={title} href={href} dark={dark} />
        <div className={`grid-4 ${stagger ? 'grid-stagger' : ''}`}>
          {products.slice(0, limit).map((p, i) => (
            <Reveal key={p.slug} delay={i * 0.09} variant={i % 2 ? 'scale' : 'up'}>
              <ProductCard product={p} rating={ratings[p.slug]} />
            </Reveal>
          ))}
        </div>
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
  return <ProductRow title="Recently Viewed" eyebrow="Continue Exploring" products={products} ratings={ratings} tone="sand" />;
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
        <SectionHead eyebrow="Why Choose AUREVÉ" title="Composed to Be Kept" align="center" />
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

export function NewsletterSection() {
  return (
    <section className="section newsletter-section">
      <div className="container-wide">
        <Reveal variant="mask">
          <div className="newsletter">
            <img className="newsletter-bg" src="/images/goldDate.jpg" alt="" aria-hidden="true" loading="lazy" />
            <span className="newsletter-veil" aria-hidden="true" />
            <div className="newsletter-inner">
              <span className="eyebrow" style={{ color: 'var(--gold-light)' }}>Newsletter</span>
              <h2>A Letter From<br />the Atelier</h2>
              <p>Receive exclusive collection announcements, private previews and selected notes from our atelier.</p>
              <NewsletterForm />
              <span className="newsletter-note">One email address. No spam. Unsubscribe in one click.</span>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function FinalCTA() {
  return (
    <section className="final-cta">
      <img className="final-cta-bg" src="/images/sunset.jpg" alt="" aria-hidden="true" loading="lazy" />
      <span className="final-cta-veil" aria-hidden="true" />
      <div className="container-wide final-cta-inner">
        <Reveal>
          <span className="eyebrow" style={{ color: 'var(--gold-light)' }}>AUREVÉ®</span>
          <h2>Time, Composed<br /><em>For You.</em></h2>
          <p>Choose a reference from the collection — or compose your own, step by step, and let the atelier build it to order.</p>
          <div className="final-cta-actions">
            <Magnetic><Link className="btn btn-gold btn-lg" href="/shop">Explore Collection <ArrowRight size={16} /></Link></Magnetic>
            <Magnetic><Link className="btn btn-light btn-lg" href="/build-your-watch">Build Your Watch <ArrowUpRight size={16} /></Link></Magnetic>
          </div>
        </Reveal>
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
                      <span>{[p.caseSize, p.movement].filter(Boolean).join(' · ')}</span>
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

/* ── Automatic showcase: light horizontal rail, movement-led meta. ── */
export function AutomaticShowcase({ products, ratings = {} }) {
  if (!products?.length) return null;
  return (
    <section className="section automatic-section">
      <div className="container-wide">
        <SectionHead eyebrow="Automatic Movements" title="Wound by Your Wrist" href="/categories/automatic-watches" cta="All Automatic" />
      </div>
      <div className="container-wide">
        <div className="auto-rail" role="list" aria-label="Automatic watches">
          {products.map((p, i) => (
            <Reveal key={p.slug} delay={i * 0.07} className="auto-cell">
              <ProductCard product={p} rating={ratings[p.slug]} />
            </Reveal>
          ))}
        </div>
        <p className="auto-note">Self-winding calibres, regulated and inspected before casing — no battery, no compromise.</p>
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

/* ── Luxury editorial campaign: full-bleed campaign frame. ── */
export function EditorialCampaign() {
  return (
    <section className="campaign-section">
      <img className="campaign-bg" src="/images/hero-emerald.webp" alt="" aria-hidden="true" loading="lazy" />
      <span className="campaign-veil" aria-hidden="true" />
      <div className="container-wide campaign-inner">
        <Reveal variant="left">
          <span className="eyebrow" style={{ color: 'var(--gold-light)' }}>The Campaign</span>
          <h2>Time Is<br /><em>Your Signature.</em></h2>
          <p>
            One palette, held with discipline. One promise, kept in small
            numbered runs. This is AUREVÉ — composed in emerald, finished by
            hand, and made to be inherited, not replaced.
          </p>
          <div className="campaign-actions">
            <Magnetic><Link className="btn btn-gold btn-lg" href="/shop">EXPLORE COLLECTION <ArrowRight size={16} /></Link></Magnetic>
            <Magnetic><Link className="btn btn-light btn-lg" href="/journal">Read the Journal</Link></Magnetic>
          </div>
        </Reveal>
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
    slug: 'chronograph-atelier', name: 'Chronograph Atelier', tagline: 'Measured in moments',
    image: '/images/chronoBlue.jpg',
    desc: 'Precision chronographs with layered dials and instrument-grade finishing.',
  },
  {
    slug: 'nocturne-collection', name: 'Nocturne Collection', tagline: 'Composed after dark',
    image: '/images/blackLeather.jpg',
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
  return (
    <section className="section sig-collections" id="collections">
      <div className="container-wide">
        <SectionHead eyebrow="Signature Collections" title="Four Compositions" href="/collections" cta="All Collections" />
        <div className="sig-grid">
          {SIGNATURE_COLLECTIONS.map((def, i) => {
            const rec = bySlug[def.slug];
            const href = rec ? `/collections/${def.slug}` : '/collections';
            return (
              <Reveal key={def.slug} delay={i * 0.08} variant={i === 0 ? 'mask' : 'up'} className={`sig-cell sig-cell-${i}`}>
                <Link href={href} className="sig-card" aria-label={`Discover the ${def.name}`}>
                  <img src={rec?.image || def.image} alt={`${def.name} — ${def.tagline}`} loading="lazy" />
                  <span className="sig-index">{String(i + 1).padStart(2, '0')}</span>
                  <span className="sig-body">
                    <span className="eyebrow">{rec?.tagline || def.tagline}</span>
                    <h3>{rec?.name || def.name}</h3>
                    <p className="sig-desc">{rec?.description || def.desc}</p>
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
export function FeaturedCollections({ collections = [] }) {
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
                  <span className="fc-idx">{String(i + 1).padStart(2, '0')}</span>
                  {c.image && <img src={c.image} alt="" loading="lazy" />}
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
