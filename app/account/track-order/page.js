import { getSessionUser } from '@/lib/auth.js';
import TrackPanel from '@/components/account/TrackPanel.js';
import { ownOrders, paymentState, ACTIVE_ORDER_STATUSES } from '@/components/account/accountLib.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Order Tracking — AUREVÉ' };

export default async function TrackOrderAccountPage({ searchParams }) {
  const user = await getSessionUser();
  if (!user) return null;
  const sp = await searchParams;
  const orders = await ownOrders(user._id);
  const active = orders
    .filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status))
    .map((o) => ({ ...o, payment: paymentState(o) }));
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>Order <em>Tracking</em></h1>
        <p>Your in-flight orders and their live delivery timelines, straight from the atelier.</p>
      </div>
      <TrackPanel initialActive={active} initialOrder={sp?.order || ''} />
    </div>
  );
}
