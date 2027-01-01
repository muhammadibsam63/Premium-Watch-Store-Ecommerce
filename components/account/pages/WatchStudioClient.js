'use client';
import WatchStudio from '@/components/account/WatchStudio.js';
import { api, useAccountData, AccountState, asList } from '@/components/account/clientAccount.js';

export default function WatchStudioClient() {
  const { loading, error, data, retry } = useAccountData(async () => asList(await api('/api/account/watch-configs'), 'configs'));
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>My Watch <em>Studio</em></h1>
        <p>Your saved Build Your Watch configurations — priced live by the atelier, ready to order.</p>
      </div>
      {loading || error || !data
        ? <AccountState loading={loading} error={error} retry={retry} />
        : <WatchStudio initial={data} />}
    </div>
  );
}
