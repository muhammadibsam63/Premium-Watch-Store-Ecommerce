import { connectDB } from '@/lib/db';
import { ActivityLog, AnalyticsEvent, Order, Coupon, Product, User } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { ORDER_STATUSES } from '@/lib/utils';
import { json, ser, handle } from '../_helpers';

function rangeStart(range) {
  const days = { '7': 7, '30': 30, '90': 90 }[range];
  return days ? new Date(Date.now() - days * 86400000) : null;
}

/* Every figure is counted from live records; revenue/AOV exclude
   cancelled and refunded orders, matching Dashboard and Reports. */
export async function GET(req) {
  try {
    await requireAdmin('analytics'); await connectDB();
    const range = new URL(req.url).searchParams.get('range') || '30';
    const since = rangeStart(range);
    const evFilter = since ? { createdAt: { $gte: since } } : {};
    const [byType, topViewed, orders, coupons, customerCount, pendingCustomers, newCustomers, productCount,
      bestSellers, lowStock, recentActivity] = await Promise.all([
      AnalyticsEvent.aggregate([{ $match: evFilter }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
      AnalyticsEvent.aggregate([
        { $match: { ...evFilter, type: 'product_view', productSlug: { $ne: null } } },
        { $group: { _id: '$productSlug', views: { $sum: 1 } } }, { $sort: { views: -1 } }, { $limit: 10 },
      ]),
      Order.find(since ? { createdAt: { $gte: since } } : {}).select('total status couponCode createdAt').lean(),
      Coupon.find().select('code usedCount type value active').sort({ usedCount: -1 }).lean(),
      User.countDocuments({ role: 'customer', status: { $ne: 'pending' } }),
      User.countDocuments({ role: 'customer', status: 'pending' }),
      User.countDocuments({ role: 'customer', status: { $ne: 'pending' }, ...(since ? { createdAt: { $gte: since } } : {}) }),
      Product.countDocuments(),
      Product.find({ soldCount: { $gt: 0 } }).sort({ soldCount: -1 }).limit(6)
        .select('name slug soldCount price salePrice images stock').lean(),
      Product.find({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } })
        .sort({ stock: 1 }).limit(10).select('name slug sku stock lowStockThreshold images').lean(),
      ActivityLog.find().sort({ createdAt: -1 }).limit(8).lean(),
    ]);
    const events = Object.fromEntries(byType.map((r) => [r._id, r.count]));
    const valid = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status));
    const revenue = valid.reduce((s, o) => s + (o.total || 0), 0);
    const names = await Product.find({ slug: { $in: topViewed.map((t) => t._id) } }).select('slug name').lean();
    const nameMap = Object.fromEntries(names.map((p) => [p.slug, p.name]));

    const orderDistribution = ORDER_STATUSES
      .map((status) => ({ status, count: orders.filter((o) => o.status === status).length }))
      .filter((r) => r.count > 0);

    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
      days.push({ day: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }), revenue: 0, orders: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.day, d]));
    for (const o of valid) {
      const row = dayMap.get(new Date(o.createdAt).toISOString().slice(0, 10));
      if (row) { row.revenue += o.total || 0; row.orders++; }
    }

    return json({
      range, events,
      views: events.product_view || events.page_view || 0,
      addToCart: events.add_to_cart || 0,
      checkoutStart: events.checkout_start || 0,
      orderComplete: events.order_complete || 0,
      conversion: (events.product_view || events.page_view) ? ((events.order_complete || 0) / (events.product_view || events.page_view) * 100) : 0,
      revenue, orderCount: valid.length, totalOrders: orders.length,
      aov: valid.length ? Math.round(revenue / valid.length) : 0,
      couponOrders: valid.filter((o) => o.couponCode).length,
      customers: customerCount, pendingCustomers, newCustomers, products: productCount,
      orderDistribution, salesTrend: days,
      bestSellers: ser(bestSellers), lowStock: ser(lowStock),
      recentActivity: ser(recentActivity),
      coupons: ser(coupons),
      topViewed: topViewed.map((t) => ({ slug: t._id, name: nameMap[t._id] || t._id, views: t.views })),
    });
  } catch (e) { return handle(e); }
}
