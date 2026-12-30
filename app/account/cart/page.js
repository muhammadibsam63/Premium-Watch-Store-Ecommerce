import AccountCart from '@/components/account/AccountCart.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Shopping Bag — AUREVÉ' };

export default function AccountCartPage() {
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>Shopping <em>Bag</em></h1>
        <p>Your bag is saved to your account — pick up exactly where you left off, on any device.</p>
      </div>
      <AccountCart />
    </div>
  );
}
