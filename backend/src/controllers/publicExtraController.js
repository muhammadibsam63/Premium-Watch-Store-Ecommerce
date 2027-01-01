// Public extras — Express parity port of app/api/{analytics,customizer,
// questions,payments/webhook}/route.js, plus public SSR read endpoints
// mirroring lib/data.js semantics for the frontend data layer.
// Mount: app.use('/api', publicExtraRoutes)  →  /api/analytics,
// /api/customizer, /api/questions, /api/payments/webhook, /api/public/*.
//
// Public SSR response wrappers (frontend lib/data unwraps these):
//   GET /public/settings              → { settings: {key: value, …} }
//   GET /public/products              → { products: […] }
//   GET /public/products/:slug        → { product } | 404 {error}
//   GET /public/categories            → { categories: […] }
//   GET /public/collections           → { collections: […] }
//   GET /public/hero-slides           → { heroSlides: […] }   (max 3)
//   GET /public/journal?limit=        → { posts: […] }        (default 12)
//   GET /public/reviews/approved?limit=      → { reviews: […] }      (default 6)
//   GET /public/testimonials/featured?limit= → { testimonials: […] } (default 6)
//   GET /public/customizer-options    → { options: […] }
//   GET /public/ratings?slugs=a,b,c   → { ratings: {slug:{avg,count}} }
//
// /public/products query (mirrors getProducts(filter, sort, limit=120)):
//   limit            default 120, clamped 1..500
//   sort             absent → {featured:-1,createdAt:-1} (lib/data default)
//                    'none' → {} (natural order, as getProducts(f, {}, n))
//                    named: featured|newest|price-asc|price-desc|bestselling
//                    explicit: field:dir[,field:dir] with dir 1|-1|asc|desc,
//                    fields whitelisted (featured, createdAt, updatedAt,
//                    price, salePrice, soldCount, views, name, stock,
//                    bestseller, newArrival, limited)
//   categorySlugs= / category=     collectionSlug= / collection=
//   slug=            single slug    slugs=a,b,c   slug $in
//   excludeSlug=     slug $ne (combines with collectionSlug/slugs)
//   featured|bestseller|newArrival|limited = true|1|false|0
//   gender, movement, caseMaterial, dialColor, strapMaterial,
//   strapColor, caseSize, tags     exact-match string filters
//   minPrice, maxPrice             price range   inStock=1 → stock > 0
// Only status:'published' products are ever returned (lib/data rule).
//
// Deliberate deviations: settings keys that look like secrets
// (secret|token|password|credential|api-key) are withheld from the
// public settings payload; public reviews strip moderatedBy + userId.
import crypto from 'crypto';
import { connectDB } from '../config/db.js';
import {
  Product, Category, Collection, BlogPost, StoreSettings, Banner, Review,
  CustomizerOption, WatchConfig, Question, Order, PaymentTx, Page,
} from '../models/index.js';
import { asyncHandler } from '../middleware/error.js';
import { trackEvent, customPrice } from '../services/commerce.js';

const serialize = (d) => JSON.parse(JSON.stringify(d));
const bodyOf = (req) => (req.body && typeof req.body === 'object' ? req.body : {});

function parseLimit(raw, def, max = 500) {
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) return def;
  return Math.min(max, n);
}

/* ── POST /analytics (app/api/analytics/route.js) ────────────────────── */
export const postAnalytics = async (req, res) => {
  try {
    const { type, productSlug, value } = bodyOf(req);
    if (!['product_view', 'add_to_cart', 'checkout_start', 'search', 'wishlist_add'].includes(type)) {
      return res.status(400).json({ ok: false });
    }
    await trackEvent(type, {
      productSlug,
      userId: req.user?._id,
      guestId: req.headers['x-guest-id'],
      value,
    });
    return res.json({ ok: true });
  } catch { return res.json({ ok: false }); }
};

