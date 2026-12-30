import { connectDB } from '@/lib/db';
import { Order, Product, User } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, handle, bad } from '../_helpers';

const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const toCsv = (rows) => '﻿' + rows.map((r) => r.map(csvEsc).join(',')).join('\n');
const csvResponse = (filename, rows) => new Response(toCsv(rows), {
  headers: {
    'Content-Type': 'text/csv;charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
  },
});

/**
 * GET /api/admin/reports?range=30            → daily sales JSON
 * GET /api/admin/reports?range=30&format=csv&type=sales|orders|customers|inventory
 * CSV is generated server-side from live records (PDF = print view on the
 * Reports page, which renders the same figures).
 */
export async function GET(req) {
  try {
    const actor = await requireAdmin('reports'); await connectDB();
    const params = new URL(req.url).searchParams;
    const range = params.get('range') || '30';
    const days = { '7': 7, '30': 30, '90': 90 }[range];
    const since = days ? new Date(Date.now() - days * 86400000) : null;
    const filter = since ? { createdAt: { $gte: since } } : {};

    if (params.get('format') === 'csv') {
      const type = params.get('type') || 'sales';
      let rows;
      if (type === 'orders') {
        const orders = await Order.find(filter).sort({ createdAt: -1 }).lean();
        rows = [
          ['order_number', 'date', 'customer', 'email', 'phone', 'city', 'items', 'subtotal', 'discount', 'shipping_fee', 'total', 'coupon', 'shipping_method', 'payment_method', 'payment_status', 'status'],
          ...orders.map((o) => [
            o.orderNumber, new Date(o.createdAt).toISOString(), o.customer?.name, o.customer?.email,
            o.customer?.phone, o.shippingAddress?.city,
            (o.items || []).map((i) => `${i.name} x${i.qty}`).join('; '),
            o.subtotal, o.discount, o.shippingFee, o.total, o.couponCode || '',
            o.shippingMethod, o.paymentMethod, o.paymentStatus, o.status,
          ]),
        ];
      } else if (type === 'customers') {
        const [users, stats] = await Promise.all([
          User.find({ role: 'customer' }).select('name email phone status emailVerified marketingConsent createdAt').sort({ createdAt: -1 }).lean(),
          Order.aggregate([
            { $match: { status: { $nin: ['cancelled', 'refunded'] } } },
            { $group: { _id: '$userId', orders: { $sum: 1 }, spent: { $sum: '$total' } } },
          ]),
        ]);
        const map = new Map(stats.map((s) => [String(s._id), s]));
        rows = [
          ['name', 'email', 'phone', 'status', 'email_verified', 'marketing_consent', 'orders', 'total_spent', 'joined'],
          ...users.map((u) => {
            const s = map.get(String(u._id)) || { orders: 0, spent: 0 };
            return [u.name, u.email, u.phone || '', u.status || 'active', u.emailVerified ? 'yes' : 'no',
              u.marketingConsent ? 'yes' : 'no', s.orders, s.spent, new Date(u.createdAt).toISOString()];
          }),
        ];
      } else if (type === 'inventory') {
        const products = await Product.find().sort({ stock: 1 })
          .select('name sku slug price salePrice stock lowStockThreshold status collectionSlug soldCount').lean();
        rows = [
          ['product', 'sku', 'slug', 'collection', 'price', 'sale_price', 'stock', 'low_stock_threshold', 'sold', 'status'],
          ...products.map((p) => [p.name, p.sku, p.slug, p.collectionSlug || '', p.price, p.salePrice ?? '',
            p.stock, p.lowStockThreshold, p.soldCount || 0, p.status]),
        ];
      } else if (type === 'sales') {
        const orders = await Order.find(filter).select('total status paymentMethod discount shippingFee createdAt').lean();
        const byDay = new Map();
        for (const o of orders) {
          const day = new Date(o.createdAt).toISOString().slice(0, 10);
          const r = byDay.get(day) || { day, orders: 0, revenue: 0, discounts: 0, shipping: 0, cancelled: 0, cod: 0, online: 0 };
          r.orders++;
          if (['cancelled', 'refunded'].includes(o.status)) r.cancelled++;
          else { r.revenue += o.total || 0; r.discounts += o.discount || 0; r.shipping += o.shippingFee || 0; }
          if (o.paymentMethod === 'cod') r.cod++; else r.online++;
          byDay.set(day, r);
        }
        const dayRows = [...byDay.values()].sort((a, b) => b.day.localeCompare(a.day));
        rows = [
          ['day', 'orders', 'revenue', 'discounts', 'shipping', 'cancelled', 'cod_orders', 'online_orders'],
          ...dayRows.map((r) => [r.day, r.orders, r.revenue, r.discounts, r.shipping, r.cancelled, r.cod, r.online]),
        ];
      } else {
        throw bad(`Unknown report type "${type}"`);
      }
      await logActivity(actor, 'report-export', 'Report', type, `${rows.length - 1} row(s), range ${range}`);
      return csvResponse(`aureve-${type}-report-${range}.csv`, rows);
    }

    const orders = await Order.find(filter).select('total status paymentMethod discount shippingFee createdAt').lean();
    const byDay = new Map();
    for (const o of orders) {
      const day = new Date(o.createdAt).toISOString().slice(0, 10);
      const r = byDay.get(day) || { day, orders: 0, revenue: 0, discounts: 0, shipping: 0, cancelled: 0, cod: 0, online: 0 };
      r.orders++;
      if (['cancelled', 'refunded'].includes(o.status)) r.cancelled++;
      else { r.revenue += o.total || 0; r.discounts += o.discount || 0; r.shipping += o.shippingFee || 0; }
      if (o.paymentMethod === 'cod') r.cod++; else r.online++;
      byDay.set(day, r);
    }
    const rows = [...byDay.values()].sort((a, b) => b.day.localeCompare(a.day));
    const totals = rows.reduce((t, r) => ({ orders: t.orders + r.orders, revenue: t.revenue + r.revenue, discounts: t.discounts + r.discounts, shipping: t.shipping + r.shipping, cancelled: t.cancelled + r.cancelled }), { orders: 0, revenue: 0, discounts: 0, shipping: 0, cancelled: 0 });
    return json({ range, rows, totals });
  } catch (e) { return handle(e); }
}
