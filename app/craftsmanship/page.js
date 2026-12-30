import StaticPage, { staticMetadata } from '@/components/StaticPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return staticMetadata('craftsmanship', 'Craftsmanship'); }
export default function Page() {
  return (
    <StaticPage slug="craftsmanship" eyebrow="Craftsmanship" title="Craftsmanship" intro="Inside the AUREVÉ atelier.">
      <>
      <article className="lx-prose" dangerouslySetInnerHTML={{ __html: `<p>Every AUREVÉ reference passes through the hands of our watchmakers: dial lacquered and cured, indices applied, hands set under magnification, movement regulated in five positions, case polished, then pressure-tested and inspected a second time before sealing.</p><h2>Materials</h2><ul><li>Sapphire crystal with anti-reflective coating</li><li>316L stainless steel and grade-2 titanium cases</li><li>Full-grain and alligator-style leather straps</li><li>Automatic, manual and quartz calibres, regulated before casing</li></ul><h2>Quality</h2><p>Water resistance is tested to each reference specification, from dress-watch splash proofing to 300m diver ratings. Every watch carries a 2-year international warranty.</p>` }} />
      <div className="lx-values">
        <div className="lx-value"><span className="n">I</span><h3>Regulated</h3>
          <p>Movements are regulated before casing, so the watch you receive keeps the time it promises.</p></div>
        <div className="lx-value"><span className="n">II</span><h3>Pressure-Tested</h3>
          <p>Water resistance is verified to each reference&rsquo;s own rated specification — never assumed.</p></div>
        <div className="lx-value"><span className="n">III</span><h3>Inspected Twice</h3>
          <p>A second inspection stands between the bench and your wrist. Only then is the case sealed.</p></div>
      </div>
      </>
    </StaticPage>
  );
}
