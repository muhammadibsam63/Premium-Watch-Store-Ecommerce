/* ════════════════════════════════════════════════════════════════════
   AUREVÉ — GSAP motion engine (reusable utilities + React hooks)
   ────────────────────────────────────────────────────────────────────
   Rules baked in:
   · Native cursor only. No custom-cursor code exists here or anywhere
     in this workstream (Muhammad's explicit order).
   · Transform / opacity / clip-path only. No layout animation.
   · No pinning anywhere — pin-spacers are the classic source of
     removeChild crashes on client navigation. Parallax is scrubbed
     transforms on inner media, desktop only.
   · prefers-reduced-motion is respected by every helper: content is
     left in its final, visible state (initial hidden states are set
     by GSAP only, never by CSS, so no-JS / reduced-motion / failed
     hydration always shows content).
   · Mobile gets shorter distances/durations and no parallax/magnetic.
   · Every setup returns a throw-proof cleanup; gsap.context revert is
     wrapped so navigating away mid-animation can never crash React.
   · Double-run safe: elements are marked data-motion-bound while a
     helper owns them; re-init of the same element is a no-op.

   Data-attribute API (auto-bound by <MotionProvider/> on every route):
     data-reveal="up|left|right|scale|mask|fade"  scroll reveal
     data-reveal-delay="0.12"                     seconds
     data-reveal-group                            stagger direct children
     data-text-reveal                             word-by-word reveal
     data-image-reveal                            clip reveal (+img scale)
     data-magnetic                                magnetic pull (fine ptr)
     data-magnetic-strength="0.3"
     data-parallax="0.12"                         inner-media parallax
   ════════════════════════════════════════════════════════════════════ */
import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export const EASE = { out: 'power3.out', inOut: 'power3.inOut', soft: 'power2.out', expo: 'expo.out' };
export const DUR = { fast: 0.35, base: 0.7, slow: 1.05, page: 0.45 };

