'use client';
import TrackPanel from '@/components/account/TrackPanel.js';
import { api, useAccountData, AccountState, asList } from '@/components/account/clientAccount.js';

export default function TrackOrderClient({ initialOrder = '' }) {
  const { loading, error, data, retry } = useAccountData(
    async () => asList(await api('/api/account/track'), 'orders'));
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>Order <em>Tracking</em></h1>
        <p>Your in-flight orders and their live delivery timelines, straight from the atelier.</p>
      </div>
      {loading || error || !data
        ? <AccountState loading={loading} error={error} retry={retry} />
        : <TrackPanel initialActive={data} initialOrder={initialOrder} />}
    </div>
  );
}
