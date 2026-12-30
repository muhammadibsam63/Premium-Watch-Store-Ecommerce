'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowLeft, ChevronDown, ShieldCheck, Truck, RotateCcw } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Magnetic } from './Motion';

/* ── Flagship hero — three editorial slides ──────────────────────────────
   Photography is curated for FULL-WATCH visibility: in each source frame
   the entire case, dial and strap/bracelet are inside the image, and the
   stage renders with object-fit:contain so nothing is ever cropped or
   stretched at any viewport (verified visually against public/images):
     01 hero-emerald.webp — emerald dial, full bracelet, marble plinth
     02 blackMesh.jpg     — matte-black minimalist, full mesh strap flat-lay
     03 roseCream.jpg     — ivory/rose reference, full mesh strap on silk
   Admin hero banners (Homepage Studio) still contribute their CTA href
   when present, and their image only when it is one of the verified
   full-watch frames above — an arbitrary banner image could crop a watch. */
const FULL_WATCH = new Set(['/images/hero-emerald.webp', '/images/blackMesh.jpg', '/images/roseCream.jpg', '/images/bronze.jpg', '/images/steelGrey.jpg']);
const SLIDES = [
  {
    kicker: '01 — The Emerald Collection',
    name: 'THE EMERALD COLLECTION',
    image: '/images/hero-emerald.webp',
    alt: 'AUREVÉ Emerald Royal automatic watch with emerald dial and steel bracelet, shown in full',
    lines: ['TIME IS YOUR', 'SIGNATURE.'],
    copy: 'Discover exceptional timepieces crafted to transcend moments and define generations.',
    cta: ['EXPLORE THE COLLECTION', '/shop'],
    cta2: ['DISCOVER OUR CRAFT', '/craftsmanship'],
  },
  {
    kicker: '02 — The Art of Precision',
    name: 'THE ART OF PRECISION',
    image: '/images/blackMesh.jpg',
    alt: 'AUREVÉ matte black minimalist watch with mesh strap, shown in full',
    lines: ['PRECISION,', 'COMPOSED QUIETLY.'],
    copy: 'Regulated movements, sapphire crystal and dials drawn with restraint — accuracy you can feel on the wrist.',
    cta: ['EXPLORE THE COLLECTION', '/shop'],
    cta2: ['INSIDE THE ATELIER', '/craftsmanship'],
  },
  {
    kicker: '03 — Timeless Signatures',
    name: 'TIMELESS SIGNATURES',
    image: '/images/roseCream.jpg',
    alt: 'AUREVÉ ivory and rose-gold-tone watch with mesh strap on emerald silk, shown in full',
    lines: ['WORN TODAY.', 'KEPT FOR DECADES.'],
    copy: 'Signatures of the house in warm ivory and champagne gold — composed to be inherited, not replaced.',
    cta: ['EXPLORE THE COLLECTION', '/collections'],
    cta2: ['BUILD YOUR WATCH', '/build-your-watch'],
  },
];
const DURATION = 7000;
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Hero({ slides }) {
  const list = SLIDES.map((s, i) => {
    const db = Array.isArray(slides) ? slides[i] : null;
    return {
      ...s,
      image: db?.image && FULL_WATCH.has(db.image) ? db.image : s.image,
      cta: [s.cta[0], db?.ctaHref || s.cta[1]],
    };
  });
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const root = useRef(null);
  const first = useRef(true);
  const slide = list[idx];
  const go = useCallback((n) => setIdx(((n % list.length) + list.length) % list.length), [list.length]);

  /* Autoplay — paused on hover/focus, disabled for reduced motion. */
  useEffect(() => {
    if (paused || reduced()) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % list.length), DURATION);
    return () => clearInterval(t);
  }, [paused, list.length]);

  /* Entrance + subtle scroll parallax (no pinning). */
  useEffect(() => {
    if (reduced()) return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.timeline({ defaults: { ease: 'power3.out' } })
        .fromTo('.ux-hero-watch img.active', { opacity: 0, scale: 0.965, y: 26 }, { opacity: 1, scale: 1, y: 0, duration: 1.6, ease: 'power2.out' }, 0)
        .fromTo('.ux-hero-line > span', { yPercent: 115 }, { yPercent: 0, duration: 1.15, stagger: 0.13 }, 0.15)
        .fromTo('.ux-hero-fade', { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: 0.95, stagger: 0.1 }, 0.55)
        .fromTo('.ux-hero-nav', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.9 }, 0.9);
      gsap.to('.ux-hero-stage', {
        yPercent: 7, ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true },
      });
      gsap.to('.ux-hero-copy', {
        yPercent: -5, opacity: 0.3, ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true },
      });
    }, root);
    return () => ctx.revert();
  }, []);

  /* Slide change — restrained crossfade + line reveal. */
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reduced() || !root.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.ux-hero-line > span', { yPercent: 115 }, { yPercent: 0, duration: 0.95, stagger: 0.11, ease: 'power3.out' });
      gsap.fromTo('.ux-hero-fade', { opacity: 0, y: 22 }, { opacity: 1, y: 0, duration: 0.8, stagger: 0.08, ease: 'power3.out', delay: 0.12 });
      gsap.fromTo('.ux-hero-watch img.active', { scale: 0.98 }, { scale: 1, duration: 1.5, ease: 'power2.out' });
    }, root);
    return () => ctx.revert();
  }, [idx]);

  const onKey = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); }
  };

  return (
    <section
      className="ux-hero"
      ref={root}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={onKey}
      aria-roledescription="carousel"
      aria-label="AUREVÉ — Time Is Your Signature"
    >
      <span className="ux-hero-aura" aria-hidden="true" />
      <span className="ux-hero-ring" aria-hidden="true" />
      <span className="ux-hero-ghost" aria-hidden="true">{String(idx + 1).padStart(2, '0')}</span>
      <span className="ux-hero-rail" aria-hidden="true">AUREVÉ® — EMERALD ROYAL ATELIER</span>
      <div className="container-wide ux-hero-inner">
        <div className="ux-hero-copy" aria-live="polite">
          <span className="eyebrow ux-hero-fade">{slide.kicker}</span>
          <h1 className="ux-hero-title">
            {slide.lines.map((l, i) => (
              <span className="ux-hero-line" key={`${idx}-${l}`}>
                <span>{i === slide.lines.length - 1 ? <em>{l}</em> : l}</span>
              </span>
            ))}
          </h1>
          <p className="ux-hero-lead ux-hero-fade">{slide.copy}</p>
          <div className="ux-hero-ctas ux-hero-fade">
            <Magnetic><Link className="btn btn-gold btn-lg" href={slide.cta[1]}>{slide.cta[0]} <ArrowRight size={16} /></Link></Magnetic>
            <Magnetic><Link className="btn btn-light btn-lg" href={slide.cta2[1]}>{slide.cta2[0]}</Link></Magnetic>
          </div>
          <div className="ux-hero-trust ux-hero-fade">
            <span><ShieldCheck size={15} /> 2-Year Warranty</span>
            <span><Truck size={15} /> Insured Delivery Across Pakistan</span>
            <span><RotateCcw size={15} /> 14-Day Returns</span>
          </div>
        </div>

        {/* Contain stage: the whole watch — case, dial, strap — always inside
            the frame, never cropped, never stretched. */}
        <div className="ux-hero-stage" aria-hidden="false">
          <span className="ux-hero-arch" aria-hidden="true" />
          <span className="ux-hero-halo" aria-hidden="true" />
          <div className="ux-hero-watch">
            {list.map((s, i) => (
              <img
                key={s.image}
                src={s.image}
                alt={i === idx ? s.alt : ''}
                aria-hidden={i !== idx}
                className={i === idx ? 'active' : ''}
                loading={i === 0 ? 'eager' : 'lazy'}
                fetchPriority={i === 0 ? 'high' : undefined}
              />
            ))}
          </div>
          <span className="ux-hero-stage-tag" aria-hidden="true">{slide.name}</span>
        </div>
      </div>

      <div className="container-wide ux-hero-nav">
        <div className="ux-hero-tabs" role="tablist" aria-label="Hero slides">
          {list.map((s, i) => (
            <button
              key={s.name}
              role="tab"
              aria-selected={i === idx}
              aria-label={`Slide ${i + 1}: ${s.name}`}
              className={i === idx ? 'active' : ''}
              onClick={() => go(i)}
            >
              <span className="ux-hero-tab-num">{String(i + 1).padStart(2, '0')}</span>
              <span className="ux-hero-tab-name">{s.name}</span>
              <span className="ux-hero-tab-track" aria-hidden="true">
                {i === idx && <i key={`${idx}-${paused}`} className={paused ? 'held' : 'run'} style={{ animationDuration: `${DURATION}ms` }} />}
              </span>
            </button>
          ))}
        </div>
        <div className="ux-hero-arrows">
          <button className="ux-hero-arrow" onClick={() => go(idx - 1)} aria-label="Previous slide"><ArrowLeft size={17} /></button>
          <span className="ux-hero-count">{String(idx + 1).padStart(2, '0')} / {String(list.length).padStart(2, '0')}</span>
          <button className="ux-hero-arrow" onClick={() => go(idx + 1)} aria-label="Next slide"><ArrowRight size={17} /></button>
        </div>
      </div>

      <a className="ux-hero-scroll" href="#collections" aria-label="Scroll to collections">
        <span>Scroll</span>
        <ChevronDown size={16} />
      </a>
    </section>
  );
}
