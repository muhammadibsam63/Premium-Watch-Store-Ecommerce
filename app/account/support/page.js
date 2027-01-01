/* Server wrapper only (metadata). Data loads client-side via the Express
   API — the session cookie belongs to the API domain, so the Next server
   cannot read it. See components/account/clientAccount.js. */
import SupportClient from '@/components/account/pages/SupportClient.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Support Center' };
export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return <SupportClient initialOrder={sp?.order || ''} />;
}