let registered = false;
export function ensureGsap() {
  if (!registered && typeof window !== 'undefined') {
    try { gsap.registerPlugin(ScrollTrigger); } catch { /* already registered */ }
    registered = true;
  }
  return gsap;
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isFinePointer = () =>
  typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
export const isSmallScreen = () =>
  typeof window !== 'undefined' && window.matchMedia('(max-width: 820px)').matches;

/** Current motion profile — distances/durations scale down on mobile. */
export function motionProfile() {
  const reduced = prefersReducedMotion();
  const mobile = isSmallScreen();
  return {
    reduced,
    mobile,
    finePointer: isFinePointer(),
    distance: mobile ? 22 : 44,
    duration: mobile ? 0.65 : 0.95,
    stagger: mobile ? 0.05 : 0.08,
  };
}

/** Run fn once the preloader curtain starts lifting (or immediately if
    there is no preloader / it already finished). Never waits >1.7s, so
    content animation can never be trapped behind a stuck preloader. */
export function whenPreloaderDone(fn) {
  if (typeof window === 'undefined') return () => {};
  const active = document.documentElement.dataset.preloader === 'active';
  if (!active) { fn(); return () => {}; }
  let done = false;
  const run = () => { if (!done) { done = true; cleanup(); fn(); } };
  const cleanup = () => {
    window.removeEventListener('aureve:preloader-exit', run);
    clearTimeout(timer);
  };
  const timer = setTimeout(run, 1700);
  window.addEventListener('aureve:preloader-exit', run, { once: true });
  return cleanup;
}

/* Throw-proof teardown helpers ─────────────────────────────────────── */
export function safeRevert(ctx) {
  if (!ctx) return;
  try { ctx.revert(); } catch { /* node already removed by React */ }
}
export function safeKill(target) {
  try { gsap.killTweensOf(target); } catch { /* noop */ }
}
/** Kill ScrollTriggers whose trigger node left the document (route change). */
export function pruneScrollTriggers() {
  try {
    ScrollTrigger.getAll().forEach((t) => {
      if (t.trigger && !document.contains(t.trigger)) { try { t.kill(); } catch { /* noop */ } }
    });
    ScrollTrigger.refresh();
  } catch { /* noop */ }
}

const bound = (el, key) => {
  if (!el || el.dataset?.motionBound?.split(' ').includes(key)) return true;
  if (el.dataset) el.dataset.motionBound = `${el.dataset.motionBound || ''} ${key}`.trim();
  return false;
};
const unbound = (el, key) => {
  if (!el?.dataset?.motionBound) return;
  el.dataset.motionBound = el.dataset.motionBound.split(' ').filter((k) => k !== key).join(' ');
  if (!el.dataset.motionBound) delete el.dataset.motionBound;
};

const VARIANTS = (d) => ({
  up: { opacity: 0, y: d },
  down: { opacity: 0, y: -d },
  left: { opacity: 0, x: -d * 1.2 },
  right: { opacity: 0, x: d * 1.2 },
  scale: { opacity: 0, scale: 0.95, y: d * 0.55 },
  fade: { opacity: 0 },
  mask: { opacity: 0, y: d * 0.8, clipPath: 'inset(10% 4% 10% 4% round 10px)' },
});
const REST = { opacity: 1, x: 0, y: 0, scale: 1, clipPath: 'inset(0% 0% 0% 0% round 0px)' };

/** Scroll reveal for one element. Returns cleanup. */
export function revealOnScroll(el, opts = {}) {
  if (!el || typeof window === 'undefined') return () => {};
  const p = motionProfile();
  if (p.reduced || bound(el, 'reveal')) return () => {};
  ensureGsap();
  const from = (VARIANTS(opts.distance ?? p.distance)[opts.variant] || VARIANTS(p.distance).up);
  let ctx = null;
  let cancelled = false;
  const cancelGate = whenPreloaderDone(() => {
    if (cancelled || !document.contains(el)) return;
    ctx = gsap.context(() => {
      gsap.fromTo(el, from, {
        ...REST,
        duration: opts.duration ?? p.duration,
        delay: opts.delay ?? 0,
        ease: opts.ease || EASE.out,
        clearProps: 'clipPath,willChange',
        scrollTrigger: {
          trigger: el,
          start: opts.start || 'top 90%',
          once: true,
          invalidateOnRefresh: true,
        },
      });
    }, el);
  });
  return () => {
    cancelled = true;
    cancelGate();
    safeRevert(ctx);
    safeKill(el);
    unbound(el, 'reveal');
  };
}

/** Stagger direct children (or a selector's matches) of a container. */
export function staggerOnScroll(container, opts = {}) {
  if (!container || typeof window === 'undefined') return () => {};
  const p = motionProfile();
  const items = opts.selector
    ? Array.from(container.querySelectorAll(opts.selector))
    : Array.from(container.children);
  if (p.reduced || !items.length || bound(container, 'stagger')) return () => {};
  ensureGsap();
  let ctx = null;
  let cancelled = false;
  const cancelGate = whenPreloaderDone(() => {
    if (cancelled || !document.contains(container)) return;
    ctx = gsap.context(() => {
      gsap.fromTo(items, { opacity: 0, y: opts.distance ?? p.distance * 0.8 }, {
        opacity: 1, y: 0,
        duration: opts.duration ?? p.duration * 0.9,
        delay: opts.delay ?? 0,
        stagger: opts.stagger ?? p.stagger,
        ease: EASE.out,
        clearProps: 'willChange',
        scrollTrigger: { trigger: container, start: opts.start || 'top 88%', once: true, invalidateOnRefresh: true },
      });
    }, container);
  });
  return () => {
    cancelled = true;
    cancelGate();
    safeRevert(ctx);
    items.forEach(safeKill);
    unbound(container, 'stagger');
  };
}

/** Word-by-word text reveal. Preserves the accessible name via
    aria-label; visual word spans are aria-hidden. Cleanup restores the
    original markup exactly. Use on static text only. */
export function textReveal(el, opts = {}) {
  if (!el || typeof window === 'undefined') return () => {};
  const p = motionProfile();
  if (p.reduced || bound(el, 'text')) return () => {};
  ensureGsap();
  const original = el.innerHTML;
  const label = el.getAttribute('aria-label') || el.textContent.trim().replace(/\s+/g, ' ');
  let ctx = null;
  let cancelled = false;
  const cancelGate = whenPreloaderDone(() => {
    if (cancelled || !document.contains(el)) return;
    // Split text nodes only, keeping inline elements (em/span) intact.
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) if (walker.currentNode.textContent.trim()) textNodes.push(walker.currentNode);
    textNodes.forEach((node) => {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        const wrap = document.createElement('span');
        wrap.className = 'motion-word';
        const inner = document.createElement('span');
        inner.className = 'motion-word-inner';
        inner.textContent = part;
        wrap.appendChild(inner);
        frag.appendChild(wrap);
      });
      node.replaceWith(frag);
    });
    el.setAttribute('aria-label', label);
    el.querySelectorAll('.motion-word').forEach((w) => w.setAttribute('aria-hidden', 'true'));
    const inners = el.querySelectorAll('.motion-word-inner');
    if (!inners.length) return;
    ctx = gsap.context(() => {
      gsap.fromTo(inners, { yPercent: 115, opacity: 0 }, {
        yPercent: 0, opacity: 1,
        duration: opts.duration ?? (p.mobile ? 0.7 : 0.95),
        delay: opts.delay ?? 0,
        stagger: opts.stagger ?? (p.mobile ? 0.03 : 0.045),
        ease: EASE.expo,
        clearProps: 'willChange',
        scrollTrigger: { trigger: el, start: opts.start || 'top 90%', once: true, invalidateOnRefresh: true },
      });
    }, el);
  });
  return () => {
    cancelled = true;
    cancelGate();
    safeRevert(ctx);
    try { if (document.contains(el)) el.innerHTML = original; } catch { /* noop */ }
    unbound(el, 'text');
  };
}

