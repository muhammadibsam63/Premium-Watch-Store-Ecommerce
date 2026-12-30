import StaticPage, { staticMetadata } from '@/components/StaticPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return staticMetadata('watch-care', 'Watch Care'); }
export default function Page() {
  return (
    <StaticPage slug="watch-care" eyebrow="Guides" title="Watch Care" intro="Keep your AUREVÉ beautiful for decades.">
      <article className="lx-prose" dangerouslySetInnerHTML={{ __html: `<h2>Daily Care</h2><ul><li>Wipe the case with a soft microfibre cloth after wear</li><li>Keep leather straps away from water and direct heat</li><li>Store in the presentation case when not worn</li></ul><h2>Water</h2><p>Respect your reference rating: 30m is splash-proof only; 100m suits swimming; 300m diver references are built for depth. Never operate the crown underwater.</p><h2>Service</h2><p>Automatic movements appreciate a service every 4–5 years. Contact the atelier to arrange insured collection.</p>` }} />
    </StaticPage>
  );
}