/* ── /customizer (app/api/customizer/route.js) ───────────────────────── */
export const getCustomizer = asyncHandler(async (_req, res) => {
  await connectDB();
  const options = await CustomizerOption.find({ active: true }).sort({ sortOrder: 1 }).lean();
  const s = await StoreSettings.findOne({ key: 'customizer' }).lean();
  res.json({ options: serialize(options), basePrice: s?.value?.basePrice || 240000 });
});

export const postCustomizer = asyncHandler(async (req, res) => {
  const { selections, name } = bodyOf(req);
  if (!selections || typeof selections !== 'object' || Array.isArray(selections)) {
    return res.status(400).json({ error: 'Selections are required.' });
  }
  await connectDB();
  const totalPrice = await customPrice(selections);
  const config = await WatchConfig.create({
    userId: req.user?._id,
    guestId: req.headers['x-guest-id'],
    selections, totalPrice, name,
  });
  return res.json({ config: serialize(config), totalPrice });
});

/* ── POST /questions (app/api/questions/route.js, auth required) ─────── */
export const postQuestion = asyncHandler(async (req, res) => {
  const user = req.user;
  const { slug, question } = bodyOf(req);
  if (!slug || typeof question !== 'string' || !question.trim()) {
    return res.status(400).json({ error: 'Please write your question.' });
  }
  await connectDB();
  const p = await Product.findOne({ slug }).select('_id');
  if (!p) return res.status(404).json({ error: 'Product not found.' });
  await Question.create({
    productId: p._id, productSlug: slug, userId: user._id,
    authorName: user.name, question: question.trim(), status: 'pending',
  });
  return res.json({ ok: true, message: 'Question received — the atelier will answer shortly.' });
});

/* ── POST /payments/webhook (app/api/payments/webhook/route.js) ──────── */
// Honest signature handling: refuses (501) unless BOTH
// PAYMENT_WEBHOOK_SECRET and PAYMENT_PROVIDER_KEY are configured; an
// order is marked paid only on a valid HMAC-SHA256 signature over the
// raw body AND amount === order.total. Never trusts a frontend message.
//
// Raw-body note: exact HMAC needs the unparsed bytes. The route applies
// express.raw() so req.body is a Buffer when this router runs before a
// JSON parser; if the app-level express.json() already parsed the body
// (current backend/src/app.js), req.rawBody is used when present and
// otherwise the parsed body is re-serialized — which only verifies if
// the provider signed that exact serialization. For byte-exact
// verification in the current app, app.js should capture the raw body:
//   express.json({ limit: '1mb',
//     verify: (req, _res, buf) => { req.rawBody = buf; } })
export const paymentWebhook = asyncHandler(async (req, res) => {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret || !process.env.PAYMENT_PROVIDER_KEY) {
    return res.status(501).json({ error: 'Online payment provider is not configured.' });
  }
  const raw = Buffer.isBuffer(req.body)
    ? req.body.toString('utf8')
    : Buffer.isBuffer(req.rawBody)
      ? req.rawBody.toString('utf8')
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body ?? {});
  const signature = req.headers['x-payment-signature'] || '';
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  const ok = signature.length === expected.length
    && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  if (!ok) return res.status(401).json({ error: 'Invalid signature.' });
  let event;
  try { event = JSON.parse(raw); } catch { return res.status(400).json({ error: 'Invalid payload.' }); }
  await connectDB();
  const { orderNumber, status, providerRef, amount } = event || {};
  const order = await Order.findOne({ orderNumber });
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.paymentStatus === 'paid') return res.json({ ok: true, duplicate: true });
  await PaymentTx.create({
    orderId: order._id, orderNumber,
    provider: process.env.PAYMENT_PROVIDER || 'configured-provider',
    providerRef, amount: amount || order.total,
    status: status === 'paid' ? 'paid' : 'failed', raw: event,
  });
  if (status === 'paid' && Number(amount) === order.total) {
    order.paymentStatus = 'paid';
    order.statusHistory.push({ status: order.status, note: 'Online payment verified via webhook', by: 'payment-webhook' });
    await order.save();
  }
  return res.json({ ok: true });
});

/* ── Public SSR reads (lib/data.js semantics) ────────────────────────── */
const SECRET_KEY_RX = /(secret|token|password|credential|api[-_]?key)/i;

