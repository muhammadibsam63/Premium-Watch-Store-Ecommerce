'use client';
/* ════════════════════════════════════════════════════════════════════
   AUREVÉ Preloader — extraordinary, but fast and never a trap.
   · Deep-emerald full screen, centred AUREVÉ logo (shared Logo),
     champagne circular ring detail, gold progress line, 00%→100%.
   · Progress is tied to real readiness (document readyState, fonts,
     window load, first main image) — not a long fake timer.
   · Timing budget: min brand moment ~600ms, hard cap starts exit by
     ~880ms even on slow loads, curtain ~360ms → total ≤ ~1.4s.
   · Shows on every fresh open (no session-skip flag).
   · Click / Enter / Escape exits immediately.
   · prefers-reduced-motion: removed instantly (CSS also hides it).
   · No-JS: <noscript> style in layout hides it; a CSS failsafe fades
     it out even if hydration fails. It never blocks navigation: on
     exit it is pointer-events:none, then unmounts completely.
   · Fires `aureve:preloader-exit` when the curtain starts lifting so
     hero/reveal motion (lib/motion.js) begins as the homepage shows.
   ════════════════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from 'react';
import Logo from './Logo';

const MIN_MS = 600;   // shortest brand moment before exit may start
const CAP_MS = 880;   // exit starts by here even if load is slow
const FINISH_MS = 120; // counter settle to 100%
const CURTAIN_MS = 360;

export default function Preloader() {
  const [phase, setPhase] = useState('in'); // in | exit | gone
  const rootRef = useRef(null);
  const countRef = useRef(null);
  const lineRef = useRef(null);
  const ringRef = useRef(null);
  const exitRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      root.dataset.preloader = 'done';
      window.dispatchEvent(new Event('aureve:preloader-exit'));
      setPhase('gone');
      return undefined;
    }
    root.dataset.preloader = 'active';

    const start = performance.now();
    let raf = 0;
    let progress = 0;
    let fontsReady = false;
    let loadReady = document.readyState === 'complete';
    let finishing = false;
    let exited = false;
    const timers = [];

    try {
      document.fonts?.ready.then(() => { fontsReady = true; }).catch(() => { fontsReady = true; });
    } catch { fontsReady = true; }
    const onLoad = () => { loadReady = true; };
    if (!loadReady) window.addEventListener('load', onLoad, { once: true });

    const readiness = () => {
      // Weighted real signals; capped at 92 until truly ready.
      let score = 18;
      if (document.readyState !== 'loading') score += 30;
      if (fontsReady) score += 24;
      const heroImg = document.querySelector('main img');
      if (!heroImg || heroImg.complete) score += 12;
      if (loadReady) score += 16;
      return Math.min(score, loadReady && fontsReady ? 100 : 92);
    };

    const paint = (value) => {
      const pct = Math.round(value);
      if (countRef.current) countRef.current.textContent = `${String(pct).padStart(2, '0')}%`;
      if (lineRef.current) lineRef.current.style.transform = `scaleX(${value / 100})`;
      if (ringRef.current) {
        const C = 2 * Math.PI * 54;
        ringRef.current.style.strokeDashoffset = String(C * (1 - value / 100));
      }
    };

    const exit = () => {
      if (exited) return;
      exited = true;
      cancelAnimationFrame(raf);
      paint(100);
      root.dataset.preloader = 'done';
      window.dispatchEvent(new Event('aureve:preloader-exit'));
      setPhase('exit');
      timers.push(setTimeout(() => setPhase('gone'), CURTAIN_MS + 40));
    };
    exitRef.current = exit;

    const finish = () => {
      if (finishing || exited) return;
      finishing = true;
      const from = progress;
      const t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / FINISH_MS);
        progress = from + (100 - from) * (1 - Math.pow(1 - k, 3));
        paint(progress);
        if (k < 1 && !exited) raf = requestAnimationFrame(step);
        else exit();
      };
      raf = requestAnimationFrame(step);
    };

    const tick = (now) => {
      if (exited || finishing) return;
      const elapsed = now - start;
      const target = readiness();
      // Ease toward the real target; never run backwards, never stall
      // at a fake plateau for long — the cap below guarantees exit.
      progress += (target - progress) * 0.085;
      if (elapsed > 320) progress = Math.max(progress, Math.min(88, (elapsed / CAP_MS) * 92));
      paint(Math.min(progress, 99));
      const ready = loadReady || (fontsReady && document.readyState !== 'loading');
      if ((ready && elapsed >= MIN_MS) || elapsed >= CAP_MS) { finish(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') exit();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('load', onLoad);
      if (root.dataset.preloader === 'active') root.dataset.preloader = 'done';
    };
  }, []);

  if (phase === 'gone') return null;

  return (
    <div
      ref={rootRef}
      className={`aureve-preloader${phase === 'exit' ? ' is-exit' : ''}`}
      role="status"
      aria-label="Loading AUREVÉ"
      onClick={() => exitRef.current?.()}
    >
      <div className="apl-glow" aria-hidden="true" />
      <div className="apl-stage">
        <svg className="apl-ring" width="132" height="132" viewBox="0 0 132 132" fill="none" aria-hidden="true">
          <circle cx="66" cy="66" r="62" stroke="rgba(201,168,92,.16)" strokeWidth="1" />
          <circle className="apl-ring-dash" cx="66" cy="66" r="58" stroke="rgba(201,168,92,.4)" strokeWidth="1" strokeDasharray="2 7" />
          <circle
            ref={ringRef}
            className="apl-ring-progress"
            cx="66" cy="66" r="54"
            stroke="#C9A85C" strokeWidth="1.6" strokeLinecap="round"
            strokeDasharray={2 * Math.PI * 54}
            strokeDashoffset={2 * Math.PI * 54}
            transform="rotate(-90 66 66)"
          />
          <circle className="apl-orbit-dot" cx="66" cy="4" r="2.4" fill="#DEC78E" />
        </svg>
        <div className="apl-logo">
          <Logo light />
          <span className="apl-sheen" aria-hidden="true" />
        </div>
      </div>
      <div className="apl-line" aria-hidden="true"><i ref={lineRef} /></div>
      <div className="apl-meta" aria-hidden="true">
        <span className="apl-tag">Timeless by Design</span>
        <span ref={countRef} className="apl-count">00%</span>
      </div>
    </div>
  );
}