/** Clip-path image reveal; inner img settles from a slight scale. */
export function imageReveal(el, opts = {}) {
  if (!el || typeof window === 'undefined') return () => {};
  const p = motionProfile();
  if (p.reduced || bound(el, 'image')) return () => {};
  ensureGsap();
  const img = el.tagName === 'IMG' ? el : el.querySelector('img');
  let ctx = null;
  let cancelled = false;
  const cancelGate = whenPreloaderDone(() => {
    if (cancelled || !document.contains(el)) return;
    ctx = gsap.context(() => {
      const tl = gsap.timeline({
        delay: opts.delay ?? 0,
        scrollTrigger: { trigger: el, start: opts.start || 'top 88%', once: true, invalidateOnRefresh: true },
      });
      tl.fromTo(el,
        { clipPath: 'inset(14% 6% 14% 6% round 12px)', opacity: 0.35 },
        { clipPath: 'inset(0% 0% 0% 0% round 0px)', opacity: 1, duration: opts.duration ?? 1.15, ease: EASE.out, clearProps: 'clipPath,opacity' },
        0);
      if (img && img !== el) {
        tl.fromTo(img, { scale: 1.14 }, { scale: 1, duration: (opts.duration ?? 1.15) + 0.25, ease: EASE.out, clearProps: 'scale' }, 0);
      }
    }, el);
  });
  return () => {
    cancelled = true;
    cancelGate();
    safeRevert(ctx);
    safeKill(el);
    if (img) safeKill(img);
    unbound(el, 'image');
  };
}

/** Subtle inner-media parallax. Desktop fine-pointer only, no pinning.
    Expects an overflow-hidden frame; moves the img (or first child). */
export function parallax(el, opts = {}) {
  if (!el || typeof window === 'undefined') return () => {};
  const p = motionProfile();
  if (p.reduced || p.mobile || bound(el, 'parallax')) return () => {};
  ensureGsap();
  const inner = opts.inner || el.querySelector('img') || el.firstElementChild;
  if (!inner) { unbound(el, 'parallax'); return () => {}; }
  const amount = (opts.amount ?? 0.12) * 100; // percent of inner height
  let ctx = null;
  try {
    ctx = gsap.context(() => {
      gsap.fromTo(inner, { yPercent: -amount / 2, scale: 1 + (opts.amount ?? 0.12) }, {
        yPercent: amount / 2, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.6, invalidateOnRefresh: true },
      });
    }, el);
  } catch { /* noop */ }
  return () => { safeRevert(ctx); safeKill(inner); unbound(el, 'parallax'); };
}

