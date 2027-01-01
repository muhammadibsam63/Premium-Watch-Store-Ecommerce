/* Server wrapper only (metadata). Data loads client-side via the Express
   API — the session cookie belongs to the API domain, so the Next server
   cannot read it. See components/account/clientAccount.js. */
import NotificationsClient from '@/components/account/pages/NotificationsClient.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Notifications' };
export default function Page() {
  return <NotificationsClient />;
}
