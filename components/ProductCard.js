'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Heart, Eye, ShoppingBag, X, Star, ArrowRight } from 'lucide-react';
import { fmtPKR, productPrice, discountPct } from '@/lib/utils';
import { useStore } from './StoreProvider';

const COLLECTION_NAMES = {
  'emerald-royal': 'Emerald Royal',
  heritage: 'Heritage Classics',
  'chronograph-atelier': 'Chronograph Atelier',
  minimalist: 'Minimalist',
  'limited-editions': 'Limited Editions',
};

export default function ProductCard({ product, rating }) {
  const { addToCart, toggleWish } = useStore();
  const [wished, setWished] = useState(false);
  const [quick, setQuick] = useState(false);
  const [busy, setBusy] = useState(false);
  const price = productPrice(product);
  const pct = discountPct(product);
  const out = product.stock <= 0;
  const primary = product.images?.[0];
  const secondary = product.images?.[1]?.url && product.images[1].url !== primary?.url ? product.images[1] : null;
  const collection = COLLECTION_NAMES[product.collectionSlug] || (product.collectionSlug || '').replace(/-/g, ' ');

  const onWish = async (e) => { e.preventDefault(); const v = await toggleWish(product.slug); if (v !== null) setWished(v); };
  const onAdd = async () => { setBusy(true); await addToCart({ slug: product.slug }); setBusy(false); };

  return (
    <>
      <article className={`product-card ${out ? 'is-out' : ''}`}>
        <div className="pc-media">
          <Link href={`/product/${product.slug}`} aria-label={product.name}>
            {primary?.url && <img className="pc-img-main" src={primary.url} alt={primary.alt || product.name} loading="lazy" />}
            {secondary && <img className="pc-img-alt" src={secondary.url} alt={secondary.alt || `${product.name} — second view`} loading="lazy" aria-hidden="true" />}
          </Link>
          <span className="pc-shine" aria-hidden="true" />
          <div className="pc-badges">
            {product.limited && <span className="badge badge-gold">Limited</span>}
            {product.newArrival && <span className="badge">New Arrival</span>}
            {pct > 0 && <span className="badge badge-red">Save {pct}%</span>}
            {out && <span className="badge badge-red">Sold Out</span>}
          </div>
          <button className={`pc-wish ${wished ? 'active' : ''}`} onClick={onWish} aria-label={`${wished ? 'Remove' : 'Save'} ${product.name} ${wished ? 'from' : 'to'} wishlist`} aria-pressed={wished}>
            <Heart size={17} fill={wished ? 'currentColor' : 'none'} />
          </button>
          <div className="pc-quick">
            <button className="btn pc-quick-view" onClick={() => setQuick(true)}><Eye size={15} /> Quick View</button>
            <button className="btn btn-gold" onClick={onAdd} disabled={busy || out}><ShoppingBag size={15} /> {out ? 'Sold Out' : busy ? 'Adding…' : 'Add to Bag'}</button>
          </div>
        </div>
        <div className="pc-body">
          {collection && <span className="pc-col">{collection}</span>}
          <Link href={`/product/${product.slug}`} className="pc-name">{product.name}</Link>
          <span className="pc-meta">{[product.caseSize, product.movement, product.dialColor && `${product.dialColor} dial`].filter(Boolean).join(' · ')}</span>
          {rating?.count > 0 && (
            <span className="stars" aria-label={`Rated ${rating.avg} of 5 from ${rating.count} verified reviews`}>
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
                <p className="muted small">{[product.sku && `SKU ${product.sku}`, product.caseMaterial, product.waterResistance].filter(Boolean).join(' · ')}</p>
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
                  <li><span>Availability</span><strong>{out ? 'Out of stock' : product.stock <= 3 ? `Only ${product.stock} remaining` : 'In stock'}</strong></li>
                </ul>
                <p className="pc-modal-price">
                  <span className="price">{fmtPKR(price)}</span>
                  {pct > 0 && <><span className="price-old">{fmtPKR(product.price)}</span><span className="badge badge-red">Save {pct}%</span></>}
                </p>
                <div className="flex gap-sm wrap">
                  <button className="btn btn-gold" onClick={onAdd} disabled={busy || out}><ShoppingBag size={16} /> {out ? 'Sold Out' : busy ? 'Adding…' : 'Add to Bag'}</button>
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
