import { getSessionUser } from '@/lib/auth.js';
import SettingsForm from '@/components/account/SettingsForm.js';
import { prefsOf } from '@/components/account/accountLib.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings — AUREVÉ' };

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) return null;
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1><em>Settings</em></h1>
        <p>Notification preferences, marketing consent and account preferences — saved to your account.</p>
      </div>
      <SettingsForm initial={prefsOf(user)} />
    </div>
  );
}
