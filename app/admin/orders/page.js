import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import OrdersClient from '@/components/admin/OrdersClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('orders');
  if (denied) return <DeniedPanel perm="orders" role={user.role} />;
  return <OrdersClient  />;
}
