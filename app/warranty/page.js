import StaticPage, { staticMetadata } from '@/components/StaticPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return staticMetadata('warranty', 'Warranty'); }
export default function Page() {
  return (
    <StaticPage slug="warranty" eyebrow="Customer Care" title="Warranty" intro="2-year international warranty on every movement.">
      <article className="lx-prose" dangerouslySetInnerHTML={{ __html: `<p>Every AUREVÉ watch carries a <strong>2-year international warranty</strong> covering movement and manufacturing defects from the date of purchase.</p><h2>Covered</h2><ul><li>Movement defects and timekeeping faults</li><li>Manufacturing defects in case, dial and hands</li><li>Water-resistance failure within the rated specification</li></ul><h2>Not Covered</h2><ul><li>Accidental damage, misuse or unauthorised repairs</li><li>Normal wear of straps, plating and finishes</li><li>Battery replacement for quartz references</li></ul><p>To claim, contact us with your order number and warranty card details.</p>` }} />
    </StaticPage>
  );
}
