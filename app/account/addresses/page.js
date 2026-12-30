import { getSessionUser } from '@/lib/auth.js';
import { connectDB } from '@/lib/db.js';
import { Address } from '@/lib/models.js';
import { serialize } from '@/lib/data.js';
import AddressesManager from '@/components/account/AddressesManager.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My Addresses — AUREVÉ' };
export default async function AddressesPage() {
  const user = await getSessionUser();
  if (!user) return null;
  await connectDB();
  const addresses = serialize(await Address.find({ userId: user._id }).sort({ isDefault: -1, createdAt: -1 }).lean());
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>My <em>Addresses</em></h1>
        <p>Delivery addresses for faster, insured checkout across Pakistan.</p>
      </div>
      <AddressesManager initial={addresses} />
    </div>
  );
}
