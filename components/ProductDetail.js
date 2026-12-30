'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Heart, ShoppingBag, Zap, X, ChevronLeft, ChevronRight, Maximize2, Truck,
  ShieldCheck, RotateCcw, Star, ZoomIn, Check, Gem, Droplets, Cog,
} from 'lucide-react';
import { fmtPKR, productPrice, discountPct } from '@/lib/utils';
import { useStore, api } from './StoreProvider';
import ProductCard from './ProductCard';

const titleCase = (s) => String(s || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());


const SWATCH_WORDS = [
  [/emerald|green|forest/, '#063D32'], [/black|onyx|noir/, '#17181a'], [/ivory|cream|white|pearl/, '#EAE2D3'],
  [/champagne|gold/, '#D6B36A'], [/rose/, '#B76E5D'], [/navy|blue|midnight|azure/, '#1B2A4A'],
  [/brown|tan|cognac|chestnut|sand/, '#6B4226'], [/silver|grey|gray|steel/, '#B9BEC4'],
];
function swatchFor(label) {
  const s = String(label || '').toLowerCase();
  return SWATCH_WORDS.find(([re]) => re.test(s))?.[1] || '#9B9B8B';
}

export default function ProductDetail({ product, related, reviews, questions, rating, relatedRatings = {} }) {
  const { addToCart, toggleWish, toast } = useStore();
  const [imgIdx, setImgIdx] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [variant, setVariant] = useState(product.variants?.[0] || null);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [wished, setWished] = useState(false);
  const [tab, setTab] = useState('specs');
  const [reviewForm, setReviewForm] = useState({ rating: 5, title: '', body: '' });
  const [question, setQuestion] = useState('');
  const [recent, setRecent] = useState([]);
  const rootRef = useRef(null);
  const mainImgRef = useRef(null);
  const tabRef = useRef(null);

  const base = productPrice(product);
  const price = base + (variant?.priceDelta || 0);
  const pct = discountPct(product);
  const stock = variant ? variant.stock : product.stock;
  const out = stock <= 0;
  const images = product.images?.length
    ? product.images.filter((im, i, arr) => im?.url && arr.findIndex((x) => x.url === im.url) === i)
    : [{ url: '', alt: product.name }];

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
      api('/api/products')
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
      gsap.fromTo('.lx-pd-anim', { opacity: 0, y: 36 }, { opacity: 1, y: 0, duration: 1, stagger: 0.1, ease: 'power3.out', clearProps: 'transform' });
      gsap.utils.toArray('.lx-scroll-anim').forEach((node) => {
        gsap.fromTo(node, { opacity: 0, y: 44 }, {
          opacity: 1, y: 0, duration: 1, ease: 'power3.out', clearProps: 'transform',
          scrollTrigger: { trigger: node, start: 'top 88%', once: true },
        });
      });
    }, el);
    return () => ctx.revert();
  }, []);

  /* Gallery crossfade + tab transition */
  useEffect(() => {
    if (!mainImgRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(mainImgRef.current, { opacity: 0.35, scale: zoom ? 1.9 : 1.04 }, { opacity: 1, scale: zoom ? 1.9 : 1, duration: 0.65, ease: 'power2.out', clearProps: zoom ? '' : 'transform' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imgIdx]);
  useEffect(() => {
    if (!tabRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(tabRef.current, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out', clearProps: 'transform' });
  }, [tab]);

  /* Lightbox keyboard */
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

  const add = async (buyNow = false) => {
    setBusy(true);
    const ok = await addToCart({ slug: product.slug, variantSku: variant?.sku, qty }, { open: !buyNow });
    setBusy(false);
    if (ok && buyNow) window.location.href = '/checkout';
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

  /* Specifications — actual record fields only; missing fields are omitted, never invented */
  const specs = [
    ['Reference / SKU', product.sku],
    ['Collection', titleCase(product.collectionSlug)],
    ['Movement', product.movement],
    ['Case Material', product.caseMaterial],
    ['Case Size', product.caseSize],
    ['Dial Colour', product.dialColor],
    ['Strap', [product.strapColor, product.strapMaterial].filter(Boolean).join(' ')],
    ['Crystal', product.glass],
    ['Water Resistance', product.waterResistance],
    ['Warranty', product.warranty],
  ].filter(([, v]) => v && String(v).trim());

  const materialChips = [
    product.caseMaterial && [Gem, product.caseMaterial],
    product.movement && [Cog, product.movement],
    product.waterResistance && [Droplets, product.waterResistance],
  ].filter(Boolean);

  return (
    <div ref={rootRef} className="lx-scope">
      <section className="lx-pd">
        <div className="container-wide">
          <nav className="lx-crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/shop">Shop</Link><span className="sep">/</span>
            <Link href={`/collections/${product.collectionSlug}`}>{titleCase(product.collectionSlug)}</Link><span className="sep">/</span>
            <span aria-current="page">{product.name}</span>
          </nav>

          <div className="lx-pd-grid">
            {/* ── Gallery ── */}
            <div className="lx-gallery lx-pd-anim">
              <div className={`lx-pd-main ${zoom ? 'zoom' : ''}`} role="button" tabIndex={0}
                aria-label={zoom ? 'Exit image zoom' : 'Zoom product image'} aria-pressed={zoom}
                onClick={() => setZoom(!zoom)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setZoom(!zoom); } }}>
                <img ref={mainImgRef} src={images[imgIdx]?.url} alt={images[imgIdx]?.alt || product.name} />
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
                      onClick={(e) => { e.stopPropagation(); setImgIdx((imgIdx - 1 + images.length) % images.length); }}><ChevronLeft /></button>
                    <button className="lx-pd-tool next" aria-label="Next image"
                      onClick={(e) => { e.stopPropagation(); setImgIdx((imgIdx + 1) % images.length); }}><ChevronRight /></button>
                  </>
                )}
                <span className="lx-pd-zoom-hint"><ZoomIn size={14} /> {zoom ? 'Tap to reset' : 'Tap to zoom'}</span>
                {images.length > 1 && <span className="lx-pd-counter">{imgIdx + 1} / {images.length}</span>}
              </div>
              {images.length > 1 && (
                <div className="lx-thumbs" role="group" aria-label="Product images">
                  {images.map((im, i) => (
                    <button key={i} className={i === imgIdx ? 'active' : ''} onClick={() => setImgIdx(i)}
                      aria-label={`View image ${i + 1} of ${images.length}`} aria-pressed={i === imgIdx}>
                      <img src={im.url} alt={im.alt || product.name} loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* ── Info ── */}
            <div className="lx-pd-info">
              <span className="lx-eyebrow lx-pd-anim">{titleCase(product.collectionSlug)} Collection</span>
              <h1 className="lx-pd-anim">{product.name}</h1>
              <p className="lx-pd-ref lx-pd-anim">
                <span>Ref. <b>{product.sku}</b></span>
                {product.movement && <span>{product.movement}</span>}
                {product.caseSize && <span>{product.caseSize}</span>}
              </p>
              <div className="lx-pd-rating lx-pd-anim">
                {rating?.count > 0 ? (
                  <>
                    <span className="stars" aria-label={`Rated ${rating.avg} out of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} size={16} fill={n <= Math.round(rating.avg) ? 'currentColor' : 'none'} />
                      ))}
                    </span>
                    <span><b style={{ color: 'var(--emerald)' }}>{rating.avg}</b> · {rating.count} verified review{rating.count > 1 ? 's' : ''}</span>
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

              {product.variants?.length > 0 && (
                <div className="lx-pd-anim">
                  <p className="lx-variant-label">Colour / Strap — <b>{variant?.label || 'Select'}</b></p>
                  <div className="lx-variant-row" role="group" aria-label="Choose a variant">
                    {product.variants.map((v) => (
                      <button key={v.sku} className={`lx-variant-chip ${variant?.sku === v.sku ? 'active' : ''}`}
                        disabled={v.stock <= 0} aria-pressed={variant?.sku === v.sku}
                        onClick={() => { setVariant(v); setQty(1); }}>
                        <span className="lx-variant-swatch" style={{ background: swatchFor(v.strapColor || v.dialColor) }} aria-hidden="true" />
                        {v.label}{v.priceDelta ? ` (${v.priceDelta > 0 ? '+' : '−'}${fmtPKR(Math.abs(v.priceDelta))})` : ''}{v.stock <= 0 ? ' — Sold out' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="lx-pd-buy lx-pd-anim">
                <span className="lx-qty" aria-label="Quantity">
                  <button aria-label="Decrease quantity" disabled={qty <= 1} onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
                  <span aria-live="polite">{qty}</span>
                  <button aria-label="Increase quantity" disabled={out || qty >= stock} onClick={() => setQty(Math.min(Math.max(1, stock), qty + 1))}>+</button>
                </span>
                <button className="lx-btn gold" onClick={() => add(false)} disabled={busy || out}>
                  <ShoppingBag size={17} /> {out ? 'Sold Out' : busy ? 'Adding…' : 'Add to Bag'}
                </button>
                <button className="lx-btn" onClick={() => add(true)} disabled={busy || out}>
                  <Zap size={17} /> Buy Now
                </button>
                <button className={`lx-wish-btn lx-wish-btn-text ${wished ? 'active' : ''}`} aria-pressed={wished}
                  onClick={async () => { const v = await toggleWish(product.slug); if (v !== null) setWished(v); }}>
                  <Heart size={18} fill={wished ? 'currentColor' : 'none'} /> {wished ? 'Saved to Wishlist' : 'Add to Wishlist'}
                </button>
              </div>
              <div className="lx-pd-stock lx-pd-anim">
                <span className={`stock-dot ${out ? 'out' : stock <= 3 ? 'low' : ''}`}>
                  {out ? 'Out of stock' : stock <= 3 ? `Only ${stock} left in the atelier` : 'In stock — ships insured'}
                </span>
                {product.limited && !out && <span className="badge badge-gold">Numbered run — never restocked</span>}
              </div>

              <div className="lx-assurance lx-pd-anim">
                {[[Truck, 'Insured Delivery', 'Free above PKR 300,000'],
                  [ShieldCheck, product.warranty || 'Warranty', 'International coverage'],
                  [RotateCcw, '14-Day Returns', 'Unworn, no questions']].map(([Icon, t, d]) => (
                  <div key={t}><Icon size={22} /><strong>{t}</strong><span>{d}</span></div>
                ))}
              </div>

              {product.story && (
                <div className="lx-pd-story lx-pd-anim">
                  <span className="lx-eyebrow">The Story</span>
                  <p style={{ marginTop: '.7rem' }}>{product.story}</p>
                </div>
              )}
            </div>
          </div>

          {/* ── Tabs ── */}
          <div className="lx-scroll-anim" style={{ marginTop: 'clamp(3rem,6vw,5rem)' }}>
            <div className="lx-tabs" role="tablist" aria-label="Product details">
              {[['specs', 'Specifications'], ['craft', 'Craftsmanship'], ['shipping', 'Shipping & Warranty'],
                ['reviews', `Reviews (${reviews.length})`], ['qa', `Questions (${questions.length})`]].map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} className={`lx-tab ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>{label}</button>
              ))}
            </div>
            <div ref={tabRef} key={tab}>
              {tab === 'specs' && (
                <div className="lx-spec-wrap">
                  <table className="lx-spec-table">
                    <caption>Reference {product.sku}</caption>
                    <tbody>{specs.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody>
                  </table>
                  <div className="lx-craft-card">
                    <span className="lx-eyebrow on-dark">The Atelier Standard</span>
                    <h3>Inspected twice.<br /><em style={{ color: 'var(--champagne)' }}>Sealed once.</em></h3>
                    <p>Each reference is regulated, pressure-tested and inspected twice before dispatch, arriving in the Emerald Royal presentation case with warranty card and care guide.</p>
                    <ul>
                      <li><Check size={16} /> Regulated before casing</li>
                      <li><Check size={16} /> Pressure-tested to its rated specification</li>
                      <li><Check size={16} /> Final specifications confirmed on your order</li>
                    </ul>
                  </div>
                </div>
              )}
              {tab === 'craft' && (
                <div className="lx-spec-wrap">
                  <div className="lx-prose">
                    <p>{product.story || product.description}</p>
                    <p>Dial lacquered and cured, indices applied by hand, hands set under magnification — then the movement is regulated, the case polished, and the finished piece pressure-tested before a second inspection seals it for dispatch.</p>
                    <p>Catalogue photography is illustrative; the specification table on this page is taken from this reference&rsquo;s own record, and final specifications are confirmed on your order.</p>
                  </div>
                  <div className="lx-craft-card">
                    <span className="lx-eyebrow on-dark">Materials of Record</span>
                    <h3>Composed, <em style={{ color: 'var(--champagne)' }}>not assembled.</em></h3>
                    <ul>
                      {specs.filter(([k]) => ['Case Material', 'Dial Colour', 'Strap', 'Crystal', 'Movement'].includes(k))
                        .map(([k, v]) => <li key={k}><Check size={16} /> <span><b>{k}:</b> {v}</span></li>)}
                    </ul>
                    <Link className="lx-btn light sm" href="/craftsmanship" style={{ marginTop: '1.4rem' }}>Inside the Atelier</Link>
                  </div>
                </div>
              )}
              {tab === 'shipping' && (
                <div className="lx-prose" style={{ margin: 0 }}>
                  <p><strong>Delivery:</strong> Insured nationwide delivery in 2–5 working days. Complimentary above PKR 300,000; otherwise PKR 2,500 standard / PKR 6,000 express. Cash on Delivery available across Pakistan.</p>
                  <p><strong>Returns:</strong> Unworn pieces in original packaging may be returned within 14 days for a full refund. <Link href="/return-policy">Return policy</Link></p>
                  <p><strong>Warranty:</strong> {product.warranty || 'Covered by the AUREVÉ warranty'} covering movement defects. <Link href="/warranty">Warranty details</Link></p>
                </div>
              )}
              {tab === 'reviews' && (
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
                          {r.verifiedPurchase && <span className="badge badge-green">Verified Purchase</span>}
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

          {related.length > 0 && (
            <div className="lx-scroll-anim" style={{ margin: 'clamp(3rem,6vw,5rem) 0' }}>
              <div className="lx-rail-head">
                <div><span className="lx-eyebrow">Continue</span><h2>You May Also <em>Admire</em></h2></div>
                <Link className="lx-btn ghost sm" href={`/collections/${product.collectionSlug}`}>The Full Collection</Link>
              </div>
              <div className="lx-related-grid">
                {related.slice(0, 4).map((p) => <ProductCard key={p.slug} product={p} rating={relatedRatings[p.slug]} />)}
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

      {/* Sticky buy bar — clears the mobile bottom nav */}
      <div className="lx-sticky-buy">
        <div className="container-wide lx-sticky-buy-inner">
          <div className="who">
            <img src={images[0]?.url} alt="" />
            <div style={{ minWidth: 0 }}>
              <span className="name">{product.name}</span>
              <span className="price" style={{ display: 'block' }}>{fmtPKR(price)}
                {pct > 0 && <span className="price-old">{fmtPKR(product.price + (variant?.priceDelta || 0))}</span>}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '.6rem' }}>
            <button className="lx-btn ghost" onClick={() => add(true)} disabled={busy || out}>Buy Now</button>
            <button className="lx-btn gold" onClick={() => add(false)} disabled={busy || out}>
              <ShoppingBag size={16} /> {out ? 'Sold Out' : busy ? 'Adding…' : 'Add to Bag'}
            </button>
          </div>
        </div>
      </div>

      {lightbox && (
        <div className="lx-lightbox" role="dialog" aria-modal="true" aria-label={`${product.name} fullscreen`}
          onClick={() => setLightbox(false)}>
          <button className="lx-pd-tool close" aria-label="Close fullscreen"><X size={24} /></button>
          {images.length > 1 && (
            <>
              <button className="lx-pd-tool prev" aria-label="Previous image"
                onClick={(e) => { e.stopPropagation(); setImgIdx((imgIdx - 1 + images.length) % images.length); }}><ChevronLeft /></button>
              <button className="lx-pd-tool next" aria-label="Next image"
                onClick={(e) => { e.stopPropagation(); setImgIdx((imgIdx + 1) % images.length); }}><ChevronRight /></button>
            </>
          )}
          <img src={images[imgIdx]?.url} alt={images[imgIdx]?.alt || product.name} onClick={(e) => e.stopPropagation()} />
          <p className="cap">{product.name} · {imgIdx + 1} / {images.length}</p>
        </div>
      )}
    </div>
  );
}
