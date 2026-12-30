import StaticPage, { staticMetadata } from '@/components/StaticPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return staticMetadata('privacy-policy', 'Privacy Policy'); }
export default function Page() {
  return (
    <StaticPage slug="privacy-policy" eyebrow="Legal" title="Privacy Policy" intro="How AUREVÉ handles your information.">
      <article className="lx-prose" dangerouslySetInnerHTML={{ __html: `<p>We collect only what an order needs: your name, contact details, delivery address and order history. Passwords are hashed; sessions use secure HttpOnly cookies.</p><h2>Use of Data</h2><ul><li>Fulfilling and delivering your orders</li><li>Order updates and, with your consent, the AUREVÉ newsletter</li><li>Improving the boutique through anonymous analytics</li></ul><h2>Your Rights</h2><p>You may request access, correction or deletion of your data at any time via <a class="gold" href="mailto:muhammadibsam63@gmail.com">muhammadibsam63@gmail.com</a>. Newsletter emails always include an unsubscribe link. We never sell personal data.</p>` }} />
    </StaticPage>
  );
}