export const publicSettings = asyncHandler(async (_req, res) => {
  await connectDB();
  const rows = await StoreSettings.find().lean();
  const settings = {};
  for (const r of rows) {
    if (SECRET_KEY_RX.test(r.key)) continue;
    settings[r.key] = r.value;
  }
  res.json({ settings: serialize(settings) });
});

const SORT_FIELDS = new Set([
  'featured', 'createdAt', 'updatedAt', 'price', 'salePrice', 'soldCount',
  'views', 'name', 'stock', 'bestseller', 'newArrival', 'limited',
]);
const NAMED_SORTS = {
  featured: { featured: -1, createdAt: -1 },
  newest: { createdAt: -1 },
  'price-asc': { price: 1 },
  'price-desc': { price: -1 },
  bestselling: { soldCount: -1 },
};
function parseSort(raw) {
  if (raw === undefined) return { featured: -1, createdAt: -1 };
  const s = String(raw).trim();
  if (!s || s === 'none') return {};
  if (NAMED_SORTS[s]) return NAMED_SORTS[s];
  const sort = {};
  for (const part of s.split(',')) {
    const [field, dirRaw] = part.split(':').map((x) => (x || '').trim());
    if (!SORT_FIELDS.has(field)) continue;
    sort[field] = (dirRaw === '1' || dirRaw === 'asc') ? 1 : -1;
  }
  return Object.keys(sort).length ? sort : { featured: -1, createdAt: -1 };
}
const parseBool = (v) => (v === 'true' || v === '1' ? true : v === 'false' || v === '0' ? false : undefined);

export const publicProducts = asyncHandler(async (req, res) => {
  await connectDB();
  const q = req.query;
  const filter = { status: 'published' };
  const category = q.categorySlugs || q.category;
  if (category) filter.categorySlugs = category;
  const collection = q.collectionSlug || q.collection;
  if (collection) filter.collectionSlug = collection;
  const slugs = typeof q.slugs === 'string'
    ? q.slugs.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 500)
    : [];
  if (slugs.length) filter.slug = { $in: slugs };
  else if (q.slug) filter.slug = q.slug;
  if (q.excludeSlug) {
    filter.slug = (filter.slug && typeof filter.slug === 'object')
      ? { ...filter.slug, $ne: q.excludeSlug }
      : { $ne: q.excludeSlug };
  }
  for (const flag of ['featured', 'bestseller', 'newArrival', 'limited']) {
    const v = parseBool(q[flag]);
    if (v !== undefined) filter[flag] = v;
  }
  for (const field of ['gender', 'movement', 'caseMaterial', 'dialColor',
    'strapMaterial', 'strapColor', 'caseSize', 'tags']) {
    if (q[field]) filter[field] = q[field];
  }
  const min = Number(q.minPrice); const max = Number(q.maxPrice);
  if (q.minPrice !== undefined && Number.isFinite(min)) filter.price = { ...filter.price, $gte: min };
  if (q.maxPrice !== undefined && Number.isFinite(max)) filter.price = { ...filter.price, $lte: max };
  if (parseBool(q.inStock) === true) filter.stock = { $gt: 0 };
  const products = await Product.find(filter)
    .sort(parseSort(q.sort))
    .limit(parseLimit(q.limit, 120))
    .lean();
  res.json({ products: serialize(products) });
});

export const publicProductBySlug = asyncHandler(async (req, res) => {
  await connectDB();
  const product = await Product.findOne({ slug: req.params.slug, status: 'published' }).lean();
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  return res.json({ product: serialize(product) });
});

export const publicCategories = asyncHandler(async (_req, res) => {
  await connectDB();
  const categories = await Category.find({ active: true }).sort({ sortOrder: 1 }).lean();
  res.json({ categories: serialize(categories) });
});

export const publicCollections = asyncHandler(async (_req, res) => {
  await connectDB();
  const collections = await Collection.find({ active: true }).sort({ sortOrder: 1 }).lean();
  res.json({ collections: serialize(collections) });
});

