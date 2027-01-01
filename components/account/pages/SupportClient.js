'use client';
import SupportCenter from '@/components/account/SupportCenter.js';
import { api, useAccountData, AccountState, asList, optional, SUPPORT_CATEGORIES } from '@/components/account/clientAccount.js';

export default function SupportClient({ initialOrder = '' }) {
  const { loading, error, data, retry } = useAccountData(async () => {
    const [support, ordersD] = await Promise.all([
      api('/api/account/support'),
      optional(api('/api/account/orders'), { orders: [] }),
    ]);
    return {
      tickets: asList(support, 'tickets'),
      categories: support.categories?.length ? support.categories : SUPPORT_CATEGORIES,
      orders: asList(ordersD, 'orders').map((o) => ({ orderNumber: o.orderNumber, createdAt: o.createdAt })),
    };
  });
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>Support <em>Center</em></h1>
        <p>Open a request and follow the atelier’s replies here — no lost emails, no reference numbers to hunt for.</p>
      </div>
      {loading || error || !data
        ? <AccountState loading={loading} error={error} retry={retry} />
        : <SupportCenter initial={data.tickets} categories={data.categories} orders={data.orders} initialOrder={initialOrder} />}
    </div>
  );
}
