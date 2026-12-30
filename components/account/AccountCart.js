'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, post, toast, fmtPKR, titleCase } from '@/components/checkout/ui.js';
import { useStore } from '@/components/StoreProvider.js';

/* Shopping Bag inside the account: the customer's real server cart
   (/api/cart, re-priced from the database on every read). */
export default function AccountCart() {
  const router = useRouter();
  const store = useStore();
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [code, setCode] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);

  const normalize = (data) => {
    const c = data?.cart || {};
    const all = c.items || c.lines || [];
    return {
      items: all.filter((i) => !i.savedForLater),
      saved: all.filter((i) => i.savedForLater),
      subtotal: c.subtotal || 0, discount: c.discount || 0,
      shippingFee: c.shippingFee || 0, total: c.total || 0,
      coupon: c.coupon || null, couponCode: c.couponCode || null,
      freeAbove: c.freeAbove ?? null,
    };
  };
  const load = useCallback(async () => {
    try { setCart(normalize(await api('/api/cart'))); setError(''); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(body, id, successMsg) {
    setBusyId(id || 'x');
    try {
      const data = await post('/api/cart', body);
      setCart(normalize(data));
      if (successMsg) toast(successMsg);
      store?.refreshCart?.();
      router.refresh();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusyId(''); }
  }
  async function applyCoupon(e) {
    e.preventDefault();
    if (!code.trim()) return;
    setCouponBusy(true);
    try {
      const data = await post('/api/cart', { action: 'coupon', code: code.trim() });
      setCart(normalize(data));
      toast('Coupon applied.');
      setCode('');
    } catch (ex) { toast(ex.message, 'error'); }
    finally { setCouponBusy(false); }
  }

  if (loading) return <div className="acct-skel" aria-label="Loading your bag"><i /><i /></div>;
  if (error) return (
    <div className="card acct-error-card acct-reveal" role="alert">
      <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" />
      <p className="acct-muted">{error}</p>
      <button type="button" className="btn btn-gold" onClick={() => { setLoading(true); load(); }}>Try Again</button>
    </div>
  );

  const row = (item, saved) => {
    const busy = busyId === item._id;
    return (
      <article key={item._id} className="card acct-cart-row acct-reveal">
        {item.image
          ? <img className="acct-thumb" src={item.image} alt={item.name || ''} loading="lazy" />
          : <span className="acct-thumb acct-thumb-fallback" aria-hidden="true"><i className="fa-regular fa-clock" /></span>}
        <div className="grow">
          {item.slug
            ? <a className="nm" href={`/product/${item.slug}`}>{item.name}</a>
            : <span className="nm">{item.name || 'Custom AUREVÉ Watch'}</span>}
          <span className="sub">
            {item.variantLabel ? `${item.variantLabel} · ` : ''}
            {item.customConfig
              ? Object.entries(item.customConfig).map(([k, v]) => `${titleCase(k)}: ${titleCase(v)}`).join(' · ')
              : ''}
            {item.available === false ? <span className="badge acct-badge-bad" style={{ marginLeft: 6 }}>Unavailable / low stock</span> : null}
          </span>
          <span className="sub">{fmtPKR(item.unitPrice)} each</span>
          <div className="acct-acts" style={{ marginTop: '.8rem' }}>
            {!saved ? (
              <span className="acct-qty" aria-label={`Quantity for ${item.name}`}>
                <button type="button" disabled={busy || item.qty <= 1} aria-label="Decrease quantity"
                  onClick={() => act({ action: 'update', itemId: item._id, qty: item.qty - 1 }, item._id)}>
                  <i className="fa-solid fa-minus" aria-hidden="true" />
                </button>
                <b>{item.qty}</b>
                <button type="button" disabled={busy || item.qty >= 10} aria-label="Increase quantity"
                  onClick={() => act({ action: 'update', itemId: item._id, qty: item.qty + 1 }, item._id)}>
                  <i className="fa-solid fa-plus" aria-hidden="true" />
                </button>
              </span>
            ) : null}
            {saved
              ? <button type="button" className="btn btn-gold" disabled={busy} onClick={() => act({ action: 'moveToCart', itemId: item._id }, item._id, 'Moved back to your bag.')}>Move to Bag</button>
              : <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => act({ action: 'saveForLater', itemId: item._id }, item._id, 'Saved for later.')}>Save for Later</button>}
            <button type="button" className="btn btn-danger" disabled={busy}
              aria-label={`Remove ${item.name} from bag`}
              onClick={() => act({ action: 'remove', itemId: item._id }, item._id, 'Removed from your bag.')}>
              {busy ? <span className="authx-spin" aria-hidden="true" /> : <i className="fa-regular fa-trash-can" aria-hidden="true" />} Remove
            </button>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span className="price" style={{ fontSize: '1.15rem' }}>{fmtPKR((item.unitPrice || 0) * (item.qty || 1))}</span>
          <span className="sub" style={{ display: 'block', fontSize: '.8rem', color: 'var(--muted-dark)' }}>Line total</span>
        </div>
      </article>
    );
  };

  return (
    <div>
      {!cart.items.length && !cart.saved.length ? (
        <div className="empty acct-reveal">
          <i className="fa-solid fa-bag-shopping" aria-hidden="true" />
          <p>Your bag is empty. Pieces you add while signed in are kept here, ready for checkout.</p>
          <a className="btn btn-gold" href="/shop">Explore the Collection</a>
        </div>
      ) : null}

      {cart.items.length ? (
        <div className="acct-grid-2" style={{ gridTemplateColumns: 'minmax(0,1.7fr) minmax(0,1fr)' }}>
          <div className="acct-cart">{cart.items.map((i) => row(i, false))}</div>
          <section className="card acct-reveal" aria-label="Bag summary">
            <h2 style={{ marginTop: 0, fontSize: '1.35rem' }}>Summary</h2>
            <div className="acct-cart-summary">
              <div className="row"><span>Subtotal</span><span>{fmtPKR(cart.subtotal)}</span></div>
              {cart.discount ? <div className="row"><span>Discount{cart.coupon?.code ? ` (${cart.coupon.code})` : ''}</span><span>− {fmtPKR(cart.discount)}</span></div> : null}
              <div className="row"><span>Insured shipping</span><span>{cart.shippingFee ? fmtPKR(cart.shippingFee) : 'Complimentary'}</span></div>
              <div className="row total"><span>Total</span><span className="amt">{fmtPKR(cart.total)}</span></div>
            </div>
            {cart.freeAbove && cart.subtotal < cart.freeAbove ? (
              <p className="acct-muted acct-small">Add {fmtPKR(cart.freeAbove - cart.subtotal)} more for complimentary insured shipping.</p>
            ) : null}
            {cart.couponCode ? (
              <p className="acct-muted acct-small">
                Coupon <strong>{cart.couponCode}</strong> applied.{' '}
                <button type="button" className="gold-link" style={{ background: 'none', border: 0, cursor: 'pointer', font: 'inherit', padding: 0 }}
                  onClick={() => act({ action: 'clearCoupon' }, 'coupon', 'Coupon removed.')}>Remove</button>
              </p>
            ) : (
              <form onSubmit={applyCoupon} style={{ display: 'flex', gap: '.5rem', marginTop: '1rem', flexWrap: 'wrap' }}>
                <input className="input" style={{ flex: 1, minWidth: 140 }} value={code}
                  onChange={(e) => setCode(e.target.value)} placeholder="Coupon code" aria-label="Coupon code" />
                <button className="btn btn-ghost" disabled={couponBusy} aria-busy={couponBusy}>
                  {couponBusy ? 'Applying…' : 'Apply'}
                </button>
              </form>
            )}
            <a className="btn btn-gold" href="/checkout" style={{ width: '100%', justifyContent: 'center', marginTop: '1.2rem' }}>
              <i className="fa-solid fa-lock" aria-hidden="true" /> Proceed to Checkout
            </a>
            <p className="acct-muted acct-small" style={{ textAlign: 'center', marginTop: '.8rem' }}>
              Cash on Delivery available across Pakistan.
            </p>
          </section>
        </div>
      ) : null}

      {cart.saved.length ? (
        <>
          <h2 className="acct-reveal" style={{ fontFamily: 'var(--font-head)', color: 'var(--forest)', fontSize: '1.45rem', margin: '2rem 0 1.1rem' }}>
            Saved for later
          </h2>
          <div className="acct-cart">{cart.saved.map((i) => row(i, true))}</div>
        </>
      ) : null}
    </div>
  );
}
