'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import OrdersClient from '@/components/admin/OrdersClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('orders');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="orders" role={user.role} />;
  return <OrdersClient  />;
}
