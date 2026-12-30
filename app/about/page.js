import StaticPage, { staticMetadata } from '@/components/StaticPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return staticMetadata('about', 'About AUREVÉ'); }
export default function Page() {
  return (
    <StaticPage slug="about" eyebrow="About" title="About AUREVÉ" intro="A luxury watch house composed in Emerald Royal.">
      <>
      <article className="lx-prose" dangerouslySetInnerHTML={{ __html: `<p>AUREVÉ WATCHES is a luxury timepiece house built on one palette and one promise: deep emerald, champagne gold, and design that does not chase seasons. <strong>Timeless by design</strong> is our specification, not our slogan.</p><p>From automatic dress watches to numbered skeleton limited editions, every reference is finished by hand, inspected twice, and delivered insured across Pakistan with a 2-year international warranty.</p><h2>Visit the Boutique Online</h2><p>Browse the <a class="gold" href="/collections">collections</a>, compose your own in <a class="gold" href="/build-your-watch">Build Your Watch</a>, or speak with us on <a class="gold" href="https://wa.me/923228742404">WhatsApp</a>.</p>` }} />
      <div className="lx-values">
        <div className="lx-value"><span className="n">01</span><h3>Emerald Royal</h3>
          <p>One palette, held with discipline: deep emerald, champagne gold, warm ivory — in every reference, box and detail.</p></div>
        <div className="lx-value"><span className="n">02</span><h3>Finished by Hand</h3>
          <p>Dial, indices, hands and regulation pass through watchmakers&rsquo; hands, then a second inspection before sealing.</p></div>
        <div className="lx-value"><span className="n">03</span><h3>Honest by Default</h3>
          <p>Real specifications from each reference&rsquo;s record, insured delivery, Cash on Delivery, and a 2-year warranty.</p></div>
      </div>
      </>
    </StaticPage>
  );
}
