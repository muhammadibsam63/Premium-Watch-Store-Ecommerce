import '@/styles/luxury-account.css';
import { redirect } from 'next/navigation';
import { getSessionUser, publicUser } from '@/lib/auth.js';
import { connectDB } from '@/lib/db.js';
import { Notification, Cart, Wishlist } from '@/lib/models.js';
import AccountNav from '@/components/account/AccountNav.js';
import { ToastHost } from '@/components/checkout/ui.js';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: { default: 'My Account', template: '%s | AUREVÉ WATCHES' },
  description: 'Your AUREVÉ account — orders, wishlist, addresses, payment history and security.',
  robots: { index: false, follow: false },
};

export default async function AccountLayout({ children }) {
  const user = await getSessionUser();
  if (!user) redirect('/login?next=/account');
  let unread = 0, cartCount = 0, wishlistCount = 0;
  try {
    await connectDB();
    const [n, cart, wish] = await Promise.all([
      Notification.countDocuments({ userId: user._id, read: false }),
      Cart.findOne({ userId: user._id }).select('items.qty items.savedForLater').lean(),
      Wishlist.findOne({ userId: user._id }).select('productIds').lean(),
    ]);
    unread = n;
    cartCount = (cart?.items || []).filter((i) => !i.savedForLater)
      .reduce((s, i) => s + (i.qty || 0), 0);
    wishlistCount = wish?.productIds?.length || 0;
  } catch {}
  return (
    <main className="acct">
      <div className="container acct-wrap">
        <ToastHost />
        <div className="acct-shell">
          <AccountNav
            user={{ ...publicUser(user), avatarUrl: user?.avatarUrl || '' }}
            unread={unread} cartCount={cartCount} wishlistCount={wishlistCount}
          />
          <div className="acct-main">{children}</div>
        </div>
      </div>
    </main>
  );
}