/** Magnetic pull for selected CTAs. Opt-in, fine pointers only. */
export function magnetic(el, opts = {}) {
  if (!el || typeof window === 'undefined') return () => {};
  const p = motionProfile();
  if (p.reduced || !p.finePointer || bound(el, 'magnetic')) return () => {};
  ensureGsap();
  /* Hard clamp: magnetic travel is capped at 6px/4px so a wide CTA can
     never slide into its neighbour (Muhammad's overlap bug: 0.28 × a
     ~350px button = ~49px, far beyond the 16px button gap). */
  const strength = Math.min(opts.strength ?? 0.28, 0.28);
  const clamp = (v, max) => Math.max(-max, Math.min(max, v));
  const xTo = gsap.quickTo(el, 'x', { duration: 0.45, ease: 'power3.out' });
  const yTo = gsap.quickTo(el, 'y', { duration: 0.45, ease: 'power3.out' });
  const move = (e) => {
    const r = el.getBoundingClientRect();
    xTo(clamp((e.clientX - r.left - r.width / 2) * strength, 6));
    yTo(clamp((e.clientY - r.top - r.height / 2) * strength, 4));
  };
  const leave = () => {
    try { gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)', clearProps: 'transform' }); } catch { /* noop */ }
  };
  el.addEventListener('mousemove', move);
  el.addEventListener('mouseleave', leave);
  return () => {
    el.removeEventListener('mousemove', move);
    el.removeEventListener('mouseleave', leave);
    safeKill(el);
    try { gsap.set(el, { x: 0, y: 0 }); el.style?.removeProperty('transform'); } catch { /* noop */ }
    unbound(el, 'magnetic');
  };
}

/** Modal / drawer entrance. Returns the timeline (or null if reduced). */
export function modalIn(backdrop, panel, opts = {}) {
  if (typeof window === 'undefined' || prefersReducedMotion()) return null;
  ensureGsap();
  const tl = gsap.timeline();
  if (backdrop) tl.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 0);
  if (panel) {
    tl.fromTo(panel,
      { opacity: 0, y: opts.from === 'side' ? 0 : 26, x: opts.from === 'side' ? 44 : 0, scale: opts.from === 'side' ? 1 : 0.985 },
      { opacity: 1, y: 0, x: 0, scale: 1, duration: 0.5, ease: EASE.out, clearProps: 'transform' }, 0.02);
  }
  return tl;
}
/** Modal exit — resolves when done (immediately if reduced). Caller
    unmounts after awaiting, so focus/close logic stays with the caller. */
export function modalOut(backdrop, panel, opts = {}) {
  if (typeof window === 'undefined' || prefersReducedMotion() || (!backdrop && !panel)) {
    return Promise.resolve();
  }
  ensureGsap();
  return new Promise((resolve) => {
    const tl = gsap.timeline({ onComplete: resolve });
    if (panel) tl.to(panel, { opacity: 0, y: opts.from === 'side' ? 0 : 16, x: opts.from === 'side' ? 36 : 0, duration: 0.28, ease: 'power2.in' }, 0);
    if (backdrop) tl.to(backdrop, { opacity: 0, duration: 0.3, ease: 'power2.in' }, 0);
  });
}

/** Page-enter transition: fade + short rise. Never blocks navigation —
    it animates the already-rendered incoming page only. */
export function pageEnter(el, opts = {}) {
  if (!el || typeof window === 'undefined' || prefersReducedMotion()) return () => {};
  ensureGsap();
  safeKill(el);
  let tween = null;
  try {
    tween = gsap.fromTo(el, { opacity: 0, y: isSmallScreen() ? 10 : 16 }, {
      opacity: 1, y: 0, duration: opts.duration ?? DUR.page, ease: EASE.out,
      clearProps: 'opacity,transform,willChange',
    });
  } catch { /* noop */ }
  return () => { try { tween?.kill(); } catch { /* noop */ } safeKill(el); };
}

