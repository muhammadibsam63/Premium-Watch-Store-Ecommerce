import Link from 'next/link';
import CheckoutLoader from '@/components/checkout/CheckoutLoader.js';
import { ToastHost } from '@/components/checkout/ui.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Checkout — AUREVÉ' };

/* Identity + saved addresses load client-side (CheckoutLoader): the
   session cookie belongs to the Express API domain. Guest checkout
   is unchanged. */
export default function CheckoutPage() {
  return (
    <>
      <ToastHost />
      <section className="lx-hero">
        <div className="container-wide lx-hero-inner" style={{ paddingBottom: 'clamp(2rem,4vw,3.2rem)' }}>
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/cart">Your Bag</Link><span className="sep">/</span>
            <span aria-current="page">Checkout</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">Secure Checkout</span></div>
          <h1>Almost <em>yours</em></h1>
          <p className="lx-lead">Four short sections — contact, delivery, payment, review. Cash on Delivery across Pakistan — nothing is charged now.</p>
        </div>
      </section>
      <section className="lx-section tight">
        <div className="container-wide">
          <CheckoutLoader />
        </div>
      </section>
    </>
  );
}
