'use client';
/* Account layout shell — client-side because the session cookie belongs
   to the Express API domain and is invisible to the Next server.
   Gates the whole /account subtree: 401 → /login?next=<path>. */
import AccountNav from '@/components/account/AccountNav.js';
import { ToastHost } from '@/components/checkout/ui.js';
import { api, useAccountData, AccountState, asList, optional } from '@/components/account/clientAccount.js';

export default function AccountShell({ children }) {
  const { loading, error, data, retry } = useAccountData(async () => {
    const profile = await api('/api/account/profile'); // 401 → login redirect
    const [notifsD, cartD, wishlistD] = await Promise.all([
      optional(api('/api/account/notifications'), { notifications: [] }),
      optional(api('/api/cart'), { cart: { items: [] } }),
      optional(api('/api/wishlist'), { products: [], count: 0 }),
    ]);
    const cartItems = cartD.cart?.items || cartD.items || [];
    return {
      user: profile.user,
      unread: asList(notifsD, 'notifications').filter((n) => !n.read).length,
      cartCount: cartItems.filter((i) => !i.savedForLater)
        .reduce((s, i) => s + (i.qty || 0), 0),
      wishlistCount: wishlistD.count ?? asList(wishlistD, 'products').length,
    };
  });
  return (
    <main className="acct">
      <div className="container acct-wrap">
        <ToastHost />
        {loading || error || !data ? (
          <AccountState loading={loading} error={error} retry={retry} />
        ) : (
          <div className="acct-shell">
            <AccountNav
              user={data.user}
              unread={data.unread} cartCount={data.cartCount} wishlistCount={data.wishlistCount}
            />
            <div className="acct-main">{children}</div>
          </div>
        )}
      </div>
    </main>
  );
}