/** Animated counter to a real, supplied value. */
export function animateCounter(el, value, opts = {}) {
  if (!el || typeof window === 'undefined') return () => {};
  const format = (n) => `${opts.prefix || ''}${Number(n).toLocaleString('en-PK', {
    minimumFractionDigits: opts.decimals || 0, maximumFractionDigits: opts.decimals || 0,
  })}${opts.suffix || ''}`;
  if (prefersReducedMotion()) { el.textContent = format(value); return () => {}; }
  ensureGsap();
  const obj = { n: 0 };
  let ctx = null;
  try {
    ctx = gsap.context(() => {
      gsap.to(obj, {
        n: value, duration: opts.duration ?? 1.6, ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 92%', once: true, invalidateOnRefresh: true },
        onUpdate: () => { el.textContent = format(obj.n); },
        onComplete: () => { el.textContent = format(value); },
      });
    }, el);
  } catch { el.textContent = format(value); }
  return () => { safeRevert(ctx); safeKill(obj); };
}

/** Bind every data-motion attribute under root. Returns one cleanup.
    Safe to call again after route changes: bound elements are skipped,
    removed elements are pruned by their own cleanups + prune helper. */
export function initDataMotion(root) {
  if (typeof window === 'undefined' || !root) return () => {};
  const cleanups = [];
  const num = (v, fallback) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : fallback;
  };
  root.querySelectorAll('[data-reveal]').forEach((el) => {
    cleanups.push(revealOnScroll(el, {
      variant: el.dataset.reveal || 'up',
      delay: num(el.dataset.revealDelay, 0),
    }));
  });
  root.querySelectorAll('[data-reveal-group]').forEach((el) => {
    cleanups.push(staggerOnScroll(el, { delay: num(el.dataset.revealDelay, 0) }));
  });
  root.querySelectorAll('[data-text-reveal]').forEach((el) => {
    cleanups.push(textReveal(el, { delay: num(el.dataset.revealDelay, 0) }));
  });
  root.querySelectorAll('[data-image-reveal]').forEach((el) => {
    cleanups.push(imageReveal(el, { delay: num(el.dataset.revealDelay, 0) }));
  });
  root.querySelectorAll('[data-magnetic]').forEach((el) => {
    cleanups.push(magnetic(el, { strength: num(el.dataset.magneticStrength, 0.28) }));
  });
  root.querySelectorAll('[data-parallax]').forEach((el) => {
    cleanups.push(parallax(el, { amount: num(el.dataset.parallax, 0.12) }));
  });
  return () => { cleanups.forEach((fn) => { try { fn(); } catch { /* noop */ } }); };
}

/* React hooks ────────────────────────────────────────────────────────
   Each hook takes a ref object; options are read once on mount (pass
   stable values). Cleanup is automatic and throw-proof. */
function useMotionSetup(ref, setup, deps = []) {
  const optsRef = useRef(null);
  useEffect(() => {
    const el = ref?.current;
    if (!el) return undefined;
    let cleanup = () => {};
    try { cleanup = setup(el, optsRef.current) || (() => {}); } catch { cleanup = () => {}; }
    return () => { try { cleanup(); } catch { /* noop */ } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
export function useReveal(ref, opts = {}) {
  const o = useRef(opts); o.current = opts;
  useMotionSetup(ref, (el) => revealOnScroll(el, o.current), []);
}
export function useStagger(ref, opts = {}) {
  const o = useRef(opts); o.current = opts;
  useMotionSetup(ref, (el) => staggerOnScroll(el, o.current), []);
}
export function useTextReveal(ref, opts = {}) {
  const o = useRef(opts); o.current = opts;
  useMotionSetup(ref, (el) => textReveal(el, o.current), []);
}
export function useImageReveal(ref, opts = {}) {
  const o = useRef(opts); o.current = opts;
  useMotionSetup(ref, (el) => imageReveal(el, o.current), []);
}
export function useMagnetic(ref, opts = {}) {
  const o = useRef(opts); o.current = opts;
  useMotionSetup(ref, (el) => magnetic(el, o.current), []);
}
export function useParallax(ref, opts = {}) {
  const o = useRef(opts); o.current = opts;
  useMotionSetup(ref, (el) => parallax(el, o.current), []);
}
