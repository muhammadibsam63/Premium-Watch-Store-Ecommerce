'use client';
import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ToastHost } from '@/components/checkout/ui.js';

const IMG = '/images/hero-emerald.webp';

/* God-tier split-screen auth shell: emerald timepiece visual (left) +
   darkened warm-ivory form card (right). Stacked premium on mobile.
   GSAP entrance only — all form logic lives in AuthForms.js. */
export default function AuthShell({ eyebrow, title, subtitle, image = IMG, imageAlt = 'AUREVÉ emerald luxury timepiece', children }) {
  const root = useRef(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.authx-bg', { scale: 1.14 }, { scale: 1.02, duration: 2.4, ease: 'power2.out' });
      gsap.fromTo('.authx-visual .authx-reveal',
        { y: 34, opacity: 0 },
        { y: 0, opacity: 1, duration: 1, stagger: 0.14, ease: 'power3.out', delay: 0.1 });
      gsap.fromTo('.authx-card',
        { y: 40, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.95, ease: 'power3.out', delay: 0.18 });
      gsap.fromTo('.authx-card .authx-reveal',
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7, stagger: 0.07, ease: 'power3.out', delay: 0.42 });
      // Form fields stagger in after the heading.
      gsap.fromTo('.authx-body form > *, .authx-body > div > *',
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.55, stagger: 0.05, ease: 'power3.out', delay: 0.55, clearProps: 'transform' });
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <main className="authx" ref={root}>
      <ToastHost />
      <section className="authx-visual" aria-label="AUREVÉ — Timeless by design">
        <img className="authx-bg" src={image} srcSet={`${image} 1000w`} sizes="(max-width: 980px) 100vw, 48vw"
          width="1000" height="1250" alt={imageAlt} fetchPriority="high" decoding="async" />
        <span className="authx-ring" aria-hidden="true" />
        <a href="/" className="authx-brand authx-reveal" aria-label="AUREVÉ home">
          <span className="word">AUREVÉ<sup>®</sup></span>
          <span className="sub">Timeless by design</span>
        </a>
        <div className="authx-statement">
          <p className="kicker authx-reveal">The AUREVÉ Atelier</p>
          <blockquote className="authx-reveal">
            Composed for those who measure life in <em>moments.</em>
          </blockquote>
          <p className="authx-reveal">
            Emerald Royal timepieces, finished by hand and delivered insured
            across Pakistan — your account keeps every order, wishlist piece
            and warranty in one place.
          </p>
          <ul className="authx-points authx-reveal">
            <li><i className="fa-solid fa-shield-halved" aria-hidden="true" /> Secure account</li>
            <li><i className="fa-solid fa-truck-fast" aria-hidden="true" /> Insured delivery</li>
            <li><i className="fa-solid fa-award" aria-hidden="true" /> Warranty included</li>
          </ul>
        </div>
      </section>
      <section className="authx-form">
        <div className="authx-card">
          {eyebrow ? <p className="authx-eyebrow authx-reveal">{eyebrow}</p> : null}
          <h1 className="authx-title authx-reveal">{title}</h1>
          {subtitle ? <p className="authx-sub authx-reveal">{subtitle}</p> : null}
          <div className="authx-body authx-reveal">{children}</div>
          <div className="authx-foot">
            <a href="/"><i className="fa-solid fa-arrow-left" aria-hidden="true" /> Back to boutique</a>
            <a href="/contact">Need help?</a>
          </div>
        </div>
      </section>
    </main>
  );
}
