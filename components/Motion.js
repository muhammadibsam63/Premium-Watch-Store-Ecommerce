'use client';
/* ════════════════════════════════════════════════════════════════════
   AUREVÉ motion components — thin React wrappers over lib/motion.js.
   Native cursor only (no custom cursor anywhere, per Muhammad).
   Backwards compatible: Reveal / Magnetic / Counter / ScrollProgress /
   Preloader keep their previous props and import path.
   New: MotionProvider (page transitions + data-attribute binding),
   TextReveal, ImageReveal, Stagger.
   ════════════════════════════════════════════════════════════════════ */
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  revealOnScroll, staggerOnScroll, textReveal, imageReveal, magnetic,
  animateCounter, initDataMotion, pageEnter, pruneScrollTriggers,
  prefersReducedMotion, ensureGsap,
} from '@/lib/motion';
import gsap from 'gsap';

export { default as Preloader } from './Preloader';

/* Reveal — variant: up | down | left | right | scale | fade | mask.
   Initial state is set by GSAP only, so content stays visible without
   JS, with reduced motion, or if hydration fails. */
export function Reveal({ children, delay = 0, className = '', as: Tag = 'div', variant = 'up', duration, start }) {
  const ref = useRef(null);
  useEffect(() => revealOnScroll(ref.current, { variant, delay, duration, start }), [variant, delay, duration, start]);
  return <Tag ref={ref} className={`reveal ${className}`}>{children}</Tag>;
}

/* Stagger — animates direct children in sequence on scroll. */
export function Stagger({ children, delay = 0, className = '', as: Tag = 'div', stagger }) {
  const ref = useRef(null);
  useEffect(() => staggerOnScroll(ref.current, { delay, stagger }), [delay, stagger]);
  return <Tag ref={ref} className={className}>{children}</Tag>;
}

/* TextReveal — word-by-word rise for headings (static text children). */
export function TextReveal({ children, delay = 0, className = '', as: Tag = 'span' }) {
  const ref = useRef(null);
  useEffect(() => textReveal(ref.current, { delay }), [delay]);
  return <Tag ref={ref} className={`motion-text ${className}`}>{children}</Tag>;
}

/* ImageReveal — clip reveal for an image frame. */
export function ImageReveal({ children, delay = 0, className = '', as: Tag = 'div' }) {
  const ref = useRef(null);
  useEffect(() => imageReveal(ref.current, { delay }), [delay]);
  return <Tag ref={ref} className={`motion-image ${className}`}>{children}</Tag>;
}

/* Magnetic — subtle pull toward the pointer for selected CTAs.
   Desktop fine pointers only; opt-in per element. */
export function Magnetic({ children, className = '', strength = 0.28 }) {
  const ref = useRef(null);
  useEffect(() => magnetic(ref.current, { strength }), [strength]);
  return <span ref={ref} className={`magnetic ${className}`}>{children}</span>;
}

/* Counter — counts to a real, supplied value when scrolled into view.
   Server/no-JS render shows the final value. */
export function Counter({ value, suffix = '', prefix = '', className = '', decimals = 0 }) {
  const ref = useRef(null);
  useEffect(
    () => animateCounter(ref.current, value, { suffix, prefix, decimals }),
    [value, suffix, prefix, decimals],
  );
  const final = `${prefix}${Number(value).toLocaleString('en-PK', {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals,
  })}${suffix}`;
  return <span ref={ref} className={className}>{final}</span>;
}

/* ScrollProgress — subtle champagne line at the very top.
   rAF-throttled, transform-only, hidden when the page does not scroll. */
export function ScrollProgress() {
  const ref = useRef(null);
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      const p = max > 40 ? Math.min(1, Math.max(0, doc.scrollTop / max)) : 0;
      el.style.transform = `scaleX(${p})`;
      el.style.opacity = p > 0.001 && p < 0.999 ? '1' : '0';
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return <div ref={ref} className="scroll-progress" aria-hidden="true" />;
}

const QUIET_ROUTES = ['/admin', '/login', '/signup', '/forgot-password', '/reset-password', '/verify-email'];
const isQuiet = (path) => QUIET_ROUTES.some((p) => path === p || path.startsWith(`${p}/`));

/* MotionProvider — mounted once in the root layout.
   · Binds data-reveal / data-magnetic / data-parallax / … on every route.
   · Page transition on client navigation: incoming <main> fades with a
     short rise under a brief emerald brand veil. It never delays or
     blocks navigation, touches no history, and back/forward behave
     exactly as the browser intends.
   · First load is left to the Preloader (no double animation).
   · Admin/auth routes stay quiet (no veil, no data binding). */
export function MotionProvider({ children }) {
  const pathname = usePathname();
  const veilRef = useRef(null);
  const firstRef = useRef(true);

  useEffect(() => {
    if (!pathname || isQuiet(pathname)) { firstRef.current = false; return undefined; }
    let cleanupData = () => {};
    let cleanupEnter = () => {};
    let veilTween = null;
    let raf = 0;
    const isFirst = firstRef.current;
    firstRef.current = false;

    raf = requestAnimationFrame(() => {
      const main = document.querySelector('main');
      pruneScrollTriggers();
      if (!isFirst && main && !prefersReducedMotion()) {
        cleanupEnter = pageEnter(main);
        const veil = veilRef.current;
        if (veil) {
          ensureGsap();
          try {
            veilTween = gsap.fromTo(veil,
              { opacity: 0.42, scaleY: 1 },
              { opacity: 0, scaleY: 0.02, transformOrigin: 'top center', duration: 0.42, ease: 'power3.out', clearProps: 'opacity,transform' });
          } catch { /* noop */ }
        }
      }
      if (main) cleanupData = initDataMotion(main);
    });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      try { veilTween?.kill(); } catch { /* noop */ }
      try { cleanupEnter(); } catch { /* noop */ }
      try { cleanupData(); } catch { /* noop */ }
    };
  }, [pathname]);

  return (
    <>
      <div ref={veilRef} className="page-veil" aria-hidden="true" />
      {children}
    </>
  );
}
