'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowLeft, ChevronDown, ShieldCheck, Truck, RotateCcw } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Magnetic } from './Motion';
import { resolveHeroSlides, isManagedSlide } from '@/lib/heroSlides';

/* ── Flagship hero — three editorial slides ──────────────────────────────
   Photography is curated for FULL-WATCH visibility: in each source frame
   the entire case, dial and strap/bracelet are inside the image, and the
   stage renders with object-fit:contain so nothing is ever cropped or
   stretched at any viewport (verified visually against public/images):
     01 hero-emerald.webp — emerald dial, full bracelet, marble plinth
     02 blackMesh.jpg     — matte-black minimalist, full mesh strap flat-lay
     03 roseCream.jpg     — ivory/rose reference, full mesh strap on silk
   Slides are editable in Admin → Hero Slides; with none saved the house
   copy in lib/heroSlides.js renders unchanged. Legacy hero banners
   still contribute CTA href, and image only for verified frames. */
const DURATION = 7000;
/* Flagship scene copy (house defaults). When Hero Slides are saved in
   Admin (managed slides) they render verbatim; only the unmanaged
   house presentation takes this copy. Imagery stays the verified
   full-watch frames from lib/heroSlides (contain, never cropped). */
const SCENES = [
  {
    kicker: 'THE EMERALD COLLECTION', name: 'EMERALD ROYAL',
    campaign: 'Time Composed in Emerald',
    lines: ['TIME IS YOUR', 'SIGNATURE.'],
    copy: 'Emerald Royal — champagne gold over deep forest green. Deep emerald dials and cases finished by hand, composed to be kept.',
    cta: ['EXPLORE COLLECTION', '/collections/emerald-royal'],
    cta2: ['DISCOVER OUR CRAFT', '/craftsmanship'],
  },
  {
    kicker: 'SKELETON ROYALE', name: 'SKELETON ROYALE',
    campaign: 'Skeleton Royale',
    lines: ['MECHANICS,', 'REFINED.'],
    copy: 'Skeletonised movements in numbered small runs — every gear, bridge and jewel left honestly in view.',
    cta: ['EXPLORE LIMITED EDITIONS', '/collections/limited-editions'],
    cta2: ['INSIDE THE ATELIER', '/craftsmanship'],
  },
  {
    kicker: 'BUILD YOUR WATCH', name: 'BUILD YOUR WATCH',
    campaign: 'Build Your Watch',
    lines: ['CRAFTED FOR', 'YOUR TIME.'],
    copy: 'Model, case, dial, strap and movement — composed by you in eleven steps, then built to order by our atelier.',
    cta: ['START BUILDING', '/build-your-watch'],
    cta2: ['EXPLORE COLLECTION', '/shop'],
  },
];
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Hero({ slides }) {
  /* Managed slides come from the Hero Slides admin (Banner placement
     'hero' via lib/data getHeroSlides); with none saved this is the
     identical house copy. See lib/heroSlides.js. */
  const managed = Array.isArray(slides) && slides.some(isManagedSlide);
  const list = resolveHeroSlides(slides).map((s, i) =>
    managed ? s : { ...s, ...SCENES[i % SCENES.length], image: s.image, alt: s.alt });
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

  /* Desktop cursor parallax — watch layer only, transform-only,
     rAF-throttled, fine pointers only, off for reduced motion. */
  const rafRef = useRef(0);
  const onPointer = (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (reduced() || !window.matchMedia('(pointer: fine)').matches) return;
    const el = root.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    const y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      el.style.setProperty('--hero-px', x.toFixed(3));
      el.style.setProperty('--hero-py', y.toFixed(3));
    });
  };
  const resetPointer = () => {
    cancelAnimationFrame(rafRef.current);
    root.current?.style.setProperty('--hero-px', '0');
    root.current?.style.setProperty('--hero-py', '0');
  };
  const onKey = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); }
  };

  const counter = `${String(idx + 1).padStart(2, '0')}/${String(list.length).padStart(2, '0')}`;

  return (
    <section
      className={`ux-hero scene-${idx + 1}`}
      ref={root}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => { setPaused(false); resetPointer(); }}
      onPointerMove={onPointer}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={onKey}
      aria-roledescription="carousel"
      aria-label="AUREVÉ — Time Is Your Signature"
    >
      <span className="ux-hero-aura" aria-hidden="true" />
      <span className="ux-hero-spotlight" aria-hidden="true" />
      <span className="ux-hero-grain" aria-hidden="true" />
      <span className="ux-hero-vignette" aria-hidden="true" />
      <span className="ux-hero-ring" aria-hidden="true" />
      <span className="ux-hero-orbit orbit-a" aria-hidden="true" />
      <span className="ux-hero-orbit orbit-b" aria-hidden="true" />
      <span className="ux-hero-cross cross-a" aria-hidden="true" />
      <span className="ux-hero-cross cross-b" aria-hidden="true" />
      <span className="ux-hero-ghost" aria-hidden="true">{String(idx + 1).padStart(2, '0')}</span>
      <span className="ux-hero-rail" aria-hidden="true">AUREVÉ® — EMERALD ROYAL ATELIER</span>

      {/* Grid areas give the mobile order label → headline → copy →
          watch → CTA without duplicating any interactive element:
          desktop "copy stage / actions stage", mobile stacked. */}
      <div className="container-wide ux-hero-inner">
        <div className="ux-hero-copy" aria-live="polite">
          <div className="ux-hero-eyebrow-row ux-hero-fade">
            <span className="eyebrow ux-hero-atelier">AUREVÉ® ATELIER — {counter}</span>
            <span className="ux-hero-collection">{slide.kicker}</span>
          </div>
          <h1 className="ux-hero-title">
            {slide.lines.map((l, i) => (
              <span className="ux-hero-line" key={`${idx}-${l}`}>
                <span>{i === slide.lines.length - 1 ? <em>{l}</em> : l}</span>
              </span>
            ))}
          </h1>
          <p className="ux-hero-lead ux-hero-fade">{slide.copy}</p>
        </div>

        {/* Contain stage: the whole watch — case, dial, strap — always
            inside the frame, never cropped, never stretched. The photo
            edges are feather-masked into the forest ground (no card),
            inside blueprint rings, measurement ticks and micro labels. */}
        <div className="ux-hero-stage">
          <span className="ux-hero-arch" aria-hidden="true" />
          <span className="ux-hero-frame" aria-hidden="true" />
          <span className="ux-hero-blueprint bp-a" aria-hidden="true" />
          <span className="ux-hero-blueprint bp-b" aria-hidden="true" />
          <span className="ux-hero-blueprint bp-ticks" aria-hidden="true" />
          <span className="ux-hero-halo" aria-hidden="true" />
          <span className="ux-hero-micro micro-left" aria-hidden="true">HAND FINISHED</span>
          <span className="ux-hero-micro micro-right" aria-hidden="true">AUTOMATIC MOVEMENT</span>
          <span className="ux-hero-micro micro-est" aria-hidden="true">EST. IN EMERALD</span>
          <div className="ux-hero-parallax">
            <div className="ux-hero-float">
              <div className="ux-hero-watch">
                {list.map((s, i) => (
                  <img
                    key={`${i}-${s.image}`}
                    src={s.image}
                    alt={i === idx ? s.alt : ''}
                    aria-hidden={i !== idx}
                    className={i === idx ? 'active' : ''}
                    loading={i === 0 ? 'eager' : 'lazy'}
                    fetchPriority={i === 0 ? 'high' : undefined}
                  />
                ))}
              </div>
            </div>
          </div>
          <span className="ux-hero-stage-tag" aria-hidden="true">{slide.name}</span>
        </div>

        <div className="ux-hero-actions ux-hero-fade">
          <div className="ux-hero-ctas">
            <Magnetic><Link className="btn btn-gold btn-lg ux-hero-cta-primary" href={slide.cta[1]}>{slide.cta[0]} <ArrowRight size={16} /></Link></Magnetic>
            <Magnetic><Link className="btn btn-light btn-lg ux-hero-cta-secondary" href={slide.cta2[1]}>{slide.cta2[0]}</Link></Magnetic>
          </div>
        </div>
      </div>

      {/* Bottom info bar: benefits (hairline-divided) · campaign slide
          nav with animated progress (no dots) · counter + arrows. */}
      <div className="container-wide ux-hero-nav">
        <div className="ux-hero-trust" aria-label="Service promise">
          <span><ShieldCheck size={15} /> 2-Year Warranty</span>
          <span><Truck size={15} /> Insured Delivery</span>
          <span><RotateCcw size={15} /> 14-Day Returns</span>
        </div>
        <div className="ux-hero-tabs" role="tablist" aria-label="Hero slides">
          {list.map((s, i) => {
            const label = s.campaign || s.name;
            return (
              <button
                key={`${i}-${s.name}`}
                role="tab"
                aria-selected={i === idx}
                aria-label={`Slide ${i + 1}: ${label}`}
                className={i === idx ? 'active' : ''}
                onClick={() => go(i)}
              >
                <span className="ux-hero-tab-num">{String(i + 1).padStart(2, '0')}</span>
                <span className="ux-hero-tab-name">{label}</span>
                <span className="ux-hero-tab-track" aria-hidden="true">
                  {i === idx && <i key={`${idx}-${paused}`} className={paused ? 'held' : 'run'} style={{ animationDuration: `${DURATION}ms` }} />}
                </span>
              </button>
            );
          })}
        </div>
        <div className="ux-hero-arrows">
          <button className="ux-hero-arrow" onClick={() => go(idx - 1)} aria-label="Previous slide"><ArrowLeft size={17} /></button>
          <span className="ux-hero-count">{counter}</span>
          <button className="ux-hero-arrow" onClick={() => go(idx + 1)} aria-label="Next slide"><ArrowRight size={17} /></button>
        </div>
      </div>

      <a className="ux-hero-scroll" href="#collections" aria-label="Scroll to discover the collections">
        <span>Scroll to Discover</span>
        <i aria-hidden="true" />
        <ChevronDown size={15} />
      </a>
    </section>
  );
}
