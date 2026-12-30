import { notFound } from 'next/navigation';
import { adminPage, ser } from '../../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CustomerDetailClient from '@/components/admin/CustomerDetailClient';
import { connectDB } from '@/lib/db';
import { User, Order, Address } from '@/lib/models';
export const dynamic = 'force-dynamic';

export default async function Page({ params }) {
  const { user, denied } = await adminPage('customers');
  if (denied) return <DeniedPanel perm="customers" role={user.role} />;
  const { id } = await params;
  await connectDB();
  const customer = await User.findById(id).select('-passwordHash -verifyTokenHash -resetTokenHash').lean().catch(() => null);
  if (!customer) notFound();
  const [orders, addresses] = await Promise.all([
    Order.find({ userId: id }).sort({ createdAt: -1 }).lean(),
    Address.find({ userId: id }).lean(),
  ]);
  const totalSpent = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status)).reduce((s, o) => s + (o.total || 0), 0);
  return <CustomerDetailClient user={ser(customer)} orders={ser(orders)} addresses={ser(addresses)} totalSpent={totalSpent} />;
}
