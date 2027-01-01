import '@/styles/luxury-account.css';
import AccountShell from '@/components/account/AccountShell.js';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: { default: 'My Account', template: '%s | AUREVÉ WATCHES' },
  description: 'Your AUREVÉ account — orders, wishlist, addresses, payment history and security.',
  robots: { index: false, follow: false },
};

/* Auth gating + nav counts happen client-side in AccountShell: the
   session cookie is issued by the Express API domain (aureve-api),
   so the Next server cannot read it. 401 → /login?next=<path>. */
export default function AccountLayout({ children }) {
  return <AccountShell>{children}</AccountShell>;
}
