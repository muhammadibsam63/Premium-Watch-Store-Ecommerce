import { Suspense } from 'react';
import { OrderSuccessView } from '@/components/checkout/OrderViews.js';
import { ToastHost } from '@/components/checkout/ui.js';

export const metadata = { title: 'Order Confirmed — AUREVÉ' };
export default function OrderSuccessPage() {
  return (
    <section className="lx-section tight">
      <div className="container-wide">
        <ToastHost />
        <Suspense fallback={<div className="lx-loading-note"><div className="lx-spinner" /><p>Loading your order…</p></div>}>
          <OrderSuccessView />
        </Suspense>
      </div>
    </section>
  );
}
