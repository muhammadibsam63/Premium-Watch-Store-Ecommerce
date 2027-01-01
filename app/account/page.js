/* Server wrapper only (metadata). Data loads client-side via the Express
   API — the session cookie belongs to the API domain, so the Next server
   cannot read it. See components/account/clientAccount.js. */
import AccountOverviewClient from '@/components/account/pages/OverviewClient.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Overview' };
export default function Page() {
  return <AccountOverviewClient />;
}
