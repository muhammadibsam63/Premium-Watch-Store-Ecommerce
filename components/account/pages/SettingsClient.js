'use client';
import SettingsForm from '@/components/account/SettingsForm.js';
import { api, useAccountData, AccountState, asList } from '@/components/account/clientAccount.js';

export default function SettingsClient() {
  const { loading, error, data, retry } = useAccountData(async () => (await api('/api/account/settings')).settings);
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1><em>Settings</em></h1>
        <p>Notification preferences, marketing consent and account preferences — saved to your account.</p>
      </div>
      {loading || error || !data
        ? <AccountState loading={loading} error={error} retry={retry} />
        : <SettingsForm initial={data} />}
    </div>
  );
}
