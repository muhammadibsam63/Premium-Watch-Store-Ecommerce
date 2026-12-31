'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Heart, Eye, ShoppingBag, X, Star, ArrowRight, Scale } from 'lucide-react';
import { fmtPKR, productPrice, discountPct } from '@/lib/utils';
import { useStore } from './StoreProvider';

/* ── Compare tray state (shared by shop, product page and cards) ──────
   Persisted in localStorage as light snapshots; the shop resolves each
   slug against the live catalogue so prices/stock shown there are
   current, falling back to the snapshot only off-catalogue. */
export const COMPARE_KEY = 'aureve_compare';
export const COMPARE_EVENT = 'aureve-compare-change';
export const COMPARE_MAX = 3;

export function compareSnapshot(p) {
  return {
    slug: p.slug, name: p.name, image: p.images?.[0]?.url || '',
    price: productPrice(p), collectionSlug: p.collectionSlug || '',
    movement: p.movement || '', caseMaterial: p.caseMaterial || '',
    caseSize: p.caseSize || '', dialColor: p.dialColor || '',
    strapMaterial: p.strapMaterial || '', strapColor: p.strapColor || '',
    waterResistance: p.waterResistance || '', stock: p.stock ?? null,
  };
}
export function readCompare() {
  try {
    const list = JSON.parse(localStorage.getItem(COMPARE_KEY) || '[]');
    return Array.isArray(list) ? list.filter((x) => x && x.slug).slice(0, COMPARE_MAX) : [];
  } catch { return []; }
}
export function writeCompare(list) {
  try { localStorage.setItem(COMPARE_KEY, JSON.stringify(list.slice(0, COMPARE_MAX))); } catch {}
  try { window.dispatchEvent(new CustomEvent(COMPARE_EVENT, { detail: list })); } catch {}
}
/** Toggle a product in/out of compare. Returns { list, added, full }. */
export function toggleCompare(product) {
  const list = readCompare();
  const has = list.some((x) => x.slug === product.slug);
  if (has) {
    const next = list.filter((x) => x.slug !== product.slug);
    writeCompare(next);
    return { list: next, added: false, full: false };
  }
  if (list.length >= COMPARE_MAX) return { list, added: false, full: true };
  const next = [...list, compareSnapshot(product)];
  writeCompare(next);
  return { list: next, added: true, full: false };
}

