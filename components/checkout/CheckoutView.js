'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import gsap from 'gsap';
import {
  Check, ArrowLeft, ArrowRight, ShieldCheck, Truck, Zap, Banknote,
  CreditCard, MailWarning, AlertTriangle, Lock, ShoppingBag,
} from 'lucide-react';
import { api, post, toast, fmtPKR, Field, emailOk, phoneOk, titleCase, trackAnalytics } from './ui.js';
import { ResendVerifyButton } from '@/components/VerifyActions.js';

const STEPS = ['Details', 'Address', 'Shipping', 'Payment', 'Review'];
const PROVINCES = ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan', 'Islamabad Capital Territory', 'Gilgit-Baltistan', 'Azad Jammu & Kashmir'];
const onlineEnabled = process.env.NEXT_PUBLIC_PAYMENT_ENABLED === '1';

export default function CheckoutView({ user = null, addresses = [] }) {
  const router = useRouter();
  const def = addresses.find((a) => a.isDefault) || addresses[0] || null;
  const [step, setStep] = useState(0);
  const [cart, setCart] = useState(null);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [fe, setFe] = useState({});
  const [customer, setCustomer] = useState({ name: user?.name || def?.fullName || '', email: user?.email || '', phone: user?.phone || def?.phone || '' });
  const [address, setAddress] = useState({
    line1: def?.line1 || '', line2: def?.line2 || '', city: def?.city || '',
    province: def?.province || '', postalCode: def?.postalCode || '',
  });
  const [shippingMethod, setShippingMethod] = useState('standard');
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [note, setNote] = useState('');
  const panelRef = useRef(null);

  useEffect(() => {
    api('/api/cart')
      .then((d) => setCart(d.cart || d))
      .catch((e) => toast(e.message, 'error'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (loading || !panelRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.lx-step-anim', { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.65, stagger: 0.07, ease: 'power3.out', clearProps: 'transform' });
    }, panelRef);
    return () => ctx.revert();
  }, [step, loading]);

  const items = useMemo(() => (cart?.items || cart?.lines || []).filter((i) => !i.savedForLater), [cart]);
  const expressFee = cart?.expressFee ?? cart?.shippingOptions?.express ?? cart?.shipping?.expressFee ?? null;
  const standardFee = cart?.standardFee ?? cart?.shippingOptions?.standard ?? cart?.shippingFee ?? 0;
  const shippingFee = shippingMethod === 'express'
    ? (expressFee ?? cart?.shippingFee ?? 0)
    : (cart?.shippingFee ?? standardFee);
  const total = cart ? Math.max(0, (cart.subtotal || 0) - (cart.discount || 0) + shippingFee) : 0;

  function validate(s) {
    const f = {};
    if (s === 0) {
      if (customer.name.trim().length < 2) f.name = 'Enter your full name.';
      if (!emailOk(customer.email)) f.email = 'Enter a valid email address.';
      if (!phoneOk(customer.phone)) f.phone = 'Enter a valid phone number for delivery updates.';
    }
    if (s === 1) {
      if (!address.line1.trim()) f.line1 = 'Enter your street address.';
      if (!address.city.trim()) f.city = 'Enter your city.';
      if (!address.province) f.province = 'Select your province.';
    }
    if (s === 3 && paymentMethod === 'online' && !onlineEnabled) f.payment = 'Online payment is not configured yet — please choose Cash on Delivery.';
    setFe(f);
    return Object.keys(f).length === 0;
  }
  function next() {
    if (!validate(step)) { toast('Please complete the highlighted fields.', 'error'); return; }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function placeOrder() {
    for (let s = 0; s <= 3; s++) if (!validate(s)) { setStep(s); return; }
    setPlacing(true);
    try {
      const data = await post('/api/checkout', {
        customer: { name: customer.name.trim(), email: customer.email.trim(), phone: customer.phone.trim() },
        shippingAddress: { ...address, line1: address.line1.trim(), city: address.city.trim() },
        shippingMethod, paymentMethod, note: note.trim(),
      });
      const order = data.order || {};
      if (!order.orderNumber) throw new Error('Order could not be confirmed. Please check your orders or contact support.');
      try { sessionStorage.setItem('aureve_last_order', JSON.stringify({ ...order, email: customer.email.trim() })); } catch {}
      trackAnalytics('purchase', { value: order.total });
      toast('Order placed successfully.');
      router.push(`/order-success?order=${encodeURIComponent(order.orderNumber)}&email=${encodeURIComponent(customer.email.trim())}`);
    } catch (e) { toast(e.message, 'error'); }
    finally { setPlacing(false); }
  }
  function pickAddress(id) {
    const a = addresses.find((x) => String(x._id) === id);
    if (!a) return;
    setAddress({ line1: a.line1 || '', line2: a.line2 || '', city: a.city || '', province: a.province || '', postalCode: a.postalCode || '' });
    setCustomer((c) => ({ ...c, name: c.name || a.fullName || '', phone: c.phone || a.phone || '' }));
  }

  if (loading) return (
    <div className="lx-loading-note" aria-live="polite">
      <div className="lx-spinner" /><p>Preparing secure checkout…</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1.25fr .75fr', gap: '1.2rem', marginTop: '2rem' }}>
        <div className="lx-skel" style={{ height: 420 }} /><div className="lx-skel" style={{ height: 420 }} />
      </div>
    </div>
  );
  if (!items.length) return (
    <div className="lx-empty">
      <div className="lx-empty-mark"><ShoppingBag size={30} /></div>
      <h3>Your bag is empty</h3>
      <p>Add a timepiece before checking out — the atelier will keep it safe here.</p>
      <div className="lx-empty-actions"><a className="lx-btn gold" href="/shop">Explore the Collection</a></div>
    </div>
  );
  const unavailable = items.filter((i) => i.available === false);
  const needsVerify = !!user && user.role === 'customer' && !user.emailVerified;

  return (
    <div ref={panelRef}>
      {needsVerify ? (
        <section className="lx-verify-gate" role="alert">
          <span className="mark"><MailWarning size={26} /></span>
          <div style={{ flex: '1 1 340px' }}>
            <span className="lx-eyebrow">One Step Remains</span>
            <h2 style={{ marginTop: '.5rem' }}>Verify your email to place this order</h2>
            <p>
              Your bag is saved. Enter the 6-digit code we sent to <strong>{user.email}</strong> and
              checkout unlocks immediately — nothing in your bag will be lost.
            </p>
            <div style={{ display: 'flex', gap: '.7rem', flexWrap: 'wrap' }}>
              <a className="lx-btn gold" href="/verify-email?next=/checkout"><ShieldCheck size={16} /> Enter Verification Code</a>
              <ResendVerifyButton className="lx-btn ghost" label="Resend Code" />
            </div>
          </div>
        </section>
      ) : null}

      <ol className="lx-flow-steps" style={{ listStyle: 'none' }} aria-label="Checkout progress">
        {STEPS.map((label, i) => (
          <li key={label} style={{ flex: 1, display: 'flex' }}>
            <button type="button" disabled={i > step} onClick={() => i < step && setStep(i)}
              aria-current={i === step ? 'step' : undefined}
              className={`lx-flow-step ${i === step ? 'active' : i < step ? 'done' : ''}`} style={{ flex: 1 }}>
              <span className="n">{i < step ? <Check size={15} /> : i + 1}</span>{label}
            </button>
          </li>
        ))}
      </ol>
      <div className="lx-progress" role="progressbar" aria-valuenow={Math.round(((step + 1) / STEPS.length) * 100)} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
      </div>

      <div className="lx-checkout-grid">
        <section className="lx-panel" aria-label={`Checkout step: ${STEPS[step]}`}>
          <div key={step}>
            {step === 0 && (
              <div>
                <span className="lx-eyebrow lx-step-anim">Step 1 · Who</span>
                <h2 className="lx-step-anim" style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 600, margin: '.6rem 0 1rem' }}>Your Details</h2>
                {!user
                  ? <p className="lx-step-anim" style={{ color: 'var(--muted-dark)', lineHeight: 1.7, marginBottom: '1.2rem' }}>
                      Checking out as a guest. <a href="/login?next=/checkout" style={{ color: 'var(--gold-muted)', fontWeight: 700 }}>Sign in</a> for faster checkout and order history.
                    </p>
                  : null}
                <div className="lx-step-anim">
                  <Field label="Full name" error={fe.name} htmlFor="co-name">
                    <input id="co-name" className="lx-input" autoComplete="name" aria-invalid={!!fe.name}
                      value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} />
                  </Field>
                  <Field label="Email address" error={fe.email} htmlFor="co-email"
                    hint="Your order confirmation and tracking will be sent here.">
                    <input id="co-email" className="lx-input" type="email" autoComplete="email" aria-invalid={!!fe.email}
                      value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} />
                  </Field>
                  <Field label="Phone" error={fe.phone} htmlFor="co-phone" hint="The courier confirms by phone before arrival.">
                    <input id="co-phone" className="lx-input" type="tel" autoComplete="tel" aria-invalid={!!fe.phone}
                      value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} placeholder="+92 3XX XXXXXXX" />
                  </Field>
                </div>
              </div>
            )}
            {step === 1 && (
              <div>
                <span className="lx-eyebrow lx-step-anim">Step 2 · Where</span>
                <h2 className="lx-step-anim" style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 600, margin: '.6rem 0 1rem' }}>Delivery Address</h2>
                <div className="lx-step-anim">
                  {addresses.length ? (
                    <Field label="Use a saved address" htmlFor="co-saved">
                      <select id="co-saved" className="lx-select" defaultValue={def ? String(def._id) : ''} onChange={(e) => pickAddress(e.target.value)}>
                        <option value="">Enter a new address</option>
                        {addresses.map((a) => <option key={a._id} value={String(a._id)}>{a.label || 'Address'} — {a.line1}, {a.city}{a.isDefault ? ' (default)' : ''}</option>)}
                      </select>
                    </Field>
                  ) : null}
                  <Field label="Address line 1" error={fe.line1} htmlFor="co-line1">
                    <input id="co-line1" className="lx-input" autoComplete="address-line1" aria-invalid={!!fe.line1}
                      value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} placeholder="House / street / area" />
                  </Field>
                  <Field label="Address line 2 (optional)" htmlFor="co-line2">
                    <input id="co-line2" className="lx-input" autoComplete="address-line2"
                      value={address.line2} onChange={(e) => setAddress({ ...address, line2: e.target.value })} />
                  </Field>
                  <div className="lx-form-grid">
                    <Field label="City" error={fe.city} htmlFor="co-city">
                      <input id="co-city" className="lx-input" autoComplete="address-level2" aria-invalid={!!fe.city}
                        value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} />
                    </Field>
                    <Field label="Postal code (optional)" htmlFor="co-postal">
                      <input id="co-postal" className="lx-input" autoComplete="postal-code"
                        value={address.postalCode} onChange={(e) => setAddress({ ...address, postalCode: e.target.value })} />
                    </Field>
                  </div>
                  <Field label="Province" error={fe.province} htmlFor="co-province">
                    <select id="co-province" className="lx-select" aria-invalid={!!fe.province}
                      value={address.province} onChange={(e) => setAddress({ ...address, province: e.target.value })}>
                      <option value="">Select province</option>
                      {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </Field>
                  <p className="lx-hint">Country: Pakistan · Insured delivery nationwide.</p>
                </div>
              </div>
            )}
            {step === 2 && (
              <div>
                <span className="lx-eyebrow lx-step-anim">Step 3 · How Fast</span>
                <h2 className="lx-step-anim" style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 600, margin: '.6rem 0 1.2rem' }}>Shipping Method</h2>
                <div className="lx-step-anim" role="radiogroup" aria-label="Shipping method">
                  {[
                    ['standard', Truck, 'Standard Delivery', cart.shippingFee ? fmtPKR(standardFee) : 'Complimentary', 'Insured, signature-on-delivery shipping across Pakistan (2–5 working days).'],
                    ['express', Zap, 'Express Delivery', expressFee != null ? fmtPKR(expressFee) : 'Confirmed at order placement', 'Priority handling and the fastest available courier.'],
                  ].map(([value, Icon, label, fee, desc]) => (
                    <label key={value} className={`lx-radio-card ${shippingMethod === value ? 'active' : ''}`}>
                      <input type="radio" name="shipping" checked={shippingMethod === value} onChange={() => setShippingMethod(value)} />
                      <span className="tx">
                        <strong><Icon size={18} style={{ color: 'var(--gold-muted)' }} /> {label}</strong>
                        <span>{desc}</span>
                      </span>
                      <span className="fee">{fee}</span>
                    </label>
                  ))}
                  <p className="lx-hint" style={{ lineHeight: 1.7, marginBottom: '1rem' }}>
                    Estimated delivery <b>{(() => {
                      const add = (days) => {
                        const d = new Date(); let n = 0;
                        while (n < days) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) n += 1; }
                        return d.toLocaleDateString('en-PK', { weekday: 'short', day: 'numeric', month: 'short' });
                      };
                      return `${add(2)} – ${add(5)}`;
                    })()}</b> · insured, signature on arrival. Cash on Delivery — nothing is charged now.
                  </p>
                  {cart.freeAbove && (cart.subtotal - (cart.discount || 0)) >= cart.freeAbove
                    ? <p className="lx-alert gold" role="status"><Check size={18} /><span>Your order qualifies for complimentary standard shipping.</span></p>
                    : null}
                </div>
              </div>
            )}
            {step === 3 && (
              <div>
                <span className="lx-eyebrow lx-step-anim">Step 4 · Payment</span>
                <h2 className="lx-step-anim" style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 600, margin: '.6rem 0 1.2rem' }}>Payment</h2>
                <div className="lx-step-anim" role="radiogroup" aria-label="Payment method">
                  <label className={`lx-radio-card ${paymentMethod === 'cod' ? 'active' : ''}`}>
                    <input type="radio" name="payment" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} />
                    <span className="tx">
                      <strong><Banknote size={19} style={{ color: 'var(--gold-muted)' }} /> Cash on Delivery</strong>
                      <span>Pay in cash when your timepiece arrives. Please keep {fmtPKR(total)} ready — no advance payment, no card needed.</span>
                    </span>
                    <span className="fee">{fmtPKR(total)}</span>
                  </label>
                  <label className={`lx-radio-card ${paymentMethod === 'online' ? 'active' : ''} ${onlineEnabled ? '' : 'disabled'}`}>
                    <input type="radio" name="payment" disabled={!onlineEnabled}
                      checked={paymentMethod === 'online'} onChange={() => setPaymentMethod('online')} />
                    <span className="tx">
                      <strong><CreditCard size={19} style={{ color: 'var(--gold-muted)' }} /> Online Payment
                        {!onlineEnabled ? <span className="badge">Not available yet</span> : null}</strong>
                      <span>{onlineEnabled
                        ? 'Pay securely online by card.'
                        : 'Online payment is not configured yet — Cash on Delivery is available across Pakistan.'}</span>
                    </span>
                  </label>
                  {fe.payment ? <p className="lx-error" role="alert"><AlertTriangle size={15} /> {fe.payment}</p> : null}
                  <Field label="Order note (optional)" htmlFor="co-note">
                    <textarea id="co-note" className="lx-textarea" rows={3} value={note}
                      onChange={(e) => setNote(e.target.value)} placeholder="Gift message, delivery instructions…" />
                  </Field>
                </div>
              </div>
            )}
            {step === 4 && (
              <div>
                <span className="lx-eyebrow lx-step-anim">Step 5 · Confirm</span>
                <h2 className="lx-step-anim" style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 600, margin: '.6rem 0 .8rem' }}>Review Your Order</h2>
                <div className="lx-step-anim">
                  {[
                    ['Customer', `${customer.name} · ${customer.email} · ${customer.phone}`, 0],
                    ['Delivery address', `${address.line1}${address.line2 ? ', ' + address.line2 : ''}, ${address.city}, ${address.province}${address.postalCode ? ' ' + address.postalCode : ''}, Pakistan`, 1],
                    ['Shipping', titleCase(shippingMethod) + ' delivery', 2],
                    ['Payment', paymentMethod === 'cod' ? `Cash on Delivery — ${fmtPKR(total)} payable on arrival` : 'Online payment', 3],
                    ...(note ? [['Note', note, 3]] : []),
                  ].map(([label, value, s]) => (
                    <div key={label} className="lx-review-block">
                      <div style={{ minWidth: 0 }}><div className="k">{label}</div><div className="v">{value}</div></div>
                      <button type="button" className="lx-btn ghost sm" onClick={() => setStep(s)}>Edit</button>
                    </div>
                  ))}
                  {unavailable.length
                    ? <p className="lx-alert" role="alert" style={{ marginTop: '1rem' }}><AlertTriangle size={18} />
                        <span>Some pieces in your bag are unavailable. Please return to your cart and adjust them before ordering.</span></p>
                    : null}
                  {needsVerify
                    ? <p className="lx-alert gold" role="alert" style={{ marginTop: '1rem' }}><MailWarning size={18} />
                        <span>Email verification is still required before this order can be placed.</span></p>
                    : null}
                  <p className="lx-hint" style={{ lineHeight: 1.75, marginTop: '1rem' }}>
                    By placing this order you agree to our <a href="/terms" style={{ color: 'var(--gold-muted)', fontWeight: 700 }}>Terms</a>.
                    Final prices are verified on our server when the order is placed.
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="lx-checkout-nav">
            {step > 0 && (
              <button className="lx-btn ghost" disabled={placing} onClick={() => setStep(step - 1)}>
                <ArrowLeft size={16} /> Back
              </button>
            )}
            {step < STEPS.length - 1
              ? <button className="lx-btn gold" onClick={next}>Continue to {STEPS[step + 1]} <ArrowRight size={16} /></button>
              : needsVerify
                ? <a className="lx-btn gold" href="/verify-email?next=/checkout"><ShieldCheck size={16} /> Verify Email to Place Order</a>
                : <button className="lx-btn gold" disabled={placing || !!unavailable.length} onClick={placeOrder}>
                    <Lock size={16} /> {placing ? 'Placing your order…' : `Place Order — ${fmtPKR(total)}`}
                  </button>}
          </div>
        </section>

        <aside className="lx-summary" aria-label="Order summary">
          <span className="lx-eyebrow on-dark">Order Summary</span>
          <h2 style={{ marginTop: '.5rem' }}>Your Pieces</h2>
          <div style={{ marginTop: '.8rem' }}>
            {items.map((it, i) => (
              <div key={it._id || i} className="lx-sum-item">
                {it.image ? <img src={it.image} alt={it.name || ''} /> : null}
                <div className="tx">
                  <strong>{it.name}</strong>
                  <span>{it.variantLabel ? it.variantLabel + ' · ' : ''}Qty {it.qty}</span>
                  {it.available === false ? <span style={{ display: 'block', color: '#ffb4ae' }}>Unavailable / insufficient stock</span> : null}
                </div>
                <span className="amt">{fmtPKR(it.lineTotal ?? it.unitPrice * it.qty)}</span>
              </div>
            ))}
          </div>
          <hr className="lx-rule" />
          <div className="lx-sum-row"><span>Subtotal</span><span>{fmtPKR(cart.subtotal || 0)}</span></div>
          {cart.discount
            ? <div className="lx-sum-row"><span>Discount{cart.coupon?.code ? ` (${cart.coupon.code})` : ''}</span><span>− {fmtPKR(cart.discount)}</span></div>
            : null}
          <div className="lx-sum-row">
            <span>Shipping ({shippingMethod})</span>
            <span>{shippingMethod === 'express' && expressFee == null ? 'Confirmed on order' : shippingFee ? fmtPKR(shippingFee) : 'Complimentary'}</span>
          </div>
          <div className="lx-sum-row total"><span>Total</span><span>{fmtPKR(total)}</span></div>
          <p className="lx-note">
            Server-priced summary.{paymentMethod === 'cod' ? ' Payable in cash on delivery — nothing is charged now.' : ''}
          </p>
          <a href="/cart" className="lx-btn light block" style={{ marginTop: '1.1rem' }}>
            <ArrowLeft size={15} /> Edit Bag
          </a>
          <p className="lx-note" style={{ display: 'flex', gap: '.5rem', alignItems: 'center', marginTop: '1rem' }}>
            <ShieldCheck size={16} style={{ color: 'var(--gold)', flex: 'none' }} />
            Insured delivery · 2-year warranty · 14-day returns
          </p>
        </aside>
      </div>
    </div>
  );
}
