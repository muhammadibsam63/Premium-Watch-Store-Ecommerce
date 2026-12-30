import StaticPage, { staticMetadata } from '@/components/StaticPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return staticMetadata('return-policy', 'Return Policy'); }
export default function Page() {
  return (
    <StaticPage slug="return-policy" eyebrow="Customer Care" title="Return Policy" intro="14 days, unworn, no questions asked.">
      <article className="lx-prose" dangerouslySetInnerHTML={{ __html: `<p>Unworn timepieces in their original presentation case, with warranty card and protective films intact, may be returned within <strong>14 days</strong> of delivery for a full refund.</p><h2>How to Return</h2><p>Message us on <a class="gold" href="https://wa.me/923228742404">WhatsApp 03228742404</a> or email <a class="gold" href="mailto:muhammadibsam63@gmail.com">muhammadibsam63@gmail.com</a> with your order number. We arrange insured collection.</p><h2>Refunds</h2><p>Refunds are issued to the original payment method (or bank transfer for COD) within 5–7 working days of inspection. Custom Build Your Watch pieces are made to order and can only be returned if faulty.</p>` }} />
    </StaticPage>
  );
}