const titleCase = (s) => String(s || '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export default function ProductCard({ product, rating }) {
  const { addToCart, toggleWish, toast } = useStore();
  const [wished, setWished] = useState(false);
  const [quick, setQuick] = useState(false);
  const [busy, setBusy] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [inCompare, setInCompare] = useState(false);
  const price = productPrice(product);
  const pct = discountPct(product);
  const out = product.stock <= 0;
  const primary = product.images?.[0];
  /* Hover secondary image only when a genuine second photograph exists. */
  const secondary = product.images?.[1]?.url && product.images[1].url !== primary?.url ? product.images[1] : null;
  const collection = titleCase(product.collectionSlug);

  useEffect(() => {
    const sync = () => setInCompare(readCompare().some((x) => x.slug === product.slug));
    sync();
    window.addEventListener(COMPARE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(COMPARE_EVENT, sync); window.removeEventListener('storage', sync); };
  }, [product.slug]);

  /* Quick-view keyboard close */
  useEffect(() => {
    if (!quick) return;
    const onKey = (e) => e.key === 'Escape' && setQuick(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [quick]);

  const onWish = async (e) => { e?.preventDefault(); const v = await toggleWish(product.slug); if (v !== null) setWished(v); };
  const onAdd = async () => { setBusy(true); await addToCart({ slug: product.slug }); setBusy(false); };
  const onCompare = () => {
    const r = toggleCompare(product);
    if (r.full) toast(`Compare holds up to ${COMPARE_MAX} pieces — remove one first.`, 'error');
    else toast(r.added ? `${product.name} added to compare` : `${product.name} removed from compare`);
  };

  /* At most two badges — priority to availability, then saving, then
     editorial flags — so the photograph and wishlist disc stay clear. */
  const badgeList = [
    out && <span key="out" className="badge badge-red">Sold Out</span>,
    pct > 0 && <span key="save" className="badge badge-red">Save {pct}%</span>,
    product.limited && <span key="limited" className="badge badge-gold">Limited</span>,
    product.newArrival && <span key="new" className="badge">New Arrival</span>,
    product.bestseller && <span key="best" className="badge badge-gold">Best Seller</span>,
  ].filter(Boolean).slice(0, 2);
  const badges = <>{badgeList}</>;
  /* Spec line from real catalogue data only. */
  const specLine = [product.caseSize, product.movement,
    product.dialColor && `${product.dialColor} dial`].filter(Boolean).join(' · ');

  return (
    <>
      <article className={`product-card ${out ? 'is-out' : ''}`}>
        <div className="pc-media">
          <Link href={`/product/${product.slug}`} aria-label={product.name}>
            {primary?.url && (
              <img className={`pc-img-main ${imgLoaded ? 'loaded' : ''}`} src={primary.url}
                alt={primary.alt || product.name} loading="lazy" decoding="async" onLoad={() => setImgLoaded(true)}
                ref={(el) => { if (el && el.complete && el.naturalWidth > 0 && !imgLoaded) setImgLoaded(true); }} />
            )}
            {secondary && <img className="pc-img-alt" src={secondary.url} alt="" loading="lazy" aria-hidden="true" />}
          </Link>
          <span className="pc-shine" aria-hidden="true" />
          <div className="pc-badges">{badges}</div>
          <button className={`pc-wish ${wished ? 'active' : ''}`} onClick={onWish}
            aria-label={`${wished ? 'Remove' : 'Save'} ${product.name} ${wished ? 'from' : 'to'} wishlist`} aria-pressed={wished}>
            <Heart size={17} fill={wished ? 'currentColor' : 'none'} />
          </button>
          <button className={`pc-compare ${inCompare ? 'active' : ''}`} onClick={onCompare}
            aria-label={`${inCompare ? 'Remove' : 'Add'} ${product.name} ${inCompare ? 'from' : 'to'} comparison`} aria-pressed={inCompare}>
            <Scale size={16} />
          </button>
          <div className="pc-quick">
            <button className="btn pc-quick-view" onClick={() => setQuick(true)}><Eye size={15} /> Quick View</button>
            <button className={`btn pc-quick-compare ${inCompare ? 'active' : ''}`} onClick={onCompare} aria-pressed={inCompare}
              aria-label={`${inCompare ? 'Remove' : 'Add'} ${product.name} ${inCompare ? 'from' : 'to'} comparison`}>
              <Scale size={15} /> Compare
            </button>
            <button className="btn btn-gold" onClick={onAdd} disabled={busy || out}>
              <ShoppingBag size={15} /> {out ? 'Sold Out' : busy ? 'Adding…' : 'Add to Bag'}
            </button>
          </div>
        </div>
        <div className="pc-body">
          {collection && <span className="pc-col">{collection}</span>}
          <Link href={`/product/${product.slug}`} className="pc-name" title={product.name}>{product.name}</Link>
          {specLine && <span className="pc-meta" title={specLine}>{specLine}</span>}
          {product.description && <span className="pc-desc">{product.description}</span>}
          <span className="pc-extra">{[product.glass, product.waterResistance && `${product.waterResistance} water resistance`, product.warranty].filter(Boolean).join(' · ')}</span>
          {rating?.count > 0 && (
            <span className="stars" aria-label={`Rated ${rating.avg} of 5 from ${rating.count} approved reviews`}>
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} size={12} fill={i < Math.round(rating.avg) ? 'currentColor' : 'none'} />
              ))}
              <span className="pc-rating-num">{rating.avg} ({rating.count})</span>
            </span>
          )}
          <div className="pc-foot">
            <span className="pc-prices">
              <span className="price">{fmtPKR(price)}</span>
              {pct > 0 && <span className="price-old">{fmtPKR(product.price)}</span>}
            </span>
            <span className={`stock-dot ${out ? 'out' : product.stock <= 3 ? 'low' : ''}`}>
              {out ? 'Out of stock' : product.stock <= 3 ? `Only ${product.stock} left` : 'In stock'}
            </span>
          </div>
          <Link href={`/product/${product.slug}`} className="pc-details-link" aria-label={`View details of ${product.name}`}>
            <span>View Details</span> <ArrowRight size={13} className="pc-details-arrow" aria-hidden="true" />
          </Link>
        </div>
      </article>

      {quick && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label={`Quick view ${product.name}`} onClick={() => setQuick(false)}>
          <div className="modal pc-modal" onClick={(e) => e.stopPropagation()}>
            <button className="icon-btn pc-modal-close" onClick={() => setQuick(false)} aria-label="Close quick view"><X /></button>
            <div className="pc-modal-grid">
              <div className="pc-modal-media">
                {primary?.url && <img src={primary.url} alt={primary.alt || product.name} />}
                {product.limited && <span className="badge badge-gold pc-modal-badge">Limited Edition</span>}
              </div>
              <div className="pc-modal-body">
                {collection && <span className="eyebrow">{collection}</span>}
                <h3>{product.name}</h3>
                <p className="muted small">{[product.sku && `Ref. ${product.sku}`, product.caseMaterial, product.waterResistance].filter(Boolean).join(' · ')}</p>
                {rating?.count > 0 && (
                  <span className="stars" aria-label={`Rated ${rating.avg} of 5`}>
                    {Array.from({ length: 5 }).map((_, i) => <Star key={i} size={13} fill={i < Math.round(rating.avg) ? 'currentColor' : 'none'} />)}
                    <span className="pc-rating-num">{rating.avg} ({rating.count} reviews)</span>
                  </span>
                )}
                {product.description && <p className="pc-modal-desc">{product.description}</p>}
                <ul className="pc-modal-specs">
                  {product.caseSize && <li><span>Case</span><strong>{product.caseSize}{product.caseMaterial ? ` · ${product.caseMaterial}` : ''}</strong></li>}
                  {product.movement && <li><span>Movement</span><strong>{product.movement}</strong></li>}
                  {product.dialColor && <li><span>Dial</span><strong>{product.dialColor}</strong></li>}
                  {(product.strapMaterial || product.strapColor) && (
                    <li><span>Strap</span><strong>{[product.strapColor, product.strapMaterial].filter(Boolean).join(' ')}</strong></li>
                  )}
                  <li><span>Availability</span><strong>{out ? 'Out of stock' : product.stock <= 3 ? `Only ${product.stock} remaining` : 'In stock'}</strong></li>
                </ul>
                <p className="pc-modal-price">
                  <span className="price">{fmtPKR(price)}</span>
                  {pct > 0 && <><span className="price-old">{fmtPKR(product.price)}</span><span className="badge badge-red">Save {pct}%</span></>}
                </p>
                <div className="flex gap-sm wrap">
                  <button className="btn btn-gold" onClick={onAdd} disabled={busy || out}>
                    <ShoppingBag size={16} /> {out ? 'Sold Out' : busy ? 'Adding…' : 'Add to Bag'}
                  </button>
                  <button className="btn btn-ghost" onClick={onWish} aria-pressed={wished}>
                    <Heart size={15} fill={wished ? 'currentColor' : 'none'} /> {wished ? 'Saved' : 'Wishlist'}
                  </button>
                  <button className="btn btn-ghost" onClick={onCompare} aria-pressed={inCompare}>
                    <Scale size={15} /> {inCompare ? 'In Compare' : 'Compare'}
                  </button>
                  <Link className="btn btn-ghost" href={`/product/${product.slug}`}>Full Details <ArrowRight size={15} /></Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
