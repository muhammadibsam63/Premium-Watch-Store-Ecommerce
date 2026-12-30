'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import gsap from 'gsap';
import { Check, ArrowLeft, ArrowRight, ShoppingBag, Bookmark, AlertTriangle, Gem, RotateCcw } from 'lucide-react';
import { api, post, toast, fmtPKR, trackAnalytics } from './ui.js';

const GROUPS = [
  ['model', 'Model', 'Choose your base timepiece'],
  ['caseSize', 'Case Size', 'The presence on your wrist'],
  ['caseMaterial', 'Case Material', 'Forged and hand-polished'],
  ['caseFinish', 'Case Finish', 'Polished, brushed or bead-blasted by hand'],
  ['dial', 'Dial', 'The face of your watch'],
  ['dialColor', 'Dial Colour', 'A shade that is unmistakably yours'],
  ['indexStyle', 'Index Style', 'How the hours are marked'],
  ['strapMaterial', 'Strap Material', 'Comfort meets craft'],
  ['strapColor', 'Strap Colour', 'Finish the silhouette'],
  ['movement', 'Movement', 'The heart within'],
];

const COLOR_WORDS = [
  [/emerald|green|forest/, '#063D32'], [/black|onyx|noir/, '#141414'], [/ivory|cream|white|pearl/, '#EAE2D3'],
  [/champagne|gold/, '#D6B36A'], [/rose/, '#B76E5D'], [/navy|blue|midnight/, '#1B2A4A'],
  [/burgundy|wine|red|oxblood/, '#5C1A24'], [/brown|tan|cognac|chocolate/, '#6B4226'],
  [/silver|grey|gray|steel|platinum/, '#B9BEC4'], [/purple|plum/, '#3E2A4A'], [/teal/, '#0E4A4A'],
];
function colorFor(opt, fallback) {
  if (opt?.swatch && /^#|^rgb/.test(opt.swatch)) return opt.swatch;
  const s = `${opt?.value || ''} ${opt?.label || ''} ${opt?.swatch || ''}`.toLowerCase();
  for (const [re, c] of COLOR_WORDS) if (re.test(s)) return c;
  return fallback;
}
function caseColor(opt) {
  const s = `${opt?.value || ''} ${opt?.label || ''}`.toLowerCase();
  if (/rose/.test(s)) return ['#E0A899', '#B76E5D'];
  if (/gold|yellow/.test(s)) return ['#E8CE91', '#B8912F'];
  if (/black|ceramic|carbon|dlc/.test(s)) return ['#4A4A4A', '#1A1A1A'];
  if (/bronze/.test(s)) return ['#C08A5A', '#7A4E2D'];
  return ['#E6E9EC', '#9AA1A8']; // steel / silver / titanium / platinum
}

/* Valid combinations: metal strap colours (silver / gold / rose) are
   only offered on metal bracelets and mesh; leather-family colours only
   on leather, rubber and fabric straps. The server prices whatever is
   submitted, so the journey itself never presents an impossible piece. */
const isMetalStrap = (opt) => /bracelet|mesh|steel|titanium|metal/.test(`${opt?.value || ''} ${opt?.label || ''}`.toLowerCase());
const isMetalColour = (opt) => /silver|gold|rose|platinum|steel/.test(`${opt?.value || ''} ${opt?.label || ''}`.toLowerCase());
function strapColourValid(materialOpt, colourOpt) {
  if (!materialOpt || !colourOpt) return true;
  return isMetalStrap(materialOpt) === isMetalColour(colourOpt);
}

function WatchPreview({ selections, byGroup }) {
  const dial = colorFor(byGroup.dialColor?.find((o) => o.value === selections.dialColor), '#063D32');
  const strap = colorFor(byGroup.strapColor?.find((o) => o.value === selections.strapColor), '#3A2415');
  const [caseHi, caseLo] = caseColor(byGroup.caseMaterial?.find((o) => o.value === selections.caseMaterial));
  const sizeLabel = byGroup.caseSize?.find((o) => o.value === selections.caseSize)?.label || '';
  const mm = parseInt(sizeLabel, 10);
  const R = mm >= 44 ? 118 : mm && mm <= 36 ? 96 : 108;
  const cx = 200, cy = 260;
  const lightDial = ['#EAE2D3', '#D6B36A', '#B9BEC4'].includes(dial);
  const ink = lightDial ? '#063D32' : '#EAE2D3';
  const finish = selections.caseFinish || 'polished';
  const sheen = finish === 'polished' ? 0.16 : finish === 'satin' ? 0.09 : finish === 'brushed' ? 0.06 : 0.03;
  const indexStyle = selections.indexStyle || 'baton';
  const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  const markers = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const mx = cx + (R - 34) * Math.sin(a), my = cy - (R - 34) * Math.cos(a);
    if (indexStyle === 'roman' || indexStyle === 'arabic') {
      return <text key={i} x={mx} y={my + 5} textAnchor="middle" fill={ink} fontFamily="Georgia, serif"
        fontSize={indexStyle === 'roman' ? 13 : 15} fontWeight={600}>{indexStyle === 'roman' ? ROMAN[i] : (i === 0 ? 12 : i)}</text>;
    }
    if (indexStyle === 'dot') {
      return <circle key={i} cx={mx} cy={my} r={i % 3 === 0 ? 5 : 3} fill={ink} opacity={0.92} />;
    }
    if (indexStyle === 'diamond') {
      const s = i % 3 === 0 ? 7 : 5;
      return <path key={i} d={`M${mx} ${my - s} L${mx + s * 0.62} ${my} L${mx} ${my + s} L${mx - s * 0.62} ${my} Z`} fill="#D6B36A" stroke={ink} strokeWidth={0.6} />;
    }
    const r1 = R - 22, r2 = R - (i % 3 === 0 ? 38 : 30);
    return <line key={i} x1={cx + r1 * Math.sin(a)} y1={cy - r1 * Math.cos(a)} x2={cx + r2 * Math.sin(a)} y2={cy - r2 * Math.cos(a)}
      stroke={ink} strokeWidth={i % 3 === 0 ? 5 : 2.5} strokeLinecap="round" opacity={0.9} />;
  });
  const dialStyle = selections.dial || 'sunburst';
  const strapMaterial = selections.strapMaterial || 'leather';
  const metalStrap = /bracelet|mesh/.test(strapMaterial);
  const dialArt = (() => {
    if (dialStyle === 'guilloche') {
      return [0.86, 0.72, 0.58, 0.44, 0.3].map((k) => (
        <circle key={k} cx={cx} cy={cy} r={(R - 18) * k} fill="none" stroke={ink} strokeWidth={0.8} opacity={0.28} />
      ));
    }
    if (dialStyle === 'sunburst') {
      return Array.from({ length: 36 }, (_, i) => {
        const a = (i * Math.PI) / 18;
        return <line key={i} x1={cx} y1={cy} x2={cx + (R - 20) * Math.sin(a)} y2={cy - (R - 20) * Math.cos(a)}
          stroke={ink} strokeWidth={1} opacity={i % 2 ? 0.05 : 0.12} />;
      });
    }
    if (dialStyle === 'skeleton') {
      return [[-0.42, -0.3, 0.3], [0.45, 0.28, 0.36], [0.1, -0.52, 0.22]].map(([dx, dy, k], i) => (
        <g key={i}>
          <circle cx={cx + dx * R} cy={cy + dy * R} r={R * k} fill="rgba(0,0,0,.38)" stroke="#C9A85C" strokeWidth={1.4} />
          <circle cx={cx + dx * R} cy={cy + dy * R} r={R * k * 0.55} fill="none" stroke={ink} strokeWidth={2} strokeDasharray="4 5" opacity={0.8} />
          <circle cx={cx + dx * R} cy={cy + dy * R} r={4} fill="#C9A85C" />
        </g>
      ));
    }
    if (dialStyle === 'chronograph') {
      return [[-0.48, 0.12], [0.48, 0.12], [0, 0.52]].map(([dx, dy], i) => (
        <g key={i}>
          <circle cx={cx + dx * R} cy={cy + dy * R} r={R * 0.24} fill="rgba(0,0,0,.22)" stroke={ink} strokeWidth={1.2} opacity={0.9} />
          <line x1={cx + dx * R} y1={cy + dy * R} x2={cx + dx * R + R * 0.14} y2={cy + dy * R - R * 0.12} stroke="#C9A85C" strokeWidth={2} strokeLinecap="round" />
        </g>
      ));
    }
    return null; // minimalist: markers alone carry the dial
  })();
  const strapArt = metalStrap
    ? Array.from({ length: 9 }, (_, i) => (
        <g key={i} opacity={0.5}>
          <line x1={cx - 52} y1={26 + i * ((cy - R) / 4.6)} x2={cx + 52} y2={26 + i * ((cy - R) / 4.6)} stroke="rgba(0,0,0,.4)" strokeWidth={3} />
          <line x1={cx - 52} y1={cy + R + 8 + i * ((520 - cy - R) / 4.6)} x2={cx + 52} y2={cy + R + 8 + i * ((520 - cy - R) / 4.6)} stroke="rgba(0,0,0,.4)" strokeWidth={3} />
          <line x1={cx - 18} y1={8} x2={cx - 18} y2={cy - R + 26} stroke="rgba(0,0,0,.35)" strokeWidth={2.5} />
          <line x1={cx + 18} y1={8} x2={cx + 18} y2={cy - R + 26} stroke="rgba(0,0,0,.35)" strokeWidth={2.5} />
          <line x1={cx - 18} y1={cy + R - 26} x2={cx - 18} y2={512} stroke="rgba(0,0,0,.35)" strokeWidth={2.5} />
          <line x1={cx + 18} y1={cy + R - 26} x2={cx + 18} y2={512} stroke="rgba(0,0,0,.35)" strokeWidth={2.5} />
        </g>
      ))
    : strapMaterial === 'rubber'
      ? Array.from({ length: 7 }, (_, i) => (
          <g key={i} stroke="rgba(0,0,0,.35)" strokeWidth={4}>
            <line x1={cx - 44} y1={30 + i * 22} x2={cx + 44} y2={30 + i * 22} />
            <line x1={cx - 44} y1={cy + R + 22 + i * 22} x2={cx + 44} y2={cy + R + 22 + i * 22} />
          </g>
        ))
      : null;
  const hand = (angleDeg, len, w, color) => {
    const a = (angleDeg * Math.PI) / 180;
    return <line x1={cx} y1={cy} x2={cx + len * Math.sin(a)} y2={cy - len * Math.cos(a)} stroke={color} strokeWidth={w} strokeLinecap="round" />;
  };
  return (
    <svg viewBox="0 0 400 520" role="img" aria-label="Preview of your custom AUREVÉ watch" style={{ width: '100%', maxWidth: 380, display: 'block', margin: '0 auto' }}>
      <defs>
        <linearGradient id="aur-case" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={caseHi} /><stop offset="55%" stopColor={caseLo} /><stop offset="100%" stopColor={caseHi} />
        </linearGradient>
        <radialGradient id="aur-dial" cx="38%" cy="32%" r="80%">
          <stop offset="0%" stopColor={dial} stopOpacity={0.82} /><stop offset="100%" stopColor={dial} />
        </radialGradient>
        <linearGradient id="aur-strap" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={strap} /><stop offset="50%" stopColor={strap} stopOpacity={0.78} /><stop offset="100%" stopColor={strap} />
        </linearGradient>
      </defs>
      <rect x={cx - 52} y={8} width={104} height={cy - R + 26} rx={16} fill="url(#aur-strap)" />
      <rect x={cx - 52} y={cy + R - 26} width={104} height={520 - (cy + R - 26) - 8} rx={16} fill="url(#aur-strap)" />
      {strapArt}
      {!metalStrap && [0, 1, 2, 3].map((i) => <circle key={i} cx={cx} cy={cy + R + 34 + i * 30} r={5} fill="rgba(0,0,0,.35)" />)}
      {!metalStrap && strapMaterial !== 'rubber' && (<line x1={cx - 40} y1={16} x2={cx - 40} y2={cy - R + 18} stroke="rgba(234,226,211,.45)" strokeDasharray="5 6" />)}
      {!metalStrap && strapMaterial !== 'rubber' && (<line x1={cx + 40} y1={16} x2={cx + 40} y2={cy - R + 18} stroke="rgba(234,226,211,.45)" strokeDasharray="5 6" />)}
      {!metalStrap && strapMaterial !== 'rubber' && (<line x1={cx - 40} y1={cy + R - 18} x2={cx - 40} y2={504} stroke="rgba(234,226,211,.45)" strokeDasharray="5 6" />)}
      {!metalStrap && strapMaterial !== 'rubber' && (<line x1={cx + 40} y1={cy + R - 18} x2={cx + 40} y2={504} stroke="rgba(234,226,211,.45)" strokeDasharray="5 6" />)}
      <rect x={cx + R - 2} y={cy - 14} width={20} height={28} rx={5} fill="url(#aur-case)" />
      <circle cx={cx} cy={cy} r={R} fill="url(#aur-case)" />
      <circle cx={cx} cy={cy} r={R - 10} fill="none" stroke="rgba(0,0,0,.18)" strokeWidth={2} />
      <circle cx={cx} cy={cy} r={R - 18} fill="url(#aur-dial)" />
      {dialArt}
      {dialStyle === 'minimalist' ? markers.filter((_, i) => i % 3 === 0) : markers}
      <text x={cx} y={cy - R / 2.6} textAnchor="middle" fill={ink} fontFamily="Georgia, serif" fontSize={17} letterSpacing={5}>AUREVÉ</text>
      <text x={cx} y={cy + R / 2.1} textAnchor="middle" fill={ink} opacity={0.75} fontSize={9} letterSpacing={3}>
        {(byGroup.movement?.find((o) => o.value === selections.movement)?.label || 'AUTOMATIC').toUpperCase().slice(0, 22)}
      </text>
      {dialStyle !== 'chronograph' && dialStyle !== 'skeleton' && (
        <circle cx={cx} cy={cy + R / 3.1} r={R / 6.2} fill="none" stroke={ink} strokeWidth={1.6} opacity={0.65} />
      )}
      {hand(305, R * 0.52, 7, ink)}
      {hand(55, R * 0.76, 5, ink)}
      {hand(190, R * 0.82, 2, '#D6B36A')}
      <circle cx={cx} cy={cy} r={7} fill="#D6B36A" stroke={ink} strokeWidth={1.5} />
      <ellipse cx={cx - R / 2.6} cy={cy - R / 2.2} rx={R / 2.4} ry={R / 3.4} fill={`rgba(255,255,255,${sheen})`} transform={`rotate(-28 ${cx - R / 2.6} ${cy - R / 2.2})`} />
    </svg>
  );
}

