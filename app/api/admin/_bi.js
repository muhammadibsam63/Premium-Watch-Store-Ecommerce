import { ActivityLog, Category, Collection, Order, Product, User } from '@/lib/models';
import { bad } from './_helpers';

/* ── AUREVÉ Admin BI + catalogue server logic ──────────────────────────────
   Every figure is aggregated from live Mongo records. Revenue and sold
   quantities exclude cancelled + refunded orders (matching Dashboard /
   Analytics / Reports). Day boundaries use Asia/Karachi (UTC+5, no DST),
   the house timezone, so "Today" means today in Pakistan on any host. */

export const TZ = 'Asia/Karachi';
const PKT_MS = 5 * 3600000;
export const OPEN_ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'packed'];
export const VALID_ORDER_MATCH = { status: { $nin: ['cancelled', 'refunded'] } };

/** Product deletion is restricted to the top of the role matrix. Product
 *  managers / managers can create, edit, publish and import, but only
 *  super_admin and admin may permanently delete a product (single or bulk). */
export const DELETE_PRODUCT_ROLES = ['super_admin', 'admin'];
export const canDeleteProducts = (role) => DELETE_PRODUCT_ROLES.includes(role);
export function assertCanDeleteProducts(actor) {
  if (!canDeleteProducts(actor?.role)) {
    throw bad(`Your role (${String(actor?.role || '').replace(/_/g, ' ')}) cannot delete products. Deletion is restricted to Super Admin and Admin — unpublish the product instead, or ask an admin.`, 403);
  }
}

