import StaticPage, { staticMetadata } from '@/components/StaticPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return staticMetadata('shipping-policy', 'Shipping Policy'); }
export default function Page() {
  return (
    <StaticPage slug="shipping-policy" eyebrow="Customer Care" title="Shipping Policy" intro="Insured delivery across Pakistan.">
      <article className="lx-prose" dangerouslySetInnerHTML={{ __html: `<h2>Delivery Times</h2><p>Orders are prepared within 1 working day and delivered insured in 2–5 working days nationwide. Express delivery is available at checkout.</p><h2>Shipping Fees</h2><ul><li>Standard: PKR 2,500</li><li>Express: PKR 6,000</li><li>Complimentary standard shipping on orders above PKR 300,000</li></ul><h2>Cash on Delivery</h2><p>COD is available across Pakistan. Please keep your phone reachable — our courier confirms before arrival. Track your order any time on the <a class="gold" href="/track-order">Track Order</a> page.</p>` }} />
    </StaticPage>
  );
}
