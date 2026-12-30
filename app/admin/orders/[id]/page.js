import { notFound } from 'next/navigation';
import { adminPage, ser } from '../../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import OrderDetailClient from '@/components/admin/OrderDetailClient';
import { connectDB } from '@/lib/db';
import { Order } from '@/lib/models';
export const dynamic = 'force-dynamic';

export default async function Page({ params }) {
  const { user, denied } = await adminPage('orders');
  if (denied) return <DeniedPanel perm="orders" role={user.role} />;
  const { id } = await params;
  await connectDB();
  const order = await Order.findById(id).lean().catch(() => null);
  if (!order) notFound();
  return <OrderDetailClient order={ser(order)} />;
}
