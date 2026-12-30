'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowLeft, ChevronDown, ShieldCheck, Truck, RotateCcw } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Magnetic } from './Motion';

const FALLBACK = [{ image: '/images/hero-emerald.webp', title: 'Emerald Royal', ctaHref: '/collections/emerald-royal' }];

export default function Hero({ slides }) {
  const list = (slides && slides.length ? slides : FALLBACK).filter((s) => s.image);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const root = useRef(null);
  const slide = list[idx] || list[0];
  const go = useCallback((n) => setIdx(((n % list.length) + list.length) % list.length), [list.length]);

  useEffect(() => {
    if (list.length < 2 || paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % list.length), 7000);
    return () => clearInterval(t);
  }, [list.length, paused]);

  /* Entrance choreography — runs once; slide changes crossfade via CSS. */
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      tl.fromTo('.hero-bg img', { scale: 1.18 }, { scale: 1.06, duration: 2.2, ease: 'power2.out' }, 0)
        .fromTo('.hero-line > span', { yPercent: 115 }, { yPercent: 0, duration: 1.15, stagger: 0.13 }, 0.15)
        .fromTo('.hero-fade', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.95, stagger: 0.11 }, 0.55)
        .fromTo('.hero-side', { opacity: 0, x: 36 }, { opacity: 1, x: 0, duration: 1 }, 0.8);
      gsap.to('.hero-bg', {
        yPercent: 12, ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true },
      });
      gsap.to('.hero-content', {
        yPercent: -6, opacity: 0.25, ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true },
      });
    }, root);
    return () => ctx.revert();
  }, []);

  if (!slide) return null;
  return (
    <section
      className="hero"
      ref={root}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      aria-label="AUREVÉ — Time Is Your Signature"
    >
      <div className="hero-bg" aria-hidden="true">
        {list.map((s, i) => (
          <img key={s._id || s.image} src={s.image} alt="" className={i === idx ? 'active' : ''} loading={i === 0 ? 'eager' : 'lazy'} />
        ))}
        <span className="hero-veil" />
        <span className="hero-grain" />
      </div>
      <span className="hero-rail" aria-hidden="true">AUREVÉ® — EMERALD ROYAL ATELIER</span>

      <div className="container-wide hero-inner">
        <div className="hero-content">
          <span className="eyebrow hero-fade">AUREVÉ® · Timeless by Design</span>
          <h1 className="hero-title">
            <span className="hero-line"><span>TIME IS YOUR</span></span>
            <span className="hero-line"><span><em>SIGNATURE.</em></span></span>
          </h1>
          <p className="lead hero-fade">Discover exceptional timepieces designed to transcend moments and define generations.</p>
          <div className="hero-ctas hero-fade">
            <Magnetic><Link className="btn btn-gold btn-lg" href="/shop">EXPLORE COLLECTION <ArrowRight size={16} /></Link></Magnetic>
            <Magnetic><Link className="btn btn-light btn-lg" href="/craftsmanship">DISCOVER OUR CRAFT</Link></Magnetic>
          </div>
          <div className="hero-trust hero-fade">
            <span><ShieldCheck size={16} /> 2-Year International Warranty</span>
            <span><Truck size={16} /> Insured Delivery Across Pakistan</span>
            <span><RotateCcw size={16} /> 14-Day Returns</span>
          </div>
        </div>

        <div className="hero-side">
          {slide.title && (
            <Link className="hero-feature" href={slide.ctaHref || '/shop'}>
              <span className="hero-feature-k">Now Composing</span>
              <strong>{slide.title}</strong>
              {slide.subtitle && <span className="hero-feature-sub">{slide.subtitle}</span>}
              <span className="hero-feature-cta">{slide.ctaLabel || 'Explore'} <ArrowRight size={14} /></span>
            </Link>
          )}
          {list.length > 1 && (
            <div className="hero-controls">
              <button className="hero-arrow" onClick={() => go(idx - 1)} aria-label="Previous slide"><ArrowLeft size={17} /></button>
              <div className="hero-dots" role="tablist" aria-label="Hero slides">
                {list.map((s, i) => (
                  <button key={s._id || i} role="tab" aria-selected={i === idx} className={i === idx ? 'active' : ''} onClick={() => go(i)} aria-label={`Slide ${i + 1}: ${s.title || 'AUREVÉ'}`}>
                    <i key={i === idx && !paused ? `run-${idx}` : 'idle'} className={i === idx && !paused ? 'run' : ''} />
                  </button>
                ))}
              </div>
              <span className="hero-count">{String(idx + 1).padStart(2, '0')} / {String(list.length).padStart(2, '0')}</span>
              <button className="hero-arrow" onClick={() => go(idx + 1)} aria-label="Next slide"><ArrowRight size={17} /></button>
            </div>
          )}
        </div>
      </div>

      <a className="hero-scroll" href="#collections" aria-label="Scroll to collections">
        <span>Scroll</span>
        <ChevronDown size={16} />
      </a>
    </section>
  );
}
