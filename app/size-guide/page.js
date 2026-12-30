import StaticPage, { staticMetadata } from '@/components/StaticPage';
export const dynamic = 'force-dynamic';
export async function generateMetadata() { return staticMetadata('size-guide', 'Size Guide'); }
export default function Page() {
  return (
    <StaticPage slug="size-guide" eyebrow="Guides" title="Size Guide" intro="Find your case size.">
      <article className="lx-prose" dangerouslySetInnerHTML={{ __html: `<h2>Measure Your Wrist</h2><p>Wrap a soft tape around your wrist where the watch will sit. Then match:</p><table class="lx-size-table"><thead><tr><th>Wrist</th><th>Case Size</th><th>At Home In</th></tr></thead><tbody><tr><td>14–16 cm</td><td>32–38mm</td><td>Petite Aurore, Rose Aurore, Ivory Minimalist</td></tr><tr><td>16–18 cm</td><td>38–41mm</td><td>Most Emerald Royal and Heritage references</td></tr><tr><td>18 cm +</td><td>42–44mm</td><td>Sovereign Chronograph, Skeleton Royale, Abyss Diver</td></tr></tbody></table><h2>Between Sizes?</h2><p>Message us on WhatsApp with your wrist measurement and we will advise honestly — including if a smaller case suits you better.</p>` }} />
    </StaticPage>
  );
}
