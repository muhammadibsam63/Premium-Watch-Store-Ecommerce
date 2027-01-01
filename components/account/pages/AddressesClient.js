'use client';
import AddressesManager from '@/components/account/AddressesManager.js';
import { api, useAccountData, AccountState, asList } from '@/components/account/clientAccount.js';

export default function AddressesClient() {
  const { loading, error, data, retry } = useAccountData(async () => asList(await api('/api/account/addresses'), 'addresses'));
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>My <em>Addresses</em></h1>
        <p>Delivery addresses for faster, insured checkout across Pakistan.</p>
      </div>
      {loading || error || !data
        ? <AccountState loading={loading} error={error} retry={retry} />
        : <AddressesManager initial={data} />}
    </div>
  );
}
