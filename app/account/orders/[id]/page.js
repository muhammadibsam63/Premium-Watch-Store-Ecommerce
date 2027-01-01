/* Server wrapper only (metadata). Data loads client-side via the Express
   API — the session cookie belongs to the API domain, so the Next server
   cannot read it. See components/account/clientAccount.js. */
import OrderDetailClient from '@/components/account/pages/OrderDetailClient.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Order Details' };
export default async function Page({ params }) {
  const { id } = await params;
  return <OrderDetailClient id={id} />;
}
