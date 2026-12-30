import Link from 'next/link';
import CartView from '@/components/checkout/CartView.js';
import { ToastHost } from '@/components/checkout/ui.js';

export const metadata = { title: 'Your Cart — AUREVÉ' };
export default function CartPage() {
  return (
    <>
      <ToastHost />
      <section className="lx-hero">
        <div className="container-wide lx-hero-inner" style={{ paddingBottom: 'clamp(2rem,4vw,3.2rem)' }}>
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/shop">Shop</Link><span className="sep">/</span>
            <span aria-current="page">Your Bag</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">Shopping Bag</span></div>
          <h1>Your <em>bag</em></h1>
          <p className="lx-lead">Every piece is insured in transit and payable in cash on arrival.</p>
        </div>
      </section>
      <section className="lx-section tight">
        <div className="container-wide">
          <CartView />
        </div>
      </section>
    </>
  );
}
