import { getSessionUser } from '@/lib/auth.js';
import SupportCenter from '@/components/account/SupportCenter.js';
import { ownTickets, ownOrders, SUPPORT_CATEGORIES } from '@/components/account/accountLib.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Support Center — AUREVÉ' };

export default async function SupportPage({ searchParams }) {
  const user = await getSessionUser();
  if (!user) return null;
  const sp = await searchParams;
  const [tickets, orders] = await Promise.all([ownTickets(user), ownOrders(user._id)]);
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>Support <em>Center</em></h1>
        <p>Open a request and follow the atelier’s replies here — no lost emails, no reference numbers to hunt for.</p>
      </div>
      <SupportCenter
        initial={tickets}
        categories={SUPPORT_CATEGORIES}
        orders={orders.map((o) => ({ orderNumber: o.orderNumber, createdAt: o.createdAt }))}
        initialOrder={sp?.order || ''}
      />
    </div>
  );
}
