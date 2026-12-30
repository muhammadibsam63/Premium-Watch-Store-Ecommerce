import { adminPage, ser } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import ShippingClient from '@/components/admin/ShippingClient';
import { connectDB } from '@/lib/db';
import { Order } from '@/lib/models';
import { getSettings } from '@/lib/data';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('shipping');
  if (denied) return <DeniedPanel perm="shipping" role={user.role} />;
  await connectDB();
  const [settings, orders, recent] = await Promise.all([
    getSettings().catch(() => ({})),
    Order.find({ status: { $nin: ['cancelled', 'refunded'] } }).select('shippingFee status').lean(),
    Order.find({ status: { $in: ['shipped', 'delivered', 'return_requested', 'returned'] } })
      .sort({ createdAt: -1 }).limit(8)
      .select('orderNumber shippingAddress shippingMethod shippingFee status trackingNumber courier createdAt').lean(),
  ]);
  const stats = {
    shippingCollected: orders.reduce((s, o) => s + (o.shippingFee || 0), 0),
    shippedOrDelivered: orders.filter((o) => ['shipped', 'delivered'].includes(o.status)).length,
    awaitingShipment: orders.filter((o) => ['pending', 'confirmed', 'processing', 'packed'].includes(o.status)).length,
    freeShippingOrders: orders.filter((o) => !o.shippingFee).length,
    recent: ser(recent),
  };
  return <ShippingClient shipping={settings.shipping || {}} stats={stats} />;
}
