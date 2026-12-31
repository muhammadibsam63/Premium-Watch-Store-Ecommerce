'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Heart, ShoppingBag, Zap, X, ChevronLeft, ChevronRight, Maximize2, Truck,
  ShieldCheck, RotateCcw, Star, ZoomIn, Check, Gem, Droplets, Cog, Lock,
  Scale, Plus, Rotate3d, Sparkles,
} from 'lucide-react';
import { fmtPKR, productPrice, discountPct } from '@/lib/utils';
import { useStore, api } from './StoreProvider';
import ProductCard, { readCompare, toggleCompare, COMPARE_EVENT } from './ProductCard';

const titleCase = (s) => String(s || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const SWATCH_WORDS = [
  [/emerald|green|forest/, '#052B21'], [/black|onyx|noir/, '#07120F'], [/ivory|cream|white|pearl/, '#F2E9D8'],
  [/champagne|gold/, '#C9A75D'], [/rose/, '#B76E5D'], [/navy|blue|midnight|azure/, '#1B2A4A'],
  [/brown|tan|cognac|chestnut|sand/, '#6B4226'], [/silver|grey|gray|steel/, '#B9BEC4'],
  [/burgundy|wine|red/, '#5C1A24'], [/purple|plum/, '#3E2A4A'],
];
const swatchFor = (label) => SWATCH_WORDS.find(([re]) => re.test(String(label || '').toLowerCase()))?.[1] || null;

/* Angle labels are shown ONLY when the image record itself says so —
   an explicit angle/view/label field, or alt text naming the view.
   Position in the gallery never implies an angle. */
const ANGLE_PATTERNS = [
  [/\bfront (view|angle|profile)\b|\bdial (view|close)/i, 'Front'],
  [/\bside (view|profile|angle)\b|\bprofile view\b/i, 'Side'],
  [/\b(case ?back|back view|rear view)\b/i, 'Case Back'],
  [/\bcrown\b/i, 'Crown'],
  [/\bbracelet\b/i, 'Bracelet'],
  [/\bstrap (detail|view|close)/i, 'Strap'],
  [/\bclasp\b/i, 'Clasp'],
  [/\b(macro|close[- ]?up|detail shot)\b/i, 'Macro'],
  [/\b(lifestyle|on (the )?wrist|wrist shot)\b/i, 'Lifestyle'],
  [/\b(packaging|presentation (case|box)|gift box)\b/i, 'Packaging'],
];
function angleLabel(im) {
  const explicit = im?.angle || im?.view || im?.label;
  if (explicit && String(explicit).trim()) return titleCase(explicit);
  const alt = String(im?.alt || '');
  return ANGLE_PATTERNS.find(([re]) => re.test(alt))?.[1] || null;
}

/* Genuine 360° frames only: a dedicated multi-angle frame field with
   at least 8 distinct frames. A single photograph is never rotated. */
function frames360Of(product) {
  const raw = product.frames360 || product.images360 || product.spinFrames || product.gallery360 || null;
  if (!Array.isArray(raw)) return null;
  const urls = [...new Set(raw.map((f) => (typeof f === 'string' ? f : f?.url)).filter(Boolean))];
  return urls.length >= 8 ? urls : null;
}

/* Estimated delivery window from the published policy: prepared within
   1 working day, delivered insured in 2–5 working days (Sundays off). */
function addWorkingDays(from, days) {
  const d = new Date(from);
  let added = 0;
  while (added < days) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) added += 1;
  }
  return d;
}
const fmtDay = (d) => d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });

const ATTR_GROUPS = [
  ['caseSize', 'Case Size'],
  ['dialColor', 'Dial Colour'],
  ['strapMaterial', 'Strap Material'],
  ['strapColor', 'Strap Colour'],
  ['caseMaterial', 'Case Material'],
  ['caseFinish', 'Case Finish'],
];

