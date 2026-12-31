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
        const C = 2 * Math.PI * 76;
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
      progress = Math.max(progress, Math.min(92, 6 + (elapsed / CAP_MS) * 86));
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

  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * Math.PI * 2;
    const major = i % 5 === 0;
    const r1 = major ? 84 : 88;
    return (
      <line key={i}
        x1={(100 + r1 * Math.sin(a)).toFixed(3)} y1={(100 - r1 * Math.cos(a)).toFixed(3)}
        x2={(100 + 93 * Math.sin(a)).toFixed(3)} y2={(100 - 93 * Math.cos(a)).toFixed(3)}
        stroke={major ? 'rgba(232,206,145,.85)' : 'rgba(201,168,92,.38)'}
        strokeWidth={major ? 1.6 : 1} />
    );
  });

  return (
    <div
      ref={rootRef}
      className={`aureve-preloader${phase === 'exit' ? ' is-exit' : ''}`}
      role="status"
      aria-label="Loading AUREVÉ"
      onClick={() => exitRef.current?.()}
    >
      <div className="apl-aura" aria-hidden="true" />
      <div className="apl-vignette" aria-hidden="true" />
      <div className="apl-stage">
        <svg className="apl-dial" width="200" height="200" viewBox="0 0 200 200" fill="none" aria-hidden="true">
          <circle cx="100" cy="100" r="96" stroke="rgba(201,168,92,.28)" strokeWidth="1" />
          <g className="apl-ticks">{ticks}</g>
          <circle
            ref={ringRef}
            className="apl-ring-progress"
            cx="100" cy="100" r="76"
            stroke="url(#aplGold)" strokeWidth="2.4" strokeLinecap="round"
            strokeDasharray={(2 * Math.PI * 76).toFixed(3)}
            strokeDashoffset={(2 * Math.PI * 76).toFixed(3)}
            transform="rotate(-90 100 100)"
          />
          <defs>
            <linearGradient id="aplGold" x1="0" y1="0" x2="200" y2="200">
              <stop offset="0%" stopColor="#A88B4D" />
              <stop offset="52%" stopColor="#E8CE91" />
              <stop offset="100%" stopColor="#C9A85C" />
            </linearGradient>
          </defs>
          {/* Crown emblem, centred in the dial — never over the wordmark */}
          <g className="apl-crown" stroke="#E8CE91" strokeLinejoin="round" strokeLinecap="round" fill="none">
            <path d="M74 118 L84 84 L95 102 L100 76 L105 102 L116 84 L126 118 Z" strokeWidth="2.6" />
            <path d="M79 128 H121" strokeWidth="2" />
            <path d="M86 136 H114" strokeWidth="1.4" opacity=".65" />
          </g>
          <circle cx="100" cy="68" r="3" fill="#F1E8D6" />
          <circle cx="84" cy="76" r="2" fill="#C9A85C" />
          <circle cx="116" cy="76" r="2" fill="#C9A85C" />
        </svg>
      </div>
      <div className="apl-word" aria-hidden="true">
        {'AUREVÉ'.split('').map((ch, i) => (
          <span key={i} style={{ animationDelay: `${0.08 + i * 0.07}s` }}>{ch}</span>
        ))}
        <sup className="apl-reg">®</sup>
      </div>
      <div className="apl-tagline" aria-hidden="true">
        <i /><span>Timeless by Design</span><i />
      </div>
      <div className="apl-progress" aria-hidden="true">
        <div className="apl-line"><i ref={lineRef} /></div>
        <span ref={countRef} className="apl-count">00%</span>
      </div>
    </div>
  );
}
