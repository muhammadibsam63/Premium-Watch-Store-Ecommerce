/* Server wrapper only (metadata). Data loads client-side via the Express
   API — the session cookie belongs to the API domain, so the Next server
   cannot read it. See components/account/clientAccount.js. */
import WatchStudioClient from '@/components/account/pages/WatchStudioClient.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My Watch Studio' };
export default function Page() {
  return <WatchStudioClient />;
}