/* ── Date ranges ─────────────────────────────────────────────────────────── */
const pktDateKey = (d) => new Date(new Date(d).getTime() + PKT_MS).toISOString().slice(0, 10);
const pktMidnightUtc = (key) => new Date(`${key}T00:00:00.000Z`).getTime() - PKT_MS;
const addDaysKey = (key, n) => new Date(new Date(`${key}T00:00:00.000Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
const isDateKey = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** Parse ?range=today|7|30|90|custom&from=YYYY-MM-DD&to=YYYY-MM-DD
 *  Returns { range, fromKey, toKey, start:Date, end:Date(exclusive), days, label } */
export function parseRange(params, now = new Date()) {
  const range = ['today', '7', '30', '90', 'custom'].includes(params.get('range')) ? params.get('range') : '30';
  const todayKey = pktDateKey(now);
  let fromKey; let toKey = todayKey;
  if (range === 'today') fromKey = todayKey;
  else if (range === 'custom') {
    fromKey = params.get('from'); toKey = params.get('to') || todayKey;
    if (!isDateKey(fromKey) || !isDateKey(toKey)) throw bad('Custom range needs valid from and to dates (YYYY-MM-DD).');
    if (fromKey > toKey) throw bad('Custom range start date must be on or before the end date.');
  } else fromKey = addDaysKey(todayKey, -(Number(range) - 1));
  const days = Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / 86400000) + 1;
  if (days > 366) throw bad('Date range is limited to 366 days.');
  const label = range === 'today' ? 'Today'
    : range === 'custom' ? `${fromKey} → ${toKey}`
    : `Last ${range} days`;
  return {
    range, fromKey, toKey, days, label,
    start: new Date(pktMidnightUtc(fromKey)),
    end: new Date(pktMidnightUtc(addDaysKey(toKey, 1))),
  };
}

const dayLabel = (key) => new Date(`${key}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' });

/** Bucket daily rows ({key, ...nums}) into chart points: hourly is handled
 *  separately for "today"; <=31 days daily, otherwise 7-day buckets. */
function bucketize(range, dailyRows, fields) {
  const byKey = new Map(dailyRows.map((r) => [r.key, r]));
  const keys = [];
  for (let k = range.fromKey; k <= range.toKey; k = addDaysKey(k, 1)) keys.push(k);
  const size = keys.length <= 31 ? 1 : 7;
  const points = [];
  for (let i = 0; i < keys.length; i += size) {
    const chunk = keys.slice(i, i + size);
    const point = { key: chunk[0], label: size === 1 ? dayLabel(chunk[0]) : `${dayLabel(chunk[0])} – ${dayLabel(chunk[chunk.length - 1])}` };
    for (const f of fields) point[f] = chunk.reduce((s, k) => s + (byKey.get(k)?.[f] || 0), 0);
    points.push(point);
  }
  return points;
}

/* ── Dashboard BI ────────────────────────────────────────────────────────── */
export async function getDashboardData(range) {
  const inRange = { createdAt: { $gte: range.start, $lt: range.end } };
  const validInRange = { ...inRange, ...VALID_ORDER_MATCH };
  const dayExpr = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } };
  const hourExpr = { $hour: { date: '$createdAt', timezone: TZ } };

  const [
    orderStatusRows, dailyOrders, hourlyOrders, dailyCustomers, hourlyCustomers, customersBefore,
    totalCustomers, pendingCustomers, productAgg, pendingOrdersNow,
    byCollectionRows, bestSellerRows, recentOrders, recentRegistrations,
    collections, lowOutProducts,
    customerAgg, orderTotalsAgg, recentActivity,
  ] = await Promise.all([
    Order.aggregate([{ $match: inRange }, { $group: { _id: '$status', count: { $sum: 1 }, revenue: { $sum: { $ifNull: ['$total', 0] } } } }]),
    Order.aggregate([
      { $match: validInRange },
      { $group: { _id: dayExpr, revenue: { $sum: { $ifNull: ['$total', 0] } }, orders: { $sum: 1 } } },
    ]),
    range.range === 'today'
      ? Order.aggregate([
        { $match: validInRange },
        { $group: { _id: hourExpr, revenue: { $sum: { $ifNull: ['$total', 0] } }, orders: { $sum: 1 } } },
      ])
      : Promise.resolve([]),
    User.aggregate([
      { $match: { role: 'customer', status: { $ne: 'pending' }, ...inRange } },
      { $group: { _id: dayExpr, count: { $sum: 1 } } },
    ]),
    range.range === 'today'
      ? User.aggregate([
        { $match: { role: 'customer', status: { $ne: 'pending' }, ...inRange } },
        { $group: { _id: hourExpr, count: { $sum: 1 } } },
      ])
      : Promise.resolve([]),
    User.countDocuments({ role: 'customer', status: { $ne: 'pending' }, createdAt: { $lt: range.start } }),
    User.countDocuments({ role: 'customer', status: { $ne: 'pending' } }),
    User.countDocuments({ role: 'customer', status: 'pending' }),
    Product.aggregate([{
      $group: {
        _id: null,
        total: { $sum: 1 },
        published: { $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] } },
        draft: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] } },
        archived: { $sum: { $cond: [{ $eq: ['$status', 'archived'] }, 1, 0] } },
        featured: { $sum: { $cond: ['$featured', 1, 0] } },
        outOfStock: { $sum: { $cond: [{ $lte: ['$stock', 0] }, 1, 0] } },
        lowStock: { $sum: { $cond: [{ $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 3] }] }] }, 1, 0] } },
        units: { $sum: { $ifNull: ['$stock', 0] } },
        inventoryValue: {
          $sum: {
            $multiply: [
              { $ifNull: ['$stock', 0] },
              { $cond: [{ $and: [{ $gt: [{ $ifNull: ['$salePrice', 0] }, 0] }, { $lt: ['$salePrice', '$price'] }] }, '$salePrice', '$price'] },
            ],
          },
        },
      },
    }]),
    Order.countDocuments({ status: { $in: OPEN_ORDER_STATUSES } }),
    Order.aggregate([
      { $match: validInRange },
      { $unwind: '$items' },
      {
        $lookup: {
          from: 'products', localField: 'items.slug', foreignField: 'slug', as: 'prod',
          pipeline: [{ $project: { collectionSlug: 1 } }],
        },
      },
      {
        $group: {
          _id: {
            $cond: [
              { $ne: [{ $ifNull: ['$items.customConfig', null] }, null] },
              '__custom__',
              { $ifNull: [{ $arrayElemAt: ['$prod.collectionSlug', 0] }, '__other__'] },
            ],
          },
          revenue: { $sum: { $multiply: [{ $ifNull: ['$items.unitPrice', 0] }, { $ifNull: ['$items.qty', 0] }] } },
          units: { $sum: { $ifNull: ['$items.qty', 0] } },
          lines: { $sum: 1 },
        },
      },
      { $sort: { revenue: -1 } },
    ]),
    Order.aggregate([
      { $match: validInRange },
      { $unwind: '$items' },
      { $match: { 'items.slug': { $nin: [null, ''] }, 'items.customConfig': null } },
      {
        $group: {
          _id: '$items.slug',
          name: { $first: '$items.name' },
          image: { $first: '$items.image' },
          units: { $sum: { $ifNull: ['$items.qty', 0] } },
          revenue: { $sum: { $multiply: [{ $ifNull: ['$items.unitPrice', 0] }, { $ifNull: ['$items.qty', 0] }] } },
        },
      },
      { $sort: { units: -1, revenue: -1 } },
      { $limit: 8 },
    ]),
    Order.find(inRange).sort({ createdAt: -1 }).limit(8)
      .select('orderNumber customer.name total status paymentStatus createdAt items').lean(),
    User.find({ role: 'customer', ...inRange }).sort({ createdAt: -1 }).limit(8)
      .select('name email status emailVerified createdAt').lean(),
    Collection.find().select('name slug').lean(),
    Product.find({ $expr: { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 3] }] } })
      .sort({ stock: 1, updatedAt: -1 }).limit(8)
      .select('name slug sku stock lowStockThreshold status images').lean(),
    // Customer lifecycle snapshot (all-time, role=customer only).
    User.aggregate([
      { $match: { role: 'customer' } },
      {
        $group: {
          _id: null,
          registered: { $sum: 1 },
          verified: { $sum: { $cond: ['$emailVerified', 1, 0] } },
          active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          suspended: { $sum: { $cond: [{ $eq: ['$status', 'suspended'] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
          deleted: { $sum: { $cond: [{ $eq: ['$status', 'deleted'] }, 1, 0] } },
        },
      },
    ]),
    // Order snapshot (all-time): pending fulfilment + completed.
    Order.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          pending: { $sum: { $cond: [{ $in: ['$status', OPEN_ORDER_STATUSES] }, 1, 0] } },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] } },
          revenueAllTime: {
            $sum: {
              $cond: [
                { $in: ['$status', ['cancelled', 'refunded']] }, 0,
                { $ifNull: ['$total', 0] },
              ],
            },
          },
        },
      },
    ]),
    ActivityLog.find().sort({ createdAt: -1 }).limit(8)
      .select('actor actorRole action entity entityId details createdAt').lean(),
  ]);

  const statusMap = Object.fromEntries(orderStatusRows.map((r) => [r._id, r]));
  const totalOrders = orderStatusRows.reduce((s, r) => s + r.count, 0);
  const revenue = orderStatusRows
    .filter((r) => !['cancelled', 'refunded'].includes(r._id))
    .reduce((s, r) => s + r.revenue, 0);
  const validOrders = totalOrders - (statusMap.cancelled?.count || 0) - (statusMap.refunded?.count || 0);
  const pendingInRange = OPEN_ORDER_STATUSES.reduce((s, st) => s + (statusMap[st]?.count || 0), 0);
  const newCustomers = dailyCustomers.reduce((s, r) => s + r.count, 0);
  const inv = productAgg[0] || { total: 0, published: 0, draft: 0, archived: 0, featured: 0, outOfStock: 0, lowStock: 0, units: 0, inventoryValue: 0 };
  const healthy = Math.max(0, inv.total - inv.outOfStock - inv.lowStock);

  // Series: hourly for today, daily/weekly buckets otherwise.
  let series;
  if (range.range === 'today') {
    const byHour = new Map(hourlyOrders.map((r) => [r._id, r]));
    const custByHour = new Map(hourlyCustomers.map((r) => [r._id, r.count]));
    let cumulative = customersBefore;
    series = Array.from({ length: 24 }, (_, h) => {
      const newCustomers = custByHour.get(h) || 0;
      cumulative += newCustomers;
      return {
        key: String(h), label: `${String(h).padStart(2, '0')}:00`,
        revenue: byHour.get(h)?.revenue || 0, orders: byHour.get(h)?.orders || 0,
        newCustomers, cumulativeCustomers: cumulative,
      };
    });
  } else {
    const orderPoints = bucketize(range, dailyOrders.map((r) => ({ key: r._id, revenue: r.revenue, orders: r.orders })), ['revenue', 'orders']);
    const custPoints = bucketize(range, dailyCustomers.map((r) => ({ key: r._id, newCustomers: r.count })), ['newCustomers']);
    let cumulative = customersBefore;
    series = orderPoints.map((p, i) => {
      cumulative += custPoints[i]?.newCustomers || 0;
      return { ...p, newCustomers: custPoints[i]?.newCustomers || 0, cumulativeCustomers: cumulative };
    });
  }

  const collName = Object.fromEntries(collections.map((c) => [c.slug, c.name]));
  const salesByCollection = byCollectionRows.map((r) => ({
    slug: r._id,
    name: r._id === '__custom__' ? 'Custom builds' : r._id === '__other__' ? 'Other / uncategorised' : (collName[r._id] || r._id),
    revenue: r.revenue, units: r.units, lines: r.lines,
  }));

  // Enrich best sellers with current product state (stock/status/thumb).
  const sellerProducts = bestSellerRows.length
    ? await Product.find({ slug: { $in: bestSellerRows.map((r) => r._id) } })
      .select('slug name sku stock status price salePrice images').lean()
    : [];
  const sellerBySlug = Object.fromEntries(sellerProducts.map((p) => [p.slug, p]));
  const bestSellers = bestSellerRows.map((r) => {
    const p = sellerBySlug[r._id];
    return {
      slug: r._id, name: p?.name || r.name || r._id, sku: p?.sku || '',
      image: p?.images?.[0]?.url || r.image || '',
      units: r.units, revenue: r.revenue,
      stock: p ? p.stock : null, status: p?.status || 'removed',
      price: p ? (p.salePrice && p.salePrice < p.price ? p.salePrice : p.price) : null,
    };
  });

  return {
    range: { key: range.range, label: range.label, from: range.fromKey, to: range.toKey, days: range.days, timezone: TZ },
    stats: {
      revenue, totalOrders, validOrders,
      aov: validOrders ? Math.round(revenue / validOrders) : 0,
      totalCustomers, newCustomers, pendingCustomers,
      // Customer lifecycle (all-time snapshot)
      registeredCustomers: customerAgg[0]?.registered || 0,
      verifiedCustomers: customerAgg[0]?.verified || 0,
      activeCustomers: customerAgg[0]?.active || 0,
      suspendedCustomers: customerAgg[0]?.suspended || 0,
      pendingVerificationCustomers: customerAgg[0]?.pending || 0,
      deletedCustomers: customerAgg[0]?.deleted || 0,
      // Orders (all-time snapshot; range figures above stay range-scoped)
      ordersAllTime: orderTotalsAgg[0]?.total || 0,
      completedOrders: orderTotalsAgg[0]?.completed || 0,
      revenueAllTime: orderTotalsAgg[0]?.revenueAllTime || 0,
      totalProducts: inv.total, published: inv.published, draft: inv.draft, archived: inv.archived,
      featured: inv.featured, lowStock: inv.lowStock, outOfStock: inv.outOfStock,
      pendingOrders: pendingOrdersNow, pendingInRange,
      delivered: statusMap.delivered?.count || 0,
      cancelled: statusMap.cancelled?.count || 0,
    },
    series,
    orderDistribution: orderStatusRows
      .map((r) => ({ status: r._id, count: r.count, revenue: r.revenue }))
      .sort((a, b) => b.count - a.count),
    salesByCollection,
    bestSellers,
    recentOrders: recentOrders.map((o) => ({
      id: String(o._id), orderNumber: o.orderNumber, customer: o.customer?.name || '—',
      total: o.total || 0, status: o.status, paymentStatus: o.paymentStatus,
      items: (o.items || []).reduce((s, i) => s + (i.qty || 0), 0), createdAt: o.createdAt,
    })),
    recentRegistrations: recentRegistrations.map((u) => ({
      id: String(u._id), name: u.name, email: u.email, status: u.status,
      emailVerified: !!u.emailVerified, createdAt: u.createdAt,
    })),
    recentActivity: recentActivity.map((a) => ({
      id: String(a._id), actor: a.actor || 'system', actorRole: a.actorRole || '',
      action: a.action || '', entity: a.entity || '', details: a.details || '',
      createdAt: a.createdAt,
    })),
    inventory: {
      total: inv.total, published: inv.published, draft: inv.draft, archived: inv.archived,
      featured: inv.featured, outOfStock: inv.outOfStock, lowStock: inv.lowStock, healthy,
      units: inv.units, inventoryValue: inv.inventoryValue,
      attention: lowOutProducts.map((p) => ({
        id: String(p._id), name: p.name, slug: p.slug, sku: p.sku, stock: p.stock,
        lowStockThreshold: p.lowStockThreshold ?? 3, status: p.status, image: p.images?.[0]?.url || '',
      })),
    },
  };
}

