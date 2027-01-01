/* Server wrapper only (metadata). Data loads client-side via the Express
   API — the session cookie belongs to the API domain, so the Next server
   cannot read it. See components/account/clientAccount.js. */
import TrackOrderClient from '@/components/account/pages/TrackOrderClient.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Order Tracking' };
export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return <TrackOrderClient initialOrder={sp?.order || ''} />;
}