export const publicHeroSlides = asyncHandler(async (_req, res) => {
  await connectDB();
  const heroSlides = await Banner.find({ placement: 'hero', active: true })
    .sort({ sortOrder: 1, createdAt: 1 }).limit(3).lean();
  res.json({ heroSlides: serialize(heroSlides) });
});

export const publicJournal = asyncHandler(async (req, res) => {
  await connectDB();
  const posts = await BlogPost.find({ status: 'published' })
    .sort({ publishedAt: -1 }).limit(parseLimit(req.query.limit, 12)).lean();
  res.json({ posts: serialize(posts) });
});

const publicReview = ({ moderatedBy, userId, ...r }) => r;

export const publicApprovedReviews = asyncHandler(async (req, res) => {
  await connectDB();
  const reviews = await Review.find({ status: 'approved' })
    .sort({ createdAt: -1 }).limit(parseLimit(req.query.limit, 6)).lean();
  res.json({ reviews: serialize(reviews).map(publicReview) });
});

export const publicFeaturedTestimonials = asyncHandler(async (req, res) => {
  await connectDB();
  const testimonials = await Review.find({ status: 'approved', featured: true })
    .sort({ featuredAt: -1, createdAt: -1 }).limit(parseLimit(req.query.limit, 6)).lean();
  res.json({ testimonials: serialize(testimonials).map(publicReview) });
});

export const publicCustomizerOptions = asyncHandler(async (_req, res) => {
  await connectDB();
  const options = await CustomizerOption.find({ active: true }).sort({ sortOrder: 1 }).lean();
  res.json({ options: serialize(options) });
});

export const publicRatings = asyncHandler(async (req, res) => {
  const raw = req.query.slugs;
  const slugs = [...new Set(
    (Array.isArray(raw) ? raw.join(',') : String(raw || ''))
      .split(',').map((s) => s.trim()).filter(Boolean),
  )].slice(0, 500);
  if (!slugs.length) return res.json({ ratings: {} });
  await connectDB();
  const rows = await Review.aggregate([
    { $match: { status: 'approved', productSlug: { $in: slugs } } },
    { $group: { _id: '$productSlug', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  const ratings = {};
  for (const r of rows) ratings[r._id] = { avg: Math.round(r.avg * 10) / 10, count: r.count };
  return res.json({ ratings });
});

// Gap endpoints for frontend SSR (stream E)
export const publicBanners = asyncHandler(async (req,res)=>{ await connectDB(); const q={active:true}; if(req.query.placement) q.placement=req.query.placement; const banners=await Banner.find(q).sort({sortOrder:1,createdAt:1}).lean(); res.json({banners:serialize(banners)}); });
export const publicPage = asyncHandler(async (req,res)=>{ await connectDB(); const page=await Page.findOne({slug:req.params.slug}).lean(); if(!page) return res.status(404).json({error:'Page not found'}); res.json({page:serialize(page)}); });
export const publicQuestions = asyncHandler(async (req,res)=>{ await connectDB(); const q={status:'answered'}; if(req.query.slug) q.productSlug=req.query.slug; const questions=await Question.find(q).sort({createdAt:-1}).limit(50).lean(); res.json({questions:serialize(questions.map(x=>{delete x.userId;delete x.email;return x;}))}); });
export const publicJournalPost = asyncHandler(async (req,res)=>{ await connectDB(); const post=await BlogPost.findOne({slug:req.params.slug,status:'published'}).lean(); if(!post) return res.status(404).json({error:'Post not found'}); res.json({post:serialize(post)}); });
export const publicFrequentlyBought = asyncHandler(async (req,res)=>{ await connectDB(); const orders=await Order.find({'items.slug':req.params.slug}).select('items').limit(200).lean(); const counts={}; for(const o of orders) for(const i of o.items||[]) if(i.slug&&i.slug!==req.params.slug) counts[i.slug]=(counts[i.slug]||0)+1; const slugs=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,4).map(x=>x[0]); const products=slugs.length?await Product.find({slug:{$in:slugs},published:true}).lean():[]; res.json({products:serialize(products)}); });
