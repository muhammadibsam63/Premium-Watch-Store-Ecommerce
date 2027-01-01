/* Server wrapper only (metadata). Data loads client-side via the Express
   API — the session cookie belongs to the API domain, so the Next server
   cannot read it. See components/account/clientAccount.js. */
import RecentlyViewedClient from '@/components/account/pages/RecentlyViewedClient.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Recently Viewed' };
export default function Page() {
  return <RecentlyViewedClient />;
}