/* ── Catalogue query ─────────────────────────────────────────────────────── */
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function productFilterFromParams(params) {
  const filter = {};
  const q = (params.get('q') || '').trim();
  if (q) filter.$or = ['name', 'sku', 'slug'].map((f) => ({ [f]: { $regex: escRe(q), $options: 'i' } }));
  const status = params.get('status');
  if (['published', 'draft', 'archived'].includes(status)) filter.status = status;
  if (params.get('collection')) filter.collectionSlug = params.get('collection');
  if (params.get('category')) filter.categorySlugs = params.get('category');
  const featured = params.get('featured');
  if (featured === 'true') filter.featured = true;
  if (featured === 'false') filter.featured = { $ne: true };
  const stockStatus = params.get('stock');
  if (stockStatus === 'out') filter.stock = { $lte: 0 };
  else if (stockStatus === 'in') filter.stock = { $gt: 0 };
  else if (stockStatus === 'low') {
    filter.$expr = { $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 3] }] }] };
  }
  const minPrice = params.get('minPrice'); const maxPrice = params.get('maxPrice');
  const price = {};
  if (minPrice !== null && minPrice !== '' && Number.isFinite(Number(minPrice))) price.$gte = Number(minPrice);
  if (maxPrice !== null && maxPrice !== '' && Number.isFinite(Number(maxPrice))) price.$lte = Number(maxPrice);
  if (Object.keys(price).length) filter.price = price;
  return filter;
}

