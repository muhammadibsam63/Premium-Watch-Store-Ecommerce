'use client';
import NotificationsList from '@/components/account/NotificationsList.js';
import { api, useAccountData, AccountState, asList } from '@/components/account/clientAccount.js';

export default function NotificationsClient() {
  const { loading, error, data, retry } = useAccountData(async () => asList(await api('/api/account/notifications'), 'notifications'));
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1><em>Notifications</em></h1>
        <p>Order updates and atelier news, newest first.</p>
      </div>
      {loading || error || !data
        ? <AccountState loading={loading} error={error} retry={retry} />
        : <NotificationsList initial={data} />}
    </div>
  );
}
