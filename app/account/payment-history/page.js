/* Server wrapper only (metadata). Data loads client-side via the Express
   API — the session cookie belongs to the API domain, so the Next server
   cannot read it. See components/account/clientAccount.js. */
import PaymentHistoryClient from '@/components/account/pages/PaymentHistoryClient.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Payment History' };
export default function Page() {
  return <PaymentHistoryClient />;
}
