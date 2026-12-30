import { getSessionUser } from '@/lib/auth.js';
import RecentlyViewedGrid from '@/components/account/RecentlyViewedGrid.js';
import { recentlyViewed } from '@/components/account/accountLib.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Recently Viewed — AUREVÉ' };

export default async function RecentlyViewedPage() {
  const user = await getSessionUser();
  if (!user) return null;
  const products = await recentlyViewed(user._id);
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>Recently <em>Viewed</em></h1>
        <p>Timepieces you have been admiring, remembered on your account across devices.</p>
      </div>
      <RecentlyViewedGrid initial={products} />
    </div>
  );
}
