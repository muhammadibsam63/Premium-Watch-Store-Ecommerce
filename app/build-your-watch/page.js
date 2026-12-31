import Link from 'next/link';
import CustomizerView from '@/components/checkout/CustomizerView.js';
import { ToastHost } from '@/components/checkout/ui.js';

export const metadata = {
  title: 'Build Your Watch — AUREVÉ',
  description: 'Design your own AUREVÉ timepiece: model, case, dial, strap and movement, hand-assembled to order.',
};
export default function BuildYourWatchPage() {
  return (
    <>
      <ToastHost />
      <section className="lx-hero">
        <span className="lx-hero-index" aria-hidden="true">✦</span>
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/shop">Shop</Link><span className="sep">/</span>
            <span aria-current="page">Build Your Watch</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">The Atelier</span></div>
          <h1>Build <em>your</em> watch</h1>
          <p className="lx-lead">
            Compose a timepiece that exists only for you — choose every detail, watch it take shape,
            then save your configuration or add it to your bag.
          </p>
          <div className="lx-hero-meta">
            <div><b>01–06</b><span>Case · Dial · Strap · Movement · Details · Review</span></div>
            <div><b>Live</b><span>Server Pricing</span></div>
            <div><b>Hand</b><span>Assembled to Order</span></div>
          </div>
        </div>
      </section>
      <section className="lx-section tight">
        <div className="container-wide">
          <CustomizerView />
        </div>
      </section>
    </>
  );
}