export default function CustomizerView() {
  const router = useRouter();
  const [options, setOptions] = useState([]);
  const [basePrice, setBasePrice] = useState(0);
  const [selections, setSelections] = useState({});
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [configName, setConfigName] = useState('');
  const [saved, setSaved] = useState(null);
  const panelRef = useRef(null);
  const stageRef = useRef(null);

  useEffect(() => {
    api('/api/customizer')
      .then((d) => {
        const opts = d.options || [];
        setOptions(opts); setBasePrice(d.basePrice || 0);
        const sel = {};
        for (const [g] of GROUPS) { const first = opts.find((o) => o.group === g); if (first) sel[g] = first.value; }
        setSelections(sel);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const byGroup = useMemo(() => {
    const m = {};
    for (const o of options) (m[o.group] = m[o.group] || []).push(o);
    return m;
  }, [options]);
  const steps = useMemo(() => [...GROUPS.filter(([g]) => byGroup[g]?.length), ['review', 'Review', 'Your creation, complete']], [byGroup]);
  const chosen = (g) => byGroup[g]?.find((o) => o.value === selections[g]);
  const total = basePrice + GROUPS.reduce((s, [g]) => s + (chosen(g)?.priceDelta || 0), 0);
  const modelLabel = chosen('model')?.label || 'Signature';
  const [group, groupLabel, groupHint] = steps[Math.min(step, steps.length - 1)] || steps[0] || [];
  const isReview = group === 'review';
  const stepIndexOf = (g) => steps.findIndex(([s]) => s === g);

  /* GSAP step transition + gentle stage settle on selection change */
  useEffect(() => {
    if (loading || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.lx-step-anim', { opacity: 0, x: 34 }, { opacity: 1, x: 0, duration: 0.6, stagger: 0.06, ease: 'power3.out', clearProps: 'transform' });
    }, panelRef);
    return () => ctx.revert();
  }, [step, loading]);
  useEffect(() => {
    if (!stageRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(stageRef.current, { scale: 0.985, opacity: 0.75 }, { scale: 1, opacity: 1, duration: 0.55, ease: 'power2.out', clearProps: 'transform' });
  }, [selections]);

  function selectOption(group, value) {
    setSelections((prev) => {
      const next = { ...prev, [group]: value };
      // Keep the combination buildable: if the strap material change
      // invalidates the chosen strap colour, move to the first colour
      // the atelier can actually pair with it and say so.
      if (group === 'strapMaterial' || group === 'strapColor') {
        const material = byGroup.strapMaterial?.find((o) => o.value === next.strapMaterial);
        const colour = byGroup.strapColor?.find((o) => o.value === next.strapColor);
        if (material && colour && !strapColourValid(material, colour)) {
          const fallback = (byGroup.strapColor || []).find((o) => strapColourValid(material, o));
          if (fallback) {
            next.strapColor = fallback.value;
            toast(`Strap colour adjusted to ${fallback.label} — ${colour.label} pairs only with ${isMetalColour(colour) ? 'a metal bracelet or mesh' : 'a leather, rubber or fabric strap'}.`);
          }
        }
      }
      return next;
    });
    setSaved(null);
  }
  function resetConfig() {
    const sel = {};
    for (const [g] of GROUPS) { const first = byGroup[g]?.[0]; if (first) sel[g] = first.value; }
    setSelections(sel); setStep(0); setSaved(null); setConfigName('');
    toast('Configuration reset to the atelier starting point.');
  }
  async function saveConfig() {
    setBusy('save');
    try {
      const d = await post('/api/customizer', { selections, name: configName.trim() || `Custom AUREVÉ — ${modelLabel}` });
      setSaved(d);
      toast(`Configuration saved${d.totalPrice ? ` — ${fmtPKR(d.totalPrice)}` : ''}.`);
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(''); }
  }
  async function addToCart() {
    setBusy('cart');
    try {
      await post('/api/cart', { action: 'add', qty: 1, customConfig: selections, name: `Custom AUREVÉ — ${modelLabel}` });
      trackAnalytics('add_to_cart', { value: total });
      toast('Your custom AUREVÉ has been added to the cart.');
      router.push('/cart');
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(''); }
  }

  if (loading) return (
    <div className="lx-loading-note" aria-live="polite">
      <div className="lx-spinner" /><p>Preparing the atelier…</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.2rem', marginTop: '2rem' }}>
        <div className="lx-skel" style={{ height: 460 }} /><div className="lx-skel" style={{ height: 460 }} />
      </div>
    </div>
  );
  if (error || !options.length) return (
    <div className="lx-empty">
      <div className="lx-empty-mark"><AlertTriangle size={28} /></div>
      <h3>The atelier is resting</h3>
      <p role="alert">{error || 'The watch customizer is not available right now.'}</p>
      <div className="lx-empty-actions"><a className="lx-btn gold" href="/shop">Explore Ready-Made Pieces</a></div>
    </div>
  );

  return (
    <div className="lx-config">
      {/* ── Stage: honest illustrated preview ── */}
      <section className="lx-stage" aria-label="Your creation preview">
        <div className="lx-stage-ring" aria-hidden="true" />
        <div className="lx-stage-head">
          <span className="lx-eyebrow on-dark">Your Creation</span>
          <span className="badge badge-gold">Made to Order</span>
        </div>
        <div ref={stageRef}>
          <WatchPreview selections={selections} byGroup={byGroup} />
        </div>
        <p className="lx-stage-name">Custom AUREVÉ — {modelLabel}</p>
        <p className="lx-stage-price" aria-live="polite">{fmtPKR(total)}</p>
        <p className="lx-stage-note">
          Illustrated preview — dial, strap, case tone and proportions follow your choices;
          your finished piece is hand-assembled to order. The total mirrors our server pricing rules (base + option deltas) and is re-verified on the server when saved, added to your bag and checked out.
          Base {fmtPKR(basePrice)} + selected options.
        </p>
        <ul className="lx-stage-summary">
          {GROUPS.filter(([g]) => chosen(g)).map(([g, label]) => (
            <li key={g}><span>{label}</span><span>{chosen(g).label}</span></li>
          ))}
        </ul>
      </section>

      {/* ── Steps ── */}
      <section ref={panelRef} aria-label="Configure your watch">
        <ol className="lx-steps-rail" style={{ listStyle: 'none' }} aria-label="Customizer progress">
          {steps.map(([g, label], i) => (
            <li key={g} style={{ flex: 1, display: 'flex' }}>
              <button type="button" onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined}
                className={`lx-step-dot ${i === step ? 'active' : i < step ? 'done' : ''}`} style={{ flex: 1 }}>
                <span className="n">{i < step ? <Check size={15} /> : i + 1}</span>{label}
              </button>
            </li>
          ))}
        </ol>
        <div className="lx-progress" role="progressbar" aria-valuenow={Math.round(((step + 1) / steps.length) * 100)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
        </div>

        <div key={group}>
          <span className="lx-eyebrow lx-step-anim">Step {step + 1} of {steps.length}</span>
          <h2 className="lx-step-anim" style={{ fontFamily: 'var(--font-display)', fontWeight: 550, fontSize: 'clamp(1.9rem,3.6vw,2.6rem)', color: 'var(--forest)', margin: '.6rem 0 .3rem', lineHeight: 1.12 }}>
            {groupLabel}
          </h2>
          <p className="lx-step-anim" style={{ color: 'var(--muted-dark)' }}>{groupHint}</p>

          {!isReview ? (
            <div className="lx-option-grid" role="radiogroup" aria-label={groupLabel}>
              {(byGroup[group] || []).map((o) => {
                const active = selections[group] === o.value;
                const sw = colorFor(o, null);
                const invalid = group === 'strapColor'
                  && !strapColourValid(chosen('strapMaterial'), o);
                return (
                  <button key={o.value} type="button" role="radio" aria-checked={active} disabled={invalid}
                    className={`lx-option lx-step-anim ${active ? 'active' : ''}`}
                    style={invalid ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
                    title={invalid ? 'Not available with the selected strap material' : undefined}
                    onClick={() => selectOption(group, o.value)}>
                    {o.image
                      ? <img className="thumb" src={o.image} alt="" />
                      : sw ? <span className="sw" style={{ background: sw }} aria-hidden="true" />
                      : <span className="sw" style={{ background: 'linear-gradient(135deg,var(--emerald),var(--gold))', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--champagne)' }} aria-hidden="true"><Gem size={16} /></span>}
                    <span className="tx">
                      <strong>{o.label}</strong>
                      <span>{invalid
                        ? (isMetalColour(o) ? 'Requires a metal bracelet or mesh' : 'Requires a leather, rubber or fabric strap')
                        : o.priceDelta > 0 ? `+ ${fmtPKR(o.priceDelta)}` : o.priceDelta < 0 ? `− ${fmtPKR(Math.abs(o.priceDelta))}` : 'Included in base'}</span>
                    </span>
                    <span className="check" aria-hidden="true"><Check size={15} /></span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="lx-panel lx-step-anim" style={{ marginTop: '1.4rem' }}>
              <span className="lx-eyebrow">Final Review</span>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.8rem', fontWeight: 600, margin: '.6rem 0 .6rem' }}>
                Custom AUREVÉ — {modelLabel}
              </h3>
              {GROUPS.filter(([g]) => chosen(g)).map(([g, label]) => (
                <div key={g} className="lx-review-row">
                  <div><div className="k">{label}</div><div className="v">{chosen(g).label}</div></div>
                  <span style={{ display: 'inline-flex', gap: '.8rem', alignItems: 'center' }}>
                    <span className="d">{chosen(g).priceDelta ? `${chosen(g).priceDelta > 0 ? '+' : '−'} ${fmtPKR(Math.abs(chosen(g).priceDelta))}` : 'Included'}</span>
                    <button type="button" className="lx-btn ghost sm" onClick={() => setStep(stepIndexOf(g))}>Edit</button>
                  </span>
                </div>
              ))}
              <div className="lx-review-row">
                <div><div className="k">Base</div><div className="v">Atelier base price</div></div>
                <span className="d">{fmtPKR(basePrice)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: '1.1rem' }}>
                <span style={{ fontSize: '.72rem', letterSpacing: '.22em', textTransform: 'uppercase', fontWeight: 800, color: 'var(--muted-dark)' }}>Total</span>
                <span style={{ fontFamily: 'var(--font-head)', fontSize: '1.7rem', fontWeight: 700, color: 'var(--emerald)' }}>{fmtPKR(total)}</span>
              </div>
              <p className="lx-hint" style={{ lineHeight: 1.7 }}>
                Hand-assembled to order. Final price is confirmed on our server when added to cart and at checkout.
              </p>
              <div className="lx-field" style={{ marginTop: '1.2rem' }}>
                <label className="lx-label" htmlFor="config-name">Name this configuration (optional)</label>
                <input id="config-name" className="lx-input" value={configName}
                  onChange={(e) => setConfigName(e.target.value)} placeholder={`Custom AUREVÉ — ${modelLabel}`} />
              </div>
              {saved ? (
                <p className="lx-alert gold" role="status"><Check size={18} />
                  <span>Configuration saved{saved.totalPrice ? ` at ${fmtPKR(saved.totalPrice)}` : ''}.</span>
                </p>
              ) : null}
              <div style={{ display: 'flex', gap: '.7rem', flexWrap: 'wrap', marginTop: '1.3rem' }}>
                <button className="lx-btn gold" disabled={!!busy} onClick={addToCart}>
                  <ShoppingBag size={16} /> {busy === 'cart' ? 'Adding…' : 'Add to Cart'}
                </button>
                <button className="lx-btn ghost" disabled={!!busy} onClick={saveConfig}>
                  <Bookmark size={16} /> {busy === 'save' ? 'Saving…' : 'Save Configuration'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="lx-config-nav">
          {step > 0 && (
            <button className="lx-btn ghost" onClick={() => setStep(step - 1)}><ArrowLeft size={16} /> Back</button>
          )}
          {!isReview && (
            <button className="lx-btn gold" onClick={() => setStep(Math.min(steps.length - 1, step + 1))}>
              Continue to {steps[step + 1]?.[1]} <ArrowRight size={16} />
            </button>
          )}
          <button type="button" className="lx-btn ghost" onClick={resetConfig}>
            <RotateCcw size={15} /> Reset Configuration
          </button>
          <span className="total"><span>Running total</span><b aria-live="polite">{fmtPKR(total)}</b></span>
        </div>
      </section>
    </div>
  );
}
