'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import gsap from 'gsap';
import {
  ShoppingBag, Trash2, Bookmark, ArrowRight, ArrowLeft, AlertTriangle,
  Truck, ShieldCheck, RotateCcw, Tag, X, Gem, Heart, Info,
} from 'lucide-react';
import { api, post, toast, fmtPKR, titleCase, trackAnalytics } from './ui.js';

function normalize(data) {
  const cart = data?.cart || data || {};
  const all = cart.items || cart.lines || [];
  return {
    items: all.filter((i) => !i.savedForLater),
    saved: cart.savedItems || cart.savedForLater || all.filter((i) => i.savedForLater),
    subtotal: cart.subtotal || 0, discount: cart.discount || 0,
    shippingFee: cart.shippingFee || 0, total: cart.total || 0,
    coupon: cart.coupon || null, freeAbove: cart.freeAbove ?? null,
  };
}

/* Estimated delivery window — the same 2–5 working-day insured
   standard the checkout states; computed from today, Sundays skipped. */
function deliveryWindow() {
  const add = (days) => {
    const d = new Date(); let n = 0;
    while (n < days) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) n += 1; }
    return d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
  };
  return `${add(2)} – ${add(5)}`;
}

export default function CartView() {
  const router = useRouter();
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [code, setCode] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [error, setError] = useState('');
  const rootRef = useRef(null);

  const load = useCallback(async () => {
    try { setCart(normalize(await api('/api/cart'))); setError(''); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (loading || !rootRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.lx-cart-anim', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.85, stagger: 0.09, ease: 'power3.out', clearProps: 'transform' });
    }, rootRef);
    return () => ctx.revert();
  }, [loading]);

  async function act(body, id, successMsg) {
    setBusyId(id || 'x');
    try {
      const data = await post('/api/cart', body);
      if (data.cart || data.items || data.lines) setCart(normalize(data)); else await load();
      if (successMsg) toast(successMsg);
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusyId(''); }
  }
  /* Move to wishlist: the wishlist endpoint toggles, so confirm the
     piece is not already wishlisted before adding, then remove it
     from the bag. Custom pieces have no catalogue slug and keep
     Save for Later instead. */
  async function moveToWishlist(it, id) {
    setBusyId(id);
    try {
      const wl = await api('/api/wishlist');
      const already = (wl.products || []).some((p) => p.slug === it.slug);
      if (!already) await post('/api/wishlist', { slug: it.slug });
      const data = await post('/api/cart', { action: 'remove', itemId: id, slug: it.slug, variantSku: it.variantSku });
      if (data.cart || data.items || data.lines) setCart(normalize(data)); else await load();
      toast('Moved to your wishlist.');
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusyId(''); }
  }
  async function applyCoupon(e) {
    e.preventDefault();
    if (!code.trim()) return;
    setCouponBusy(true);
    try {
      const data = await post('/api/cart', { action: 'coupon', code: code.trim() });
      if (data.cart || data.items) setCart(normalize(data)); else await load();
      toast('Coupon applied.'); setCode('');
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setCouponBusy(false); }
  }
  async function clearCoupon() {
    setCouponBusy(true);
    try {
      const d = await post('/api/cart', { action: 'clearCoupon' });
      if (d.cart || d.items) setCart(normalize(d)); else await load();
      toast('Coupon removed.');
    } catch (e) { toast(e.message, 'error'); }
    finally { setCouponBusy(false); }
  }

  if (loading) return (
    <div className="lx-loading-note" aria-live="polite">
      <div className="lx-spinner" /><p>Opening your bag…</p>
      <div style={{ display: 'grid', gap: '1rem', marginTop: '2rem', textAlign: 'left' }}>
        <div className="lx-skel" style={{ height: 150 }} /><div className="lx-skel" style={{ height: 150 }} />
      </div>
    </div>
  );
  if (error) return (
    <div className="lx-empty">
      <div className="lx-empty-mark"><AlertTriangle size={28} /></div>
      <h3>Your bag could not be opened</h3>
      <p role="alert">{error}</p>
      <div className="lx-empty-actions">
        <button className="lx-btn gold" onClick={() => { setLoading(true); load(); }}>Try Again</button>
        <a className="lx-btn ghost" href="/shop">Continue Shopping</a>
      </div>
    </div>
  );

  const { items, saved } = cart;
  const unavailable = items.filter((i) => i.available === false);
  const remaining = cart.freeAbove ? Math.max(0, cart.freeAbove - (cart.subtotal - cart.discount)) : 0;
  const progress = cart.freeAbove ? Math.min(100, ((cart.subtotal - cart.discount) / cart.freeAbove) * 100) : 100;
  const count = items.reduce((s, i) => s + (i.qty || 1), 0);

  const line = (it, isSaved) => {
    const id = it._id || it.id || `${it.slug}-${it.variantSku || ''}`;
    const busy = busyId === id;
    return (
      <article key={id} className="lx-cart-line lx-cart-anim" aria-busy={busy}>
        {it.image
          ? <img src={it.image} alt={it.name || ''} />
          : <span style={{ width: 92, height: 108, flex: 'none', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--grad-emerald)', color: 'var(--champagne)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true"><Gem size={30} /></span>}
        <div className="tx">
          {it.slug
            ? <a href={`/product/${it.slug}`} className="name">{it.name}</a>
            : <span className="name">{it.name || 'Custom AUREVÉ'}</span>}
          {it.variantLabel ? <div className="meta">{it.variantLabel}</div> : null}
          {it.customConfig
            ? <div className="meta">{Object.entries(it.customConfig).map(([k, v]) => `${titleCase(k)}: ${titleCase(v)}`).join(' · ')}</div>
            : null}
          <div className="unit">{fmtPKR(it.unitPrice)} <span>each · server-verified</span></div>
          {it.available === false ? (
            <p className="lx-stock-warn" role="alert"><AlertTriangle size={15} />
              {typeof it.stock === 'number' && it.stock > 0
                ? `Only ${it.stock} left in stock — please reduce the quantity.`
                : 'This piece is currently unavailable.'}
            </p>
          ) : typeof it.stock === 'number' && it.stock <= 3 && it.stock > 0 ? (
            <p className="lx-stock-low">Only {it.stock} left in the atelier.</p>
          ) : null}
        </div>
        {!isSaved ? (
          <span className="lx-qty" aria-label={`Quantity for ${it.name || 'item'}`}>
            <button type="button" aria-label="Decrease quantity" disabled={busy || it.qty <= 1}
              onClick={() => act({ action: 'update', itemId: id, slug: it.slug, variantSku: it.variantSku, qty: it.qty - 1 }, id)}>−</button>
            <span aria-live="polite">{it.qty}</span>
            <button type="button" aria-label="Increase quantity" disabled={busy || (typeof it.stock === 'number' && it.qty >= it.stock)}
              onClick={() => act({ action: 'update', itemId: id, slug: it.slug, variantSku: it.variantSku, qty: it.qty + 1 }, id)}>+</button>
          </span>
        ) : <span className="meta">Qty {it.qty}</span>}
        <div className="line-total">{fmtPKR(it.lineTotal ?? it.unitPrice * it.qty)}</div>
        <div className="actions">
          {isSaved
            ? <button className="lx-text-btn" disabled={busy} onClick={() => act({ action: 'moveToCart', itemId: id, slug: it.slug, variantSku: it.variantSku }, id, 'Moved to cart.')}>
                <ShoppingBag size={15} /> Move to Bag</button>
            : <>
                <button className="lx-text-btn" disabled={busy} onClick={() => act({ action: 'saveForLater', itemId: id, slug: it.slug, variantSku: it.variantSku }, id, 'Saved for later.')}>
                  <Bookmark size={15} /> Save for Later</button>
                {it.slug && !it.customConfig ? (
                  <button className="lx-text-btn" disabled={busy} onClick={() => moveToWishlist(it, id)}>
                    <Heart size={15} /> Move to Wishlist</button>
                ) : null}
              </>}
          <button className="lx-text-btn danger" disabled={busy}
            onClick={() => act({ action: 'remove', itemId: id, slug: it.slug, variantSku: it.variantSku }, id, 'Removed from cart.')}>
            <Trash2 size={15} /> {busy ? 'Working…' : 'Remove'}
          </button>
        </div>
      </article>
    );
  };

  return (
    <div ref={rootRef} className="fc-cart">
      {!items.length ? (
        <div className="lx-empty lx-cart-anim">
          <div className="lx-empty-mark"><ShoppingBag size={30} /></div>
          <h3>Your bag is empty</h3>
          <p>Discover a timepiece worthy of your wrist — or compose one that exists only for you.</p>
          <div className="lx-empty-actions">
            <a className="lx-btn gold" href="/shop">Explore the Collection</a>
            <a className="lx-btn ghost" href="/build-your-watch">Build Your Watch</a>
          </div>
        </div>
      ) : (
        <div className="lx-cart-grid">
          <div className="lx-cart-lines">
            <p className="lx-cart-anim" style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', color: 'var(--forest)' }}>
              {count} piece{count === 1 ? '' : 's'} <span className="lx-serif-i">in your bag</span>
            </p>
            {/* Honest microcopy: stock is decremented at checkout, not
                held while a piece sits in the bag (lib/commerce.js). */}
            <div className="fc-cart-note lx-cart-anim" role="note">
              <Info size={19} />
              <p><strong>Your selection is ready for checkout.</strong>{' '}
                Availability is confirmed when your order is placed — pieces are
                not reserved while they are in your bag, so complete checkout
                to secure yours.</p>
            </div>
            {items.map((it) => line(it, false))}
            <div className="lx-assurance lx-cart-anim" style={{ marginTop: '.4rem' }}>
              {[[Truck, 'Insured Delivery', 'Nationwide, signature on arrival'],
                [ShieldCheck, '2-Year Warranty', 'International coverage'],
                [RotateCcw, '14-Day Returns', 'Unworn, no questions']].map(([Icon, t, d]) => (
                <div key={t}><Icon size={22} /><strong>{t}</strong><span>{d}</span></div>
              ))}
            </div>
          </div>

          <aside className="lx-summary fc-summary lx-cart-anim" aria-label="Order summary">
            <span className="lx-eyebrow on-dark">Order Summary</span>
            <h2 style={{ marginTop: '.5rem' }}>The Reckoning</h2>
            {cart.freeAbove ? (
              <div className="lx-freebar">
                <p>{remaining > 0
                  ? <>Add <b>{fmtPKR(remaining)}</b> more for complimentary insured shipping.</>
                  : <>Complimentary insured shipping <b>unlocked</b>.</>}</p>
                <div className="bar" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}
                  aria-label="Progress to complimentary shipping">
                  <i style={{ width: `${progress}%` }} />
                </div>
              </div>
            ) : null}
            <hr className="lx-rule" />
            {cart.coupon?.code && !cart.coupon.error ? (
              <p style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <span className="badge badge-gold"><Tag size={12} /> {cart.coupon.code} applied</span>
                <button className="lx-text-btn" style={{ color: 'var(--champagne)' }} disabled={couponBusy} onClick={clearCoupon}>
                  <X size={14} /> Remove
                </button>
              </p>
            ) : (
              <form onSubmit={applyCoupon} style={{ display: 'flex', gap: '.6rem' }}>
                <label htmlFor="coupon" style={{ position: 'absolute', left: -9999 }}>Coupon code</label>
                <input id="coupon" className="lx-input" value={code} onChange={(e) => setCode(e.target.value)}
                  placeholder="Coupon code" style={{ flex: 1, minWidth: 0 }} />
                <button className="lx-btn light" disabled={couponBusy || !code.trim()}>{couponBusy ? 'Applying…' : 'Apply'}</button>
              </form>
            )}
            {cart.coupon?.error ? <p role="alert" style={{ color: '#ffb4ae', fontSize: 13, marginTop: '.6rem' }}>{cart.coupon.error}</p> : null}
            <div style={{ marginTop: '1rem' }}>
              <div className="lx-sum-row"><span>Subtotal</span><span>{fmtPKR(cart.subtotal)}</span></div>
              {cart.discount ? <div className="lx-sum-row"><span>Discount</span><span>− {fmtPKR(cart.discount)}</span></div> : null}
              <div className="lx-sum-row"><span>Estimated shipping</span><span>{cart.shippingFee ? fmtPKR(cart.shippingFee) : 'Complimentary'}</span></div>
              <div className="lx-sum-row total"><span>Total</span><span>{fmtPKR(cart.total)}</span></div>
            </div>
            <div className="fc-delivery-est">
              <Truck size={18} />
              <p>Estimated delivery <b>{deliveryWindow()}</b> · insured, signature on arrival.
                Final shipping is confirmed at checkout.</p>
            </div>
            <p className="lx-note">Every price is verified on our server — Cash on Delivery available nationwide, nothing charged now.</p>
            {unavailable.length ? (
              <p role="alert" style={{ color: '#ffb4ae', fontSize: 13, marginTop: '.8rem', display: 'flex', gap: '.45rem' }}>
                <AlertTriangle size={16} /> Some pieces are unavailable or exceed stock. Please adjust them before checkout.
              </p>
            ) : null}
            <button className="lx-btn gold block" disabled={!!unavailable.length} style={{ marginTop: '1.3rem' }}
              onClick={() => { trackAnalytics('checkout_start', { value: cart.total }); router.push('/checkout'); }}>
              Proceed to Checkout <ArrowRight size={16} />
            </button>
            <a className="lx-btn light block" href="/shop" style={{ marginTop: '.7rem' }}>
              <ArrowLeft size={16} /> Continue Shopping
            </a>
          </aside>
        </div>
      )}

      {saved?.length ? (
        <section style={{ marginTop: '3.2rem' }} aria-label="Saved for later">
          <span className="lx-eyebrow">Kept Aside</span>
          <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 550, fontSize: '2rem', color: 'var(--forest)', margin: '.6rem 0 1.4rem' }}>
            Saved for <em className="lx-serif-i">Later</em>
          </h2>
          <div className="lx-cart-lines">{saved.map((it) => line(it, true))}</div>
        </section>
      ) : null}
    </div>
  );
}
