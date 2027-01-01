'use client';
import { useAdminPage, useAdminData, adminApi, fetchAllRows, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import ShippingClient from '@/components/admin/ShippingClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('shipping');
  const { data, loading: dataLoading, error } = useAdminData(async () => {
    const [shipping, allOrders] = await Promise.all([
      adminApi('/api/admin/settings?key=shipping').then((d) => d?.value || {}).catch(() => ({})),
      fetchAllRows('/api/admin/orders'),
    ]);
    const orders = allOrders.filter((o) => !['cancelled', 'refunded'].includes(o.status));
    const recent = allOrders
      .filter((o) => ['shipped', 'delivered', 'return_requested', 'returned'].includes(o.status))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 8);
    const stats = {
      shippingCollected: orders.reduce((s, o) => s + (o.shippingFee || 0), 0),
      shippedOrDelivered: orders.filter((o) => ['shipped', 'delivered'].includes(o.status)).length,
      awaitingShipment: orders.filter((o) => ['pending', 'confirmed', 'processing', 'packed'].includes(o.status)).length,
      freeShippingOrders: orders.filter((o) => !o.shippingFee).length,
      recent,
    };
    return { shipping, stats };
  }, [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="shipping" role={user.role} />;
  if (error) return <AdminError error={error} />;
  return <ShippingClient shipping={data.shipping} stats={data.stats} />;
}
