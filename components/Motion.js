'use client';
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Reveal — variant: up | left | right | scale | mask. Initial state is set by
   GSAP only, so content stays visible without JS / with reduced motion. */
export function Reveal({ children, delay = 0, className = '', as: Tag = 'div', variant = 'up' }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    gsap.registerPlugin(ScrollTrigger);
    const from = {
      up: { opacity: 0, y: 42 },
      left: { opacity: 0, x: -52 },
      right: { opacity: 0, x: 52 },
      scale: { opacity: 0, scale: 0.94, y: 24 },
      mask: { opacity: 0, y: 34, clipPath: 'inset(12% 4% 12% 4% round 10px)' },
    }[variant] || { opacity: 0, y: 42 };
    const to = { opacity: 1, x: 0, y: 0, scale: 1, clipPath: 'inset(0% 0% 0% 0% round 0px)' };
    const ctx = gsap.context(() => {
      gsap.fromTo(el, from, {
        ...to, duration: 1.05, delay, ease: 'power3.out', clearProps: 'clipPath',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      });
    }, el);
    return () => ctx.revert();
  }, [delay, variant]);
  return <Tag ref={ref} className={`reveal ${className}`}>{children}</Tag>;
}

/* Magnetic — subtle pull toward the cursor for primary CTAs (fine pointers only). */
export function Magnetic({ children, className = '', strength = 0.28 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced() || !window.matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * strength, y: (e.clientY - r.top - r.height / 2) * strength, duration: 0.45, ease: 'power3.out' });
    };
    const leave = () => gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)' });
    el.addEventListener('mousemove', move);
    el.addEventListener('mouseleave', leave);
    return () => { el.removeEventListener('mousemove', move); el.removeEventListener('mouseleave', leave); gsap.killTweensOf(el); };
  }, [strength]);
  return <span ref={ref} className={`magnetic ${className}`}>{children}</span>;
}

/* Counter — counts to a real, supplied value when scrolled into view. */
export function Counter({ value, suffix = '', prefix = '', className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced()) { el.textContent = `${prefix}${value}${suffix}`; return; }
    gsap.registerPlugin(ScrollTrigger);
    const obj = { n: 0 };
    const ctx = gsap.context(() => {
      gsap.to(obj, {
        n: value, duration: 1.6, ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 90%', once: true },
        onUpdate: () => { el.textContent = `${prefix}${Math.round(obj.n)}${suffix}`; },
      });
    }, el);
    return () => ctx.revert();
  }, [value, suffix, prefix]);
  return <span ref={ref} className={className}>{prefix}{value}{suffix}</span>;
}

export function Preloader() {
  const [done, setDone] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (reduced()) { setGone(true); return; }
    const t1 = setTimeout(() => setDone(true), 750);
    const t2 = setTimeout(() => setGone(true), 1250);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  if (gone) return null;
  return (
    <div className={`preloader ${done ? 'done' : ''}`} aria-hidden="true">
      <div className="pl-glow" />
      <svg className="pl-mark" width="76" height="76" viewBox="0 0 48 48" fill="none">
        <circle cx="24" cy="24" r="22.4" stroke="#D6B36A" strokeWidth=".8" opacity=".6" />
        <circle cx="24" cy="24" r="19.6" stroke="#D6B36A" strokeWidth=".6" opacity=".35" />
        <path d="M13.5 30.5 L17.2 17.5 L21.8 25 L24 14.5 L26.2 25 L30.8 17.5 L34.5 30.5 Z" fill="none" stroke="#D6B36A" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx="24" cy="11.2" r="1.7" fill="#E8CE91" />
        <path d="M15.5 34.6 H32.5" stroke="#D6B36A" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
      <div className="pl-word">{'AUREVÉ'.split('').map((c, i) => <span key={i} style={{ animationDelay: `${i * 0.07}s` }}>{c}</span>)}<sup>®</sup></div>
      <div className="pl-bar"><i /></div>
      <div className="pl-tag">TIMELESS BY DESIGN</div>
    </div>
  );
}


export function ScrollProgress() {
  const ref = useRef(null);
  useEffect(() => {
    const on = () => {
      const h = document.documentElement;
      const p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight);
      if (ref.current) ref.current.style.transform = `scaleX(${p})`;
    };
    window.addEventListener('scroll', on, { passive: true }); on();
    return () => window.removeEventListener('scroll', on);
  }, []);
  return <div ref={ref} className="scroll-progress" aria-hidden="true" />;
}