export const PRODUCT_SORTS = {
  updated_desc: { updatedAt: -1 }, updated_asc: { updatedAt: 1 },
  created_desc: { createdAt: -1 }, created_asc: { createdAt: 1 },
  name_asc: { name: 1 }, name_desc: { name: -1 },
  price_asc: { price: 1 }, price_desc: { price: -1 },
  stock_asc: { stock: 1 }, stock_desc: { stock: -1 },
  sold_desc: { soldQty: -1, updatedAt: -1 }, sold_asc: { soldQty: 1, updatedAt: -1 },
};

/** Sold quantity per product slug, counted from real order lines
 *  (cancelled/refunded excluded) — never the cached soldCount counter. */
export async function soldQtyBySlug(slugs) {
  if (!slugs?.length) return {};
  const rows = await Order.aggregate([
    { $match: VALID_ORDER_MATCH },
    { $unwind: '$items' },
    { $match: { 'items.slug': { $in: slugs }, 'items.customConfig': null } },
    { $group: { _id: '$items.slug', soldQty: { $sum: { $ifNull: ['$items.qty', 0] } }, soldRevenue: { $sum: { $multiply: [{ $ifNull: ['$items.unitPrice', 0] }, { $ifNull: ['$items.qty', 0] }] } } } },
  ]);
  return Object.fromEntries(rows.map((r) => [r._id, { soldQty: r.soldQty, soldRevenue: r.soldRevenue }]));
}

