'use client';
import WishlistGrid from '@/components/account/WishlistGrid.js';
import { api, useAccountData, AccountState, asList } from '@/components/account/clientAccount.js';

export default function WishlistClient() {
  const { loading, error, data, retry } = useAccountData(async () => asList(await api('/api/wishlist'), 'products'));
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>My <em>Wishlist</em></h1>
        <p>The pieces you are saving for — with live price and availability, ready for your bag.</p>
      </div>
      {loading || error || !data
        ? <AccountState loading={loading} error={error} retry={retry} />
        : <WishlistGrid initial={data} />}
    </div>
  );
}
