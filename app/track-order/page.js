import { Suspense } from 'react';
import Link from 'next/link';
import { TrackOrderView } from '@/components/checkout/OrderViews.js';
import { ToastHost } from '@/components/checkout/ui.js';

export const metadata = { title: 'Track Your Order — AUREVÉ' };
export default function TrackOrderPage() {
  return (
    <>
      <ToastHost />
      <section className="lx-hero">
        <div className="container-wide lx-hero-inner" style={{ textAlign: 'center' }}>
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb" style={{ justifyContent: 'center' }}>
            <Link href="/">Home</Link><span className="sep">/</span><span aria-current="page">Track Order</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark center">Delivery Updates</span></div>
          <h1 style={{ marginInline: 'auto' }}>Where is <em>my timepiece?</em></h1>
          <p className="lx-lead" style={{ marginInline: 'auto' }}>
            Enter your order number and the email used at checkout — the atelier timeline appears instantly.
          </p>
        </div>
      </section>
      <section className="lx-section tight">
        <div className="container-wide">
          <Suspense fallback={<div className="lx-loading-note"><div className="lx-spinner" /><p>Loading…</p></div>}>
            <TrackOrderView />
          </Suspense>
        </div>
      </section>
    </>
  );
}