export default function ProductDetail({
  product, related = [], reviews = [], questions = [], rating,
  relatedRatings = {}, frequentlyBought = [], recommended = [], collection = null,
}) {
  const { addToCart, toggleWish, toast } = useStore();
  const [imgIdx, setImgIdx] = useState(0);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState('50% 50%');
  const [lightbox, setLightbox] = useState(false);
  const [variant, setVariant] = useState(
    () => product.variants?.find((v) => v.stock > 0) || product.variants?.[0] || null,
  );
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [wished, setWished] = useState(false);
  const [inCompare, setInCompare] = useState(false);
  const [tab, setTab] = useState('overview');
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', body: '' });
  const [question, setQuestion] = useState('');
  const [recent, setRecent] = useState([]);
  const [stickyVisible, setStickyVisible] = useState(false);
  const [mode360, setMode360] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);
  const rootRef = useRef(null);
  const mainImgRef = useRef(null);
  const tabRef = useRef(null);
  const buyRef = useRef(null);
  const stickyRef = useRef(null);
  const touchRef = useRef(null);
  const drag360Ref = useRef(null);

  const frames360 = useMemo(() => frames360Of(product), [product]);
  const base = productPrice(product);
  const price = base + (variant?.priceDelta || 0);
  const pct = discountPct(product);
  const stock = variant ? variant.stock : product.stock;
  const out = stock <= 0;
  const sku = variant?.sku || product.sku;
  const collectionName = collection?.name || titleCase(product.collectionSlug);

  /* Gallery: variant photograph leads when the variant carries one. */
  const images = useMemo(() => {
    const seen = new Set();
    const list = [];
    const push = (im) => {
      const url = typeof im === 'string' ? im : im?.url;
      if (!url || seen.has(url)) return;
      seen.add(url);
      list.push(typeof im === 'string' ? { url, alt: product.name } : im);
    };
    if (variant?.image) push(variant.image);
    (product.images || []).forEach(push);
    return list.length ? list : [{ url: '', alt: product.name }];
  }, [product, variant]);
  const safeIdx = Math.min(imgIdx, images.length - 1);
  const currentAngle = angleLabel(images[safeIdx]);

  const deliveryWindow = useMemo(() => {
    const now = new Date();
    return `${fmtDay(addWorkingDays(now, 2))} – ${fmtDay(addWorkingDays(now, 5))}`;
  }, []);

  /* Wishlist + compare initial state (guest or account, server-backed) */
  useEffect(() => {
    api('/api/wishlist')
      .then((d) => setWished((d.products || []).some((p) => p.slug === product.slug)))
      .catch(() => {});
    const sync = () => setInCompare(readCompare().some((x) => x.slug === product.slug));
    sync();
    window.addEventListener(COMPARE_EVENT, sync);
    return () => window.removeEventListener(COMPARE_EVENT, sync);
  }, [product.slug]);

  /* Recently viewed (localStorage slugs → real catalogue records) + analytics */
  useEffect(() => {
    let prior = [];
    try {
      prior = JSON.parse(localStorage.getItem('aureve_recent') || '[]');
      localStorage.setItem('aureve_recent', JSON.stringify([product.slug, ...prior.filter((s) => s !== product.slug)].slice(0, 8)));
    } catch {}
    api('/api/analytics', { method: 'POST', body: JSON.stringify({ type: 'product_view', productSlug: product.slug }) }).catch(() => {});
    const wanted = prior.filter((s) => s !== product.slug).slice(0, 4);
    if (wanted.length) {
      api('/api/products?limit=200')
        .then((d) => {
          const bySlug = new Map((d.products || []).map((p) => [p.slug, p]));
          setRecent(wanted.map((s) => bySlug.get(s)).filter(Boolean));
        })
        .catch(() => {});
    }
  }, [product.slug]);

  /* GSAP entrance + scroll reveals */
  useEffect(() => {
    const el = rootRef.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo('.lx-pd-anim', { opacity: 0, y: 36 }, { opacity: 1, y: 0, duration: 1, stagger: 0.09, ease: 'power3.out', clearProps: 'transform' });
      gsap.utils.toArray('.lx-scroll-anim').forEach((node) => {
        gsap.fromTo(node, { opacity: 0, y: 44 }, {
          opacity: 1, y: 0, duration: 1, ease: 'power3.out', clearProps: 'transform',
          scrollTrigger: { trigger: node, start: 'top 88%', once: true },
        });
      });
    }, el);
    return () => ctx.revert();
  }, []);

  /* Gallery transition + tab transition */
  useEffect(() => {
    // Cached images may finish before hydration, so onLoad never refires:
    // check completeness directly and keep a timed fallback so the loading
    // veil can never cover a loaded photograph.
    if (mainImgRef.current?.complete && mainImgRef.current.naturalWidth > 0) setImgLoaded(true);
    else setImgLoaded(false);
    const veilFallback = setTimeout(() => setImgLoaded(true), 2500);
    if (!mainImgRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => clearTimeout(veilFallback);
    gsap.fromTo(mainImgRef.current, { opacity: 0.3, scale: 1.035 },
      { opacity: 1, scale: zoom ? 2 : 1, duration: 0.65, ease: 'power2.out', clearProps: zoom ? '' : 'transform' });
    return () => clearTimeout(veilFallback);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeIdx, variant?.sku]);
  useEffect(() => {
    if (!tabRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(tabRef.current, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out', clearProps: 'transform' });
  }, [tab]);

  /* Sticky purchase bar: appears ONLY after the main purchase block has
     scrolled above the viewport; GSAP entrance/exit; never premature. */
  useEffect(() => {
    const target = buyRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([entry]) => setStickyVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0),
      { threshold: 0 },
    );
    io.observe(target);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const bar = stickyRef.current;
    if (!bar || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(bar, { y: stickyVisible ? 90 : 0, opacity: stickyVisible ? 0 : 1 },
      { y: 0, opacity: 1, duration: 0.55, ease: 'power3.out', clearProps: 'transform,opacity' });
  }, [stickyVisible]);

  /* Lightbox keyboard + scroll lock */
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setLightbox(false);
      if (e.key === 'ArrowRight') setImgIdx((i) => (i + 1) % images.length);
      if (e.key === 'ArrowLeft') setImgIdx((i) => (i - 1 + images.length) % images.length);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [lightbox, images.length]);

  /* Preload genuine 360 frames only when the viewer is opened */
  useEffect(() => {
    if (!mode360 || !frames360) return;
    frames360.forEach((src) => { const im = new Image(); im.src = src; });
  }, [mode360, frames360]);

  const stepImage = (dir) => { setZoom(false); setImgIdx((i) => (i + dir + images.length) % images.length); };

  const add = async (buyNow = false) => {
    setBusy(true);
    const ok = await addToCart({ slug: product.slug, variantSku: variant?.sku, qty }, { open: !buyNow });
    setBusy(false);
    if (ok && buyNow) window.location.href = '/checkout';
  };
  const addBundle = async () => {
    setBusy(true);
    let ok = await addToCart({ slug: product.slug, variantSku: variant?.sku, qty: 1 }, { open: false });
    for (const p of frequentlyBought) {
      if (p.stock > 0) ok = (await addToCart({ slug: p.slug, qty: 1 }, { open: false })) && ok;
    }
    setBusy(false);
    if (ok) toast('The pairing has been added to your bag.');
  };
  const onCompare = () => {
    const r = toggleCompare(product);
    if (r.full) toast('Compare holds up to 3 pieces — remove one first.', 'error');
    else toast(r.added ? 'Added to compare — open the shop tray to view side by side.' : 'Removed from compare.');
  };
  const submitReview = async (e) => {
    e.preventDefault();
    try {
      const d = await api('/api/reviews', { method: 'POST', body: JSON.stringify({ slug: product.slug, ...reviewForm }) });
      toast(d.message); setReviewForm({ rating: 5, title: '', body: '' });
    } catch (err) { toast(err.message === 'Please sign in to continue' ? 'Please sign in to write a review.' : err.message, 'error'); }
  };
  const submitQuestion = async (e) => {
    e.preventDefault();
    try {
      const d = await api('/api/questions', { method: 'POST', body: JSON.stringify({ slug: product.slug, question }) });
      toast(d.message); setQuestion('');
    } catch (err) { toast(err.message === 'Please sign in to continue' ? 'Please sign in to ask a question.' : err.message, 'error'); }
  };

  /* ── Variant attribute groups: valid combinations only ──────────────
     Choosing a value resolves to a real variant carrying it, preferring
     the closest match to the current selection and in-stock pieces. */
  const attrGroups = useMemo(() => {
    if (!product.variants?.length) return [];
    return ATTR_GROUPS.map(([field, label]) => {
      const values = [...new Set(product.variants.map((v) => v[field]).filter(Boolean))];
      return { field, label, values };
    }).filter((g) => g.values.length > 0);
  }, [product.variants]);

  const pickAttr = (field, value) => {
    const candidates = product.variants.filter((v) => v[field] === value);
    if (!candidates.length) return;
    const score = (v) => ATTR_GROUPS.reduce((s, [f]) => s + (variant && v[f] && v[f] === variant[f] ? 1 : 0), 0)
      + (v.stock > 0 ? 100 : 0);
    const best = [...candidates].sort((a, b) => score(b) - score(a))[0];
    setVariant(best);
    setQty(1);
    setImgIdx(0);
  };
  const attrAvailable = (field, value) =>
    product.variants.some((v) => v[field] === value && v.stock > 0);

  /* ── Specifications: verified record fields only, variant-aware ──── */
  const f = (field) => variant?.[field] || product[field] || '';
  const rows = (pairs) => pairs.filter(([, v]) => v && String(v).trim());
  const specGroups = [
    ['Overview', rows([
      ['Reference / SKU', sku],
      ['Collection', collectionName],
      ['Category', (product.categorySlugs || []).map(titleCase).join(', ')],
      ['For', product.gender ? titleCase(product.gender) : ''],
      ['Availability', out ? 'Out of stock' : `${stock} in the atelier`],
    ]), product.description],
    ['Technical', rows([
      ['Movement', product.movement],
      ['Water Resistance', product.waterResistance],
      ['Crystal', product.glass],
    ])],
    ['Movement', rows([['Movement', product.movement]])],
    ['Case', rows([
      ['Case Material', f('caseMaterial')],
      ['Case Finish', f('caseFinish')],
      ['Case Size', f('caseSize')],
    ])],
    ['Dial', rows([['Dial Colour', f('dialColor')]])],
    ['Crystal', rows([['Crystal', product.glass]])],
    ['Strap', rows([
      ['Strap Material', f('strapMaterial')],
      ['Strap Colour', f('strapColor')],
    ])],
    ['Water Resistance', rows([['Water Resistance', product.waterResistance]])],
    ['Dimensions', rows([['Case Size', f('caseSize')]])],
  ].filter(([, r, text]) => r.length || text);

  const materialChips = [
    f('caseMaterial') && [Gem, f('caseMaterial')],
    product.movement && [Cog, product.movement],
    product.glass && [Sparkles, product.glass],
    product.waterResistance && [Droplets, product.waterResistance],
  ].filter(Boolean);

  const verifiedCount = reviews.filter((r) => r.verifiedPurchase).length;
  const distribution = [5, 4, 3, 2, 1].map((n) => ({
    n, count: reviews.filter((r) => Math.round(r.rating) === n).length,
  }));

  /* ── Editorial chapters: THE MOVEMENT / CASE / DIAL / STRAP / CRAFT ──
     Every line is read from this reference's own record (variant-aware);
     a chapter with no genuine data is omitted, never filled in. */
  const chapterImg = (i) => images[i % Math.max(1, images.length)]?.url || collection?.image || '';
  const chapters = [
    product.movement && {
      key: 'movement', label: 'The Movement', title: product.movement,
      body: `The ${product.movement.toLowerCase()} movement is regulated before casing and inspected again before the piece is sealed${product.warranty ? ` — covered by ${product.warranty.toLowerCase().startsWith('2') ? 'a ' : ''}${product.warranty}` : ''}.`,
      rows: rows([['Movement', product.movement], ['Crystal', product.glass], ['Water Resistance', product.waterResistance], ['Warranty', product.warranty]]),
    },
    (f('caseMaterial') || f('caseSize')) && {
      key: 'case', label: 'The Case', title: [f('caseSize'), f('caseMaterial')].filter(Boolean).join(' · '),
      body: `A ${[f('caseSize'), f('caseMaterial')?.toLowerCase()].filter(Boolean).join(' ')} case${f('caseFinish') ? ` in a ${f('caseFinish').toLowerCase()} finish` : ''}, polished and brushed by hand, then inspected twice before dispatch.`,
      rows: rows([['Case Size', f('caseSize')], ['Case Material', f('caseMaterial')], ['Case Finish', f('caseFinish')], ['Water Resistance', product.waterResistance]]),
    },
    f('dialColor') && {
      key: 'dial', label: 'The Dial', title: `${f('dialColor')} Dial`,
      body: `A ${f('dialColor').toLowerCase()} dial drawn in the Emerald Royal language of the house — Swiss editorial restraint, champagne-gold accents, nothing decorative without purpose${product.glass ? `, protected by ${product.glass.toLowerCase()}` : ''}.`,
      rows: rows([['Dial Colour', f('dialColor')], ['Crystal', product.glass], ['Collection', collectionName]]),
    },
    (f('strapMaterial') || f('strapColor')) && {
      key: 'strap', label: 'The Strap', title: [f('strapColor'), f('strapMaterial')].filter(Boolean).join(' '),
      body: `${[f('strapColor'), f('strapMaterial')?.toLowerCase()].filter(Boolean).join(' ')} — chosen for how it ages on the wrist and balanced against the case so the piece sits exactly where it should.`,
      rows: rows([['Strap Material', f('strapMaterial')], ['Strap Colour', f('strapColor')]]),
    },
    {
      key: 'craft', label: 'The Craft', title: 'Inspected Twice. Sealed Once.',
      body: product.story || 'Each reference is regulated, pressure-tested to its rated specification and inspected twice before dispatch, arriving in the Emerald Royal presentation case with warranty card and care guide. Final specifications are confirmed on your order.',
      rows: rows([['Reference / SKU', sku], ['Collection', collectionName], ['Availability', out ? 'Out of stock' : `${stock} in the atelier`], ['Warranty', product.warranty]]),
    },
  ].filter(Boolean);

  const buyButtons = (compact = false) => (
    <>
      <button className="lx-btn gold" onClick={() => add(false)} disabled={busy || out} tabIndex={compact && !stickyVisible ? -1 : undefined}>
        <ShoppingBag size={17} /> {out ? 'Sold Out' : busy ? 'Adding…' : 'Add to Bag'}
      </button>
      <button className="lx-btn" onClick={() => add(true)} disabled={busy || out} tabIndex={compact && !stickyVisible ? -1 : undefined}>
        <Zap size={17} /> Buy Now
      </button>
    </>
  );

  return (
    <div ref={rootRef} className="lx-scope">
      <section className="lx-pd">
        <div className="container-wide">
          <nav className="lx-crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/shop">Shop</Link><span className="sep">/</span>
            {product.collectionSlug && (
              <><Link href={`/collections/${product.collectionSlug}`}>{collectionName}</Link><span className="sep">/</span></>
            )}
            <span aria-current="page">{product.name}</span>
          </nav>

          <div className="lx-pd-grid">
            {/* ── Immersive gallery ── */}
            <div className="lx-gallery lx-pd-anim">
              {mode360 && frames360 ? (
                <div className="lx-360" role="slider" tabIndex={0}
                  aria-label="360 degree view — drag or use arrow keys to rotate"
                  aria-valuemin={0} aria-valuemax={frames360.length - 1} aria-valuenow={frameIdx}
                  aria-valuetext={`Frame ${frameIdx + 1} of ${frames360.length}`}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') setFrameIdx((i) => (i + 1) % frames360.length);
                    if (e.key === 'ArrowLeft') setFrameIdx((i) => (i - 1 + frames360.length) % frames360.length);
                  }}
                  onPointerDown={(e) => { drag360Ref.current = { x: e.clientX, frame: frameIdx }; e.currentTarget.setPointerCapture(e.pointerId); }}
                  onPointerMove={(e) => {
                    const d = drag360Ref.current;
                    if (!d) return;
                    const step = Math.round((e.clientX - d.x) / 14);
                    setFrameIdx(((d.frame + step) % frames360.length + frames360.length) % frames360.length);
                  }}
                  onPointerUp={() => { drag360Ref.current = null; }}
                  onPointerCancel={() => { drag360Ref.current = null; }}>
                  <img src={frames360[frameIdx]} alt={`${product.name} — 360° frame ${frameIdx + 1}`} draggable={false} />
                  <span className="lx-pd-angle">360° · Drag to Rotate</span>
                  <span className="lx-pd-counter">{frameIdx + 1} / {frames360.length}</span>
                </div>
              ) : (
                <div className={`lx-pd-main ${zoom ? 'zoom' : ''}`} role="button" tabIndex={0}
                  aria-label={zoom ? 'Exit image zoom. Arrow keys change image.' : 'Zoom product image. Arrow keys change image.'}
                  aria-pressed={zoom}
                  onClick={() => setZoom(!zoom)}
                  onMouseMove={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setZoomOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setZoom(!zoom); }
                    if (e.key === 'ArrowRight' && images.length > 1) stepImage(1);
                    if (e.key === 'ArrowLeft' && images.length > 1) stepImage(-1);
                  }}
                  onTouchStart={(e) => { touchRef.current = e.touches[0].clientX; }}
                  onTouchEnd={(e) => {
                    if (touchRef.current == null || images.length < 2) return;
                    const dx = e.changedTouches[0].clientX - touchRef.current;
                    if (Math.abs(dx) > 48) stepImage(dx < 0 ? 1 : -1);
                    touchRef.current = null;
                  }}>
                  <span className={`lx-img-loading ${imgLoaded ? 'done' : ''}`} aria-hidden="true">
                    <span className="lx-spinner" />
                  </span>
                  <img ref={mainImgRef} src={images[safeIdx]?.url} alt={images[safeIdx]?.alt || product.name}
                    style={zoom ? { transformOrigin: zoomOrigin } : undefined}
                    onLoad={() => setImgLoaded(true)} />
                  <div className="lx-pd-badges">
                    {product.limited && <span className="badge badge-gold">Limited Edition</span>}
                    {product.newArrival && <span className="badge">New Arrival</span>}
                    {product.bestseller && <span className="badge badge-gold">Best Seller</span>}
                    {pct > 0 && <span className="badge badge-red">Save {pct}%</span>}
                    {out && <span className="badge badge-red">Sold Out</span>}
                  </div>
                  <button className="lx-pd-tool fs" aria-label="View fullscreen"
                    onClick={(e) => { e.stopPropagation(); setLightbox(true); }}><Maximize2 size={18} /></button>
                  {images.length > 1 && (
                    <>
                      <button className="lx-pd-tool prev" aria-label="Previous image"
                        onClick={(e) => { e.stopPropagation(); stepImage(-1); }}><ChevronLeft /></button>
                      <button className="lx-pd-tool next" aria-label="Next image"
                        onClick={(e) => { e.stopPropagation(); stepImage(1); }}><ChevronRight /></button>
                    </>
                  )}
                  <span className="lx-pd-zoom-hint"><ZoomIn size={14} /> {zoom ? 'Tap to reset' : 'Tap to magnify'}</span>
                  {currentAngle && <span className="lx-pd-angle">{currentAngle}</span>}
                  {images.length > 1 && <span className="lx-pd-counter">{safeIdx + 1} / {images.length}</span>}
                </div>
              )}

              {frames360 && (
                <div className="lx-gallery-mode" role="group" aria-label="Gallery mode">
                  <button className={`lx-btn sm ${!mode360 ? 'gold' : 'ghost'}`} aria-pressed={!mode360}
                    onClick={() => setMode360(false)}>Photographs</button>
                  <button className={`lx-btn sm ${mode360 ? 'gold' : 'ghost'}`} aria-pressed={mode360}
                    onClick={() => setMode360(true)}><Rotate3d size={15} /> 360° View</button>
                </div>
              )}

              {!mode360 && images.length > 1 && (
                <div className="lx-thumbs" role="group" aria-label="Product images">
                  {images.map((im, i) => {
                    const label = angleLabel(im);
                    return (
                      <button key={`${im.url}-${i}`} className={i === safeIdx ? 'active' : ''}
                        onClick={() => { setZoom(false); setImgIdx(i); }}
                        aria-label={label ? `View ${label.toLowerCase()} image` : `View image ${i + 1} of ${images.length}`}
                        aria-pressed={i === safeIdx}>
                        <img src={im.url} alt={im.alt || product.name} loading="lazy" />
                        {label && <span className="thumb-label">{label}</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ── Editorial info panel ── */}
            <div className="lx-pd-info">
              <span className="lx-eyebrow lx-pd-anim">{collectionName} Collection</span>
              <h1 className="lx-pd-anim">{product.name}</h1>
              <p className="lx-pd-ref lx-pd-anim">
                <span>Ref. <b>{sku}</b></span>
                {product.movement && <span>{product.movement}</span>}
                {f('caseSize') && <span>{f('caseSize')}</span>}
              </p>
              <div className="lx-pd-rating lx-pd-anim">
                {rating?.count > 0 ? (
                  <>
                    <span className="stars" aria-label={`Rated ${rating.avg} out of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} size={16} fill={n <= Math.round(rating.avg) ? 'currentColor' : 'none'} />
                      ))}
                    </span>
                    <span><b style={{ color: 'var(--emerald)' }}>{rating.avg}</b> · {rating.count} approved review{rating.count > 1 ? 's' : ''}
                      {verifiedCount > 0 ? ` · ${verifiedCount} verified purchase${verifiedCount > 1 ? 's' : ''}` : ''}</span>
                  </>
                ) : <span>No reviews yet — be the first verified owner to share.</span>}
              </div>

              <div className="lx-pd-price lx-pd-anim">
                <span className="now">{fmtPKR(price)}</span>
                {pct > 0 && <><span className="was">{fmtPKR(product.price + (variant?.priceDelta || 0))}</span>
                  <span className="badge save">Save {pct}%</span></>}
                <span className="note">Cash on Delivery available · Insured nationwide delivery{price >= 300000 ? ' · complimentary on this piece' : ''}</span>
              </div>

              {product.description && <p className="lx-pd-desc lx-pd-anim">{product.description}</p>}

              {materialChips.length > 0 && (
                <div className="lx-pd-materials lx-pd-anim">
                  {materialChips.map(([Icon, label]) => (
                    <span key={label} className="lx-material-chip"><Icon size={15} /> {label}</span>
                  ))}
                </div>
              )}

              {/* Customization — real variant attributes only */}
              {attrGroups.map(({ field, label, values }) => (
                <div key={field} className="lx-attr-group lx-pd-anim">
                  <p className="lx-variant-label">{label} — <b>{variant?.[field] || 'Select'}</b></p>
                  {values.length > 1 ? (
                    <div className="lx-variant-row" role="group" aria-label={`Choose ${label.toLowerCase()}`}>
                      {values.map((value) => {
                        const available = attrAvailable(field, value);
                        const sw = /Color/.test(field) ? swatchFor(value) : null;
                        return (
                          <button key={value}
                            className={`lx-variant-chip ${variant?.[field] === value ? 'active' : ''}`}
                            disabled={!available} aria-pressed={variant?.[field] === value}
                            onClick={() => pickAttr(field, value)}>
                            {sw && <span className="lx-variant-swatch" style={{ background: sw }} aria-hidden="true" />}
                            {value}{available ? '' : ' — Sold out'}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="lx-attr-static">{values[0]}</span>
                  )}
                </div>
              ))}
              {!attrGroups.some((g) => g.field === 'strapMaterial' || g.field === 'strapColor')
                && (f('strapMaterial') || f('strapColor')) && (
                <div className="lx-attr-group lx-pd-anim">
                  <p className="lx-variant-label">Strap — <b>{[f('strapColor'), f('strapMaterial')].filter(Boolean).join(' ')}</b></p>
                  <span className="lx-attr-static">
                    {swatchFor(f('strapColor')) && (
                      <span className="lx-variant-swatch" style={{ background: swatchFor(f('strapColor')) }} aria-hidden="true" />
                    )}
                    {[f('strapColor'), f('strapMaterial')].filter(Boolean).join(' ')} · fitted as shown
                  </span>
                </div>
              )}
              {!attrGroups.some((g) => g.field === 'dialColor') && f('dialColor') && (
                <div className="lx-attr-group lx-pd-anim">
                  <p className="lx-variant-label">Dial Colour — <b>{f('dialColor')}</b></p>
                  <span className="lx-attr-static">
                    {swatchFor(f('dialColor')) && (
                      <span className="lx-variant-swatch" style={{ background: swatchFor(f('dialColor')) }} aria-hidden="true" />
                    )}
                    {f('dialColor')}
                  </span>
                </div>
              )}
              {variant?.label && (
                <p className="lx-hint lx-pd-anim" style={{ marginTop: '1rem' }}>
                  Selected configuration: <b>{variant.label}</b> · Ref. {variant.sku}
                  {variant.priceDelta ? ` · ${variant.priceDelta > 0 ? '+' : '−'}${fmtPKR(Math.abs(variant.priceDelta))} vs standard` : ''}
                </p>
              )}

              <div ref={buyRef} className="lx-pd-buy lx-pd-anim">
                <span className="lx-qty" aria-label="Quantity">
                  <button aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
                  <span aria-live="polite">{qty}</span>
                  <button aria-label="Increase quantity" disabled={out || qty >= stock} onClick={() => setQty(Math.min(Math.max(1, stock), qty + 1))}>+</button>
                </span>
                {buyButtons()}
                <button className={`lx-wish-btn lx-wish-btn-text ${wished ? 'active' : ''}`} aria-pressed={wished}
                  onClick={async () => { const v = await toggleWish(product.slug); if (v !== null) setWished(v); }}>
                  <Heart size={18} fill={wished ? 'currentColor' : 'none'} /> {wished ? 'Saved to Wishlist' : 'Add to Wishlist'}
                </button>
                <button className={`lx-wish-btn lx-wish-btn-text ${inCompare ? 'active' : ''}`} aria-pressed={inCompare} onClick={onCompare}>
                  <Scale size={17} /> {inCompare ? 'In Compare' : 'Compare'}
                </button>
              </div>

              <div className="lx-pd-stock lx-pd-anim">
                <span className={`stock-dot ${out ? 'out' : stock <= (product.lowStockThreshold || 3) ? 'low' : ''}`}>
                  {out ? 'Out of stock' : stock <= (product.lowStockThreshold || 3) ? `Only ${stock} left in the atelier` : 'In stock — ships insured'}
                </span>
                {product.limited && !out && <span className="badge badge-gold">Numbered run</span>}
              </div>
              <p className="lx-pd-delivery lx-pd-anim">
                <Truck size={17} style={{ color: 'var(--gold-muted)' }} />
                <span>Estimated delivery <b>{deliveryWindow}</b> · insured, signature on arrival (2–5 working days)</span>
              </p>
              <p className="lx-pd-paynote lx-pd-anim">
                <Lock size={17} />
                <span><b>Cash on Delivery</b> — pay in cash when your timepiece arrives; nothing is charged now.
                  Online card payment is not available yet.</span>
              </p>

              <div className="lx-assurance lx-pd-anim">
                {[[Truck, 'Insured Delivery', 'Free above PKR 300,000'],
                  [ShieldCheck, product.warranty || 'Warranty', 'International coverage'],
                  [RotateCcw, '14-Day Returns', 'Unworn, in original case']].map(([Icon, t, d]) => (
                  <div key={t}><Icon size={22} /><strong>{t}</strong><span>{d}</span></div>
                ))}
              </div>
            </div>
          </div>

          {/* ── Full-width editorial storytelling ── */}
          <section className="lx-story-band lx-scroll-anim" aria-label={`The story of ${product.name}`}>
            {images[0]?.url && <img className="bg" src={images[0].url} alt="" aria-hidden="true" loading="lazy" />}
            <div className="lx-story-inner">
              <span className="lx-eyebrow on-dark">The {collectionName} Story</span>
              <h2>Composed in emerald, <em>finished by hand</em></h2>
              <p>{product.story || product.description}</p>
              <p style={{ marginTop: '1rem' }}>
                Catalogue photography is illustrative of the reference; the specification record below is taken
                from this piece itself, and final specifications are confirmed on your order.
              </p>
            </div>
          </section>
          <div className="lx-chapters">
            {chapters.map((ch, i) => (
              <article key={ch.key} className={`lx-chapter lx-scroll-anim ${i % 2 ? 'rev' : ''}`}>
                <div className="lx-chapter-media">
                  {chapterImg(i) && <img src={chapterImg(i)} alt={`${product.name} — ${ch.label.toLowerCase()}`} loading="lazy" decoding="async" style={{ objectPosition: `${50 + (i % 3 - 1) * 18}% ${42 + (i % 2) * 16}%` }} />}
                  <span className="lx-chapter-num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                </div>
                <div className="lx-chapter-body">
                  <span className="lx-eyebrow">{ch.label}</span>
                  <h3>{ch.title}</h3>
                  <p>{ch.body}</p>
                  {ch.rows.length > 0 && (
                    <dl className="lx-chapter-rows">
                      {ch.rows.map(([k, v]) => (
                        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
                      ))}
                    </dl>
                  )}
                  {ch.key === 'craft' && (
                    <Link className="pc-details-link" href="/craftsmanship">Inside the Atelier <ChevronRight size={13} /></Link>
                  )}
                </div>
              </article>
            ))}
          </div>

          {/* ── Tabs ── */}
          <div className="lx-scroll-anim" style={{ marginTop: 'clamp(3rem,6vw,5rem)' }}>
            <div className="lx-tabs" role="tablist" aria-label="Product details">
              {[['overview', 'Overview'], ['specs', 'Specifications'], ['shipping', 'Shipping, Warranty & Returns'],
                ['reviews', `Reviews (${reviews.length})`], ['qa', `Questions (${questions.length})`]].map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={`lx-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{label}</button>
              ))}
            </div>
            <div ref={tabRef} key={tab}>
              {tab === 'overview' && (
                <div className="lx-spec-wrap">
                  <div className="lx-prose" style={{ margin: 0 }}>
                    {product.description && <p>{product.description}</p>}
                    {product.story && <p>{product.story}</p>}
                    <p>Each reference is regulated, pressure-tested and inspected twice before dispatch, arriving in
                      the Emerald Royal presentation case with warranty card and care guide.</p>
                  </div>
                  <div className="lx-craft-card">
                    <span className="lx-eyebrow on-dark">The Atelier Standard</span>
                    <h3>Inspected twice.<br /><em style={{ color: 'var(--champagne)' }}>Sealed once.</em></h3>
                    <ul>
                      <li><Check size={16} /> Regulated before casing</li>
                      <li><Check size={16} /> Pressure-tested to its rated specification</li>
                      <li><Check size={16} /> Final specifications confirmed on your order</li>
                      <li><Check size={16} /> Insured delivery, Cash on Delivery nationwide</li>
                    </ul>
                  </div>
                </div>
              )}
              {tab === 'specs' && (
                <div className="lx-spec-groups">
                  {specGroups.map(([title, specRows, text], i) => (
                    <details key={title} className="lx-spec-group" open={i === 0}>
                      <summary>{title}<span className="plus" aria-hidden="true"><Plus size={16} /></span></summary>
                      <div className="body">
                        {text && <p>{text}</p>}
                        <dl className="lx-spec-rows">
                          {specRows.map(([k, v]) => (
                            <div key={k} className="lx-spec-row"><dt>{k}</dt><dd>{v}</dd></div>
                          ))}
                        </dl>
                      </div>
                    </details>
                  ))}
                  <details className="lx-spec-group">
                    <summary>Care<span className="plus" aria-hidden="true"><Plus size={16} /></span></summary>
                    <div className="body">
                      <p>Keep the piece away from magnets and harsh chemicals, rinse after salt-water exposure
                        within its rated resistance, and store it in its presentation case. Leather straps prefer
                        to rest a day between wears.</p>
                      <p><Link href="/watch-care">Full watch-care guide</Link></p>
                    </div>
                  </details>
                </div>
              )}
              {tab === 'shipping' && (
                <div className="lx-spec-groups">
                  <details className="lx-spec-group" open>
                    <summary>Shipping &amp; Delivery<span className="plus" aria-hidden="true"><Plus size={16} /></span></summary>
                    <div className="body">
                      <p>Orders are prepared within 1 working day and delivered insured in <b>2–5 working days</b> nationwide
                        (estimated <b>{deliveryWindow}</b> for an order placed today), signature on arrival.</p>
                      <p>Standard PKR 2,500 · Express PKR 6,000 · Complimentary standard shipping above PKR 300,000.
                        Cash on Delivery is available across Pakistan. <Link href="/shipping-policy">Shipping policy</Link></p>
                    </div>
                  </details>
                  <details className="lx-spec-group" open>
                    <summary>Warranty<span className="plus" aria-hidden="true"><Plus size={16} /></span></summary>
                    <div className="body">
                      <p>{product.warranty || 'Covered by the AUREVÉ warranty'} covering movement defects.
                        <Link href="/warranty"> Warranty details</Link></p>
                    </div>
                  </details>
                  <details className="lx-spec-group" open>
                    <summary>Returns<span className="plus" aria-hidden="true"><Plus size={16} /></span></summary>
                    <div className="body">
                      <p>Unworn pieces in their original presentation case, with warranty card and protective films
                        intact, may be returned within <b>14 days</b> of delivery for a full refund.
                        <Link href="/return-policy"> Return policy</Link></p>
                    </div>
                  </details>
                </div>
              )}
              {tab === 'reviews' && (
                <div>
                  {reviews.length > 0 && rating?.count > 0 && (
                    <div className="lx-review-summary">
                      <div>
                        <div className="big">{rating.avg}</div>
                        <span className="stars" aria-label={`Rated ${rating.avg} of 5`}>
                          {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={16} fill={n <= Math.round(rating.avg) ? 'currentColor' : 'none'} />)}
                        </span>
                        <p className="lx-hint">{rating.count} approved review{rating.count > 1 ? 's' : ''}
                          {verifiedCount > 0 ? ` · ${verifiedCount} verified` : ''}</p>
                      </div>
                      <div className="lx-dist" aria-label="Rating distribution">
                        {distribution.map(({ n, count }) => (
                          <div key={n} className="lx-dist-row">
                            <span>{n}★</span>
                            <span className="bar"><i style={{ width: `${reviews.length ? (count / reviews.length) * 100 : 0}%` }} /></span>
                            <span>{count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="lx-review-grid">
                    <div>
                      {reviews.length ? reviews.map((r) => (
                        <article key={r._id} className="lx-review-card">
                          <span className="stars" aria-label={`Rated ${r.rating} of 5`}>
                            {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={15} fill={n <= r.rating ? 'currentColor' : 'none'} />)}
                          </span>
                          {r.title && <h3>{r.title}</h3>}
                          <p>{r.body}</p>
                          <div className="lx-review-meta">{r.authorName}
                            {r.verifiedPurchase && <span className="badge badge-green"><ShieldCheck size={12} /> Verified Purchase</span>}
                          </div>
                        </article>
                      )) : (
                        <div className="lx-empty">
                          <div className="lx-empty-mark"><Star size={28} /></div>
                          <h3>No reviews yet</h3>
                          <p>Verified owner reviews will appear here — nothing is published without moderation.</p>
                        </div>
                      )}
                    </div>
                    <form className="lx-panel" onSubmit={submitReview}>
                      <span className="lx-eyebrow">Owner Voices</span>
                      <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.7rem', fontWeight: 600, margin: '.6rem 0 1.2rem' }}>Write a Review</h3>
                      <div className="lx-field">
                        <span className="lx-label" id="rv-rating-label">Your Rating</span>
                        <div className="lx-star-pick" role="radiogroup" aria-labelledby="rv-rating-label">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button key={n} type="button" role="radio" aria-checked={reviewForm.rating === n}
                              className={n <= reviewForm.rating ? 'on' : ''} aria-label={`${n} star${n > 1 ? 's' : ''}`}
                              onClick={() => setReviewForm({ ...reviewForm, rating: n })}>
                              <Star size={26} fill={n <= reviewForm.rating ? 'currentColor' : 'none'} />
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="lx-field"><label className="lx-label" htmlFor="rv-title">Title</label>
                        <input id="rv-title" className="lx-input" value={reviewForm.title} onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })} /></div>
                      <div className="lx-field"><label className="lx-label" htmlFor="rv-body">Your Review</label>
                        <textarea id="rv-body" className="lx-textarea" required value={reviewForm.body} onChange={(e) => setReviewForm({ ...reviewForm, body: e.target.value })} /></div>
                      <button className="lx-btn gold block">Submit Review</button>
                      <p className="lx-hint">Reviews are moderated; verified purchases are labelled.</p>
                    </form>
                  </div>
                </div>
              )}
              {tab === 'qa' && (
                <div className="lx-review-grid">
                  <div>
                    {questions.length ? questions.map((q) => (
                      <article key={q._id} className="lx-qa-card">
                        <p className="q">{q.question}</p>
                        <p className="lx-hint">Asked by {q.authorName}</p>
                        {q.answer && <p className="a"><span className="badge badge-gold">Atelier</span><br />{q.answer}</p>}
                      </article>
                    )) : (
                      <div className="lx-empty">
                        <div className="lx-empty-mark"><Gem size={28} /></div>
                        <h3>No questions yet</h3>
                        <p>Ask the atelier anything about this reference — sizing, movement, delivery.</p>
                      </div>
                    )}
                  </div>
                  <form className="lx-panel" onSubmit={submitQuestion}>
                    <span className="lx-eyebrow">Ask the Atelier</span>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.7rem', fontWeight: 600, margin: '.6rem 0 1.2rem' }}>Your Question</h3>
                    <div className="lx-field">
                      <label className="lx-label" htmlFor="qa-q">Question</label>
                      <textarea id="qa-q" className="lx-textarea" required value={question}
                        onChange={(e) => setQuestion(e.target.value)} placeholder="Sizing, movement, delivery…" />
                    </div>
                    <button className="lx-btn gold block">Send Question</button>
                    <p className="lx-hint">Answered questions are published here for future owners.</p>
                  </form>
                </div>
              )}
            </div>
          </div>

          {/* ── Product FAQ — answers are the published house policy ── */}
          <section className="lx-faq lx-scroll-anim" aria-label={`Questions about the ${product.name}`}>
            <div className="lx-rail-head">
              <div>
                <span className="lx-eyebrow">Before You Decide</span>
                <h2>Questions, <em>Answered Plainly</em></h2>
              </div>
              <Link className="lx-btn ghost sm" href="/faq">All Questions</Link>
            </div>
            <div className="lx-spec-groups">
              {[
                ['How long will delivery take, and what does it cost?',
                  <>Orders are prepared within 1 working day and delivered insured in <b>2–5 working days</b> nationwide
                    (estimated <b>{deliveryWindow}</b> for an order placed today), with signature on arrival.
                    Standard shipping is PKR 2,500, express PKR 6,000, and standard shipping is complimentary on
                    orders above PKR 300,000. <Link href="/shipping-policy">Shipping policy</Link></>],
                ['Can I pay when the watch arrives?',
                  <>Yes — <b>Cash on Delivery</b> is available across Pakistan. Nothing is charged now; you pay in cash
                    when your timepiece is handed to you. Please keep your phone reachable, as our courier confirms
                    before arrival. Online card payment is not available yet.</>],
                ['What if it is not right for me?',
                  <>Unworn pieces in their original presentation case, with warranty card and protective films intact,
                    may be returned within <b>14 days</b> of delivery for a full refund. Refunds are issued within
                    5–7 working days of inspection (bank transfer for Cash on Delivery orders).
                    <Link href="/return-policy"> Return policy</Link></>],
                ['What does the warranty cover?',
                  <>{product.warranty || 'Every AUREVÉ watch carries a 2-year international warranty'} covering movement
                    and manufacturing defects from the date of purchase, including water-resistance failure within
                    the rated specification{product.waterResistance ? <> ({product.waterResistance} on this reference)</> : null}.
                    Accidental damage, misuse, unauthorised repairs and normal strap wear are not covered.
                    <Link href="/warranty"> Warranty details</Link></>],
                ...(product.glass ? [[
                  'What crystal protects the dial?',
                  <>{product.glass} — fitted over the dial and inspected before the piece is sealed in its
                    presentation case with warranty card and care guide.</>,
                ]] : []),
                ['Is the piece in the photographs the exact specification I receive?',
                  <>Catalogue photography is illustrative of the reference; the specification record on this page is
                    taken from this piece itself, and final specifications are confirmed on your order before dispatch.</>],
              ].map(([q, a], i) => (
                <details key={q} className="lx-spec-group" open={i === 0}>
                  <summary>{q}<span className="plus" aria-hidden="true"><Plus size={16} /></span></summary>
                  <div className="body"><p>{a}</p></div>
                </details>
              ))}
            </div>
          </section>

          {/* Frequently bought together — real order co-purchase data only */}
          {frequentlyBought.length > 0 && (
            <div className="lx-scroll-anim" style={{ margin: 'clamp(3rem,6vw,5rem) 0 0' }}>
              <div className="lx-rail-head">
                <div>
                  <span className="lx-eyebrow">From Real Orders</span>
                  <h2>Frequently Bought <em>Together</em></h2>
                  <p className="lx-hint">Pieces owners most often ordered alongside the {product.name}.</p>
                </div>
                <button className="lx-btn gold" onClick={addBundle} disabled={busy || out}>
                  <ShoppingBag size={16} /> {busy ? 'Adding…' : 'Add the Pairing to Bag'}
                </button>
              </div>
              <div className="lx-related-grid">
                {frequentlyBought.slice(0, 4).map((p) => <ProductCard key={p.slug} product={p} rating={relatedRatings[p.slug]} />)}
              </div>
            </div>
          )}

          {related.length > 0 && (
            <div className="lx-scroll-anim" style={{ margin: 'clamp(3rem,6vw,5rem) 0' }}>
              <div className="lx-rail-head">
                <div><span className="lx-eyebrow">Continue</span><h2>You May Also <em>Admire</em></h2></div>
                {product.collectionSlug && (
                  <Link className="lx-btn ghost sm" href={`/collections/${product.collectionSlug}`}>The Full Collection</Link>
                )}
              </div>
              <div className="lx-related-grid">
                {related.slice(0, 4).map((p) => <ProductCard key={p.slug} product={p} rating={relatedRatings[p.slug]} />)}
              </div>
            </div>
          )}

          {recommended.length > 0 && (
            <div className="lx-scroll-anim" style={{ margin: '0 0 clamp(3rem,6vw,5rem)' }}>
              <div className="lx-rail-head">
                <div><span className="lx-eyebrow">Recommended</span><h2>From the Wider <em>House</em></h2></div>
                <Link className="lx-btn ghost sm" href="/shop">The Full Boutique</Link>
              </div>
              <div className="lx-related-grid">
                {recommended.slice(0, 4).map((p) => <ProductCard key={p.slug} product={p} rating={relatedRatings[p.slug]} />)}
              </div>
            </div>
          )}

          {recent.length > 0 && (
            <div className="lx-scroll-anim" style={{ margin: '0 0 clamp(3rem,6vw,5rem)' }}>
              <div className="lx-rail-head">
                <div><span className="lx-eyebrow">Your Trail</span><h2>Recently <em>Viewed</em></h2></div>
              </div>
              <div className="lx-related-grid">
                {recent.map((p) => <ProductCard key={p.slug} product={p} rating={relatedRatings[p.slug]} />)}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Sticky purchase bar — IntersectionObserver-gated, safe-area aware */}
      <div ref={stickyRef} className={`lx-sticky-buy ${stickyVisible ? 'visible' : ''}`}
        aria-hidden={!stickyVisible}>
        <div className="container-wide lx-sticky-buy-inner">
          <div className="who">
            {images[0]?.url && <img src={images[0].url} alt="" />}
            <div style={{ minWidth: 0 }}>
              <span className="name">{product.name}</span>
              <span className="price" style={{ display: 'block' }}>{fmtPKR(price)}
                {pct > 0 && <span className="price-old">{fmtPKR(product.price + (variant?.priceDelta || 0))}</span>}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '.6rem' }}>{buyButtons(true)}</div>
        </div>
      </div>

      {lightbox && (
        <div className="lx-lightbox" role="dialog" aria-modal="true" aria-label={`${product.name} fullscreen`}
          onClick={() => setLightbox(false)}>
          <button className="lx-pd-tool close" aria-label="Close fullscreen"><X size={24} /></button>
          {images.length > 1 && (
            <>
              <button className="lx-pd-tool prev" aria-label="Previous image"
                onClick={(e) => { e.stopPropagation(); stepImage(-1); }}><ChevronLeft /></button>
              <button className="lx-pd-tool next" aria-label="Next image"
                onClick={(e) => { e.stopPropagation(); stepImage(1); }}><ChevronRight /></button>
            </>
          )}
          <img src={images[safeIdx]?.url} alt={images[safeIdx]?.alt || product.name} onClick={(e) => e.stopPropagation()} />
          <p className="cap">{product.name}{currentAngle ? ` · ${currentAngle}` : ''} · {safeIdx + 1} / {images.length}</p>
        </div>
      )}
    </div>
  );
}