const soldLookupStage = {
  $lookup: {
    from: 'orders',
    let: { slug: '$slug' },
    pipeline: [
      { $match: { ...VALID_ORDER_MATCH, $expr: { $in: ['$$slug', { $ifNull: ['$items.slug', []] }] } } },
      { $unwind: '$items' },
      { $match: { 'items.customConfig': null, $expr: { $eq: ['$items.slug', '$$slug'] } } },
      { $group: { _id: null, soldQty: { $sum: { $ifNull: ['$items.qty', 0] } } } },
    ],
    as: '__sold',
  },
};

export async function listProducts({ filter, sortKey, page, limit }) {
  const sort = PRODUCT_SORTS[sortKey] || PRODUCT_SORTS.updated_desc;
  const needsSoldSort = sortKey === 'sold_desc' || sortKey === 'sold_asc';
  let rows; let total;
  if (needsSoldSort) {
    const [facet] = await Product.aggregate([
      { $match: filter },
      soldLookupStage,
      { $addFields: { soldQty: { $ifNull: [{ $arrayElemAt: ['$__sold.soldQty', 0] }, 0] } } },
      { $project: { __sold: 0 } },
      { $sort: sort },
      { $facet: { rows: [{ $skip: (page - 1) * limit }, { $limit: limit }], meta: [{ $count: 'total' }] } },
    ]);
    rows = facet.rows; total = facet.meta[0]?.total || 0;
  } else {
    [rows, total] = await Promise.all([
      Product.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);
    const sold = await soldQtyBySlug(rows.map((r) => r.slug));
    rows = rows.map((r) => ({ ...r, soldQty: sold[r.slug]?.soldQty || 0 }));
  }
  return { rows, total };
}

export async function catalogueMeta() {
  const [agg, categories, collections] = await Promise.all([
    Product.aggregate([{
      $group: {
        _id: null, total: { $sum: 1 },
        published: { $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] } },
        draft: { $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] } },
        archived: { $sum: { $cond: [{ $eq: ['$status', 'archived'] }, 1, 0] } },
        featured: { $sum: { $cond: ['$featured', 1, 0] } },
        outOfStock: { $sum: { $cond: [{ $lte: ['$stock', 0] }, 1, 0] } },
        lowStock: { $sum: { $cond: [{ $and: [{ $gt: ['$stock', 0] }, { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 3] }] }] }, 1, 0] } },
      },
    }]),
    Category.find().sort({ sortOrder: 1, name: 1 }).select('name slug').lean(),
    Collection.find().sort({ sortOrder: 1, name: 1 }).select('name slug').lean(),
  ]);
  const s = agg[0] || { total: 0, published: 0, draft: 0, archived: 0, featured: 0, outOfStock: 0, lowStock: 0 };
  return {
    stats: s,
    categories: categories.map((c) => ({ name: c.name, slug: c.slug })),
    collections: collections.map((c) => ({ name: c.name, slug: c.slug })),
  };
}

