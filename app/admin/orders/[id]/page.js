'use client';
import { useParams } from 'next/navigation';
import { useAdminPage, useAdminData, adminApi, AdminLoading, AdminError } from '../../_guard';
import { DeniedPanel, Empty } from '@/components/admin/ui';
import OrderDetailClient from '@/components/admin/OrderDetailClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('orders');
  const { id } = useParams();
  const { data: order, loading: dataLoading, error } = useAdminData(
    () => adminApi(`/api/admin/orders/${id}`).catch((e) => {
      if (e?.status === 404 || e?.status === 400) return null;
      throw e;
    }), [id], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="orders" role={user.role} />;
  if (error) return <AdminError error={error} />;
  if (!order) return <Empty text="Order not found." />;
  return <OrderDetailClient order={order.order || order} />;
}
