/* Server wrapper only (metadata). Data loads client-side via the Express
   API — the session cookie belongs to the API domain, so the Next server
   cannot read it. See components/account/clientAccount.js. */
import SettingsClient from '@/components/account/pages/SettingsClient.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings' };
export default function Page() {
  return <SettingsClient />;
}
