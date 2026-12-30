import StaticPage, { staticMetadata } from '@/components/StaticPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return staticMetadata('our-story', 'Our Story'); }
export default function Page() {
  return (
    <StaticPage slug="our-story" eyebrow="Our Story" title="Our Story" intro="How a single palette became a house.">
      <article className="lx-prose" dangerouslySetInnerHTML={{ __html: `<p>AUREVÉ began with a sketch: a deep emerald dial, champagne gold indices, and nothing else. No noise, no ornament for its own sake. That restraint became the house language — Emerald Royal.</p><p>We design in small collections, finish by hand, and release limited editions in numbered runs that never return. A watch from AUREVÉ is meant to be worn for decades and handed down, not replaced next season.</p><h2>The Crown Emblem</h2><p>Our emblem — a crown within a circle — marks the sovereign minute: the moment a timepiece becomes yours. It appears on every caseback and presentation box.</p>` }} />
    </StaticPage>
  );
}
