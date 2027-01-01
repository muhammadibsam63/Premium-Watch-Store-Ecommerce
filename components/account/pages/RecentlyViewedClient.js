'use client';
import RecentlyViewedGrid from '@/components/account/RecentlyViewedGrid.js';
import { api, useAccountData, AccountState, asList } from '@/components/account/clientAccount.js';

export default function RecentlyViewedClient() {
  const { loading, error, data, retry } = useAccountData(async () => asList(await api('/api/account/recently-viewed'), 'products'));
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>Recently <em>Viewed</em></h1>
        <p>Timepieces you have been admiring, remembered on your account across devices.</p>
      </div>
      {loading || error || !data
        ? <AccountState loading={loading} error={error} retry={retry} />
        : <RecentlyViewedGrid initial={data} />}
    </div>
  );
}
