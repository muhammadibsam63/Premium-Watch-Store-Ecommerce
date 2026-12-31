import Link from 'next/link';
import { getSessionUser, publicUser } from '@/lib/auth.js';
import { connectDB } from '@/lib/db.js';
import { Address } from '@/lib/models.js';
import { serialize } from '@/lib/data.js';
import CheckoutView from '@/components/checkout/CheckoutView.js';
import { ToastHost } from '@/components/checkout/ui.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Checkout — AUREVÉ' };

export default async function CheckoutPage() {
  const user = await getSessionUser();
  let addresses = [];
  if (user) {
    try {
      await connectDB();
      addresses = serialize(await Address.find({ userId: user._id }).sort({ isDefault: -1, createdAt: -1 }).lean());
    } catch {}
  }
  return (
    <>
      <ToastHost />
      <section className="lx-hero">
        <div className="container-wide lx-hero-inner" style={{ paddingBottom: 'clamp(2rem,4vw,3.2rem)' }}>
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span>
            <Link href="/cart">Your Bag</Link><span className="sep">/</span>
            <span aria-current="page">Checkout</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">Secure Checkout</span></div>
          <h1>Almost <em>yours</em></h1>
          <p className="lx-lead">Four short sections — contact, delivery, payment, review. Cash on Delivery across Pakistan — nothing is charged now.</p>
        </div>
      </section>
      <section className="lx-section tight">
        <div className="container-wide">
          <CheckoutView user={user ? publicUser(user) : null} addresses={addresses} />
        </div>
      </section>
    </>
  );
}
