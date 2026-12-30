import StaticPage, { staticMetadata } from '@/components/StaticPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return staticMetadata('terms', 'Terms & Conditions'); }
export default function Page() {
  return (
    <StaticPage slug="terms" eyebrow="Legal" title="Terms & Conditions" intro="The terms of the house.">
      <article className="lx-prose" dangerouslySetInnerHTML={{ __html: `<h2>Orders</h2><p>An order is confirmed when you receive your order number. Prices are in PKR and confirmed server-side at checkout; catalogue photography is illustrative and final specifications are confirmed on your order.</p><h2>Payment</h2><p>Cash on Delivery is available nationwide. Online payment, when enabled, is verified through our payment provider — an order is marked paid only after provider confirmation.</p><h2>Limited Editions</h2><p>Numbered limited editions are allocated in order sequence. When a reference sells out, it is closed permanently.</p><h2>Contact</h2><p>AUREVÉ WATCHES · muhammadibsam63@gmail.com · WhatsApp 03228742404 · Instagram @muhammad_ibsam_09</p>` }} />
    </StaticPage>
  );
}