/* ── CSV ─────────────────────────────────────────────────────────────────── */
export const CSV_COLUMNS = [
  'name', 'sku', 'slug', 'description', 'story', 'price', 'salePrice', 'stock', 'lowStockThreshold',
  'status', 'collectionSlug', 'categories', 'gender', 'movement', 'caseMaterial', 'caseSize',
  'dialColor', 'strapMaterial', 'strapColor', 'waterResistance', 'glass', 'warranty',
  'featured', 'bestseller', 'newArrival', 'limited', 'images', 'image', 'seoTitle', 'seoDescription',
  'tags', 'soldQty', 'updatedAt',
];

export function productToCsvRow(p) {
  const images = (p.images || []).map((i) => i.url).filter(Boolean);
  return {
    name: p.name, sku: p.sku, slug: p.slug, description: p.description || '', story: p.story || '',
    price: p.price, salePrice: p.salePrice ?? '', stock: p.stock ?? 0,
    lowStockThreshold: p.lowStockThreshold ?? 3, status: p.status,
    collectionSlug: p.collectionSlug || '', categories: (p.categorySlugs || []).join('|'),
    gender: p.gender || 'unisex', movement: p.movement || '', caseMaterial: p.caseMaterial || '',
    caseSize: p.caseSize || '', dialColor: p.dialColor || '', strapMaterial: p.strapMaterial || '',
    strapColor: p.strapColor || '', waterResistance: p.waterResistance || '', glass: p.glass || '',
    warranty: p.warranty || '', featured: p.featured ? 'true' : 'false',
    bestseller: p.bestseller ? 'true' : 'false', newArrival: p.newArrival ? 'true' : 'false',
    limited: p.limited ? 'true' : 'false', images: images.join('|'), image: images[0] || '',
    seoTitle: p.seoTitle || '', seoDescription: p.seoDescription || '',
    tags: (p.tags || []).join('|'), soldQty: p.soldQty ?? 0,
    updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : '',
  };
}

export function toCSV(rows, columns = CSV_COLUMNS) {
  const esc = (v) => {
    let s = String(v ?? '');
    // Neutralise spreadsheet formula injection from catalogue text.
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return `\ufeff${[columns.map(esc).join(','), ...rows.map((r) => columns.map((c) => esc(r[c])).join(','))].join('\r\n')}\r\n`;
}

/** RFC-4180-ish parser: quotes, escaped quotes, CRLF, embedded newlines. */
export function parseCSV(text) {
  const src = String(text || '').replace(/^\ufeff/, '');
  const rows = []; let row = []; let cur = ''; let inQ = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQ) {
      if (c === '"' && src[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQ = false;
      else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim())) rows.push(row);
  if (!rows.length) return { headers: [], records: [] };
  const headers = rows[0].map((h) => h.trim());
  const records = rows.slice(1).map((r, i) => ({
    line: i + 2,
    data: Object.fromEntries(headers.map((h, j) => [h, (r[j] ?? '').trim()])),
  }));
  return { headers, records };
}
