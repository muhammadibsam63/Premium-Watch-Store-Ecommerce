import { connectDB } from './db.js';
import { Product, Category, Collection, BlogPost, StoreSettings, Banner, Review, CustomizerOption } from './models.js';

export const serialize = (d) => JSON.parse(JSON.stringify(d));
export async function getSettings() {
  await connectDB();
  const rows = await StoreSettings.find().lean();
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}
// Default limit covers the full 81-reference catalogue (was 48, which would
// silently truncate the shop grid after the 2026-12-30 expansion).
export async function getProducts(filter = {}, sort = { featured: -1, createdAt: -1 }, limit = 120) {
  await connectDB();
  return serialize(await Product.find({ status: 'published', ...filter }).sort(sort).limit(limit).lean());
}
export async function getProductBySlug(slug) {
  await connectDB();
  const p = await Product.findOne({ slug, status: 'published' }).lean();
  return p ? serialize(p) : null;
}
export async function getCategories() { await connectDB(); return serialize(await Category.find({ active: true }).sort({ sortOrder: 1 }).lean()); }
export async function getCollections() { await connectDB(); return serialize(await Collection.find({ active: true }).sort({ sortOrder: 1 }).lean()); }
export async function getHeroSlides() { await connectDB(); return serialize(await Banner.find({ placement: 'hero', active: true }).sort({ sortOrder: 1 }).lean()); }
export async function getJournal(limit = 12) { await connectDB(); return serialize(await BlogPost.find({ status: 'published' }).sort({ publishedAt: -1 }).limit(limit).lean()); }
export async function getApprovedReviews(limit = 6) { await connectDB(); return serialize(await Review.find({ status: 'approved' }).sort({ createdAt: -1 }).limit(limit).lean()); }
export async function getCustomizerOptions() { await connectDB(); return serialize(await CustomizerOption.find({ active: true }).sort({ sortOrder: 1 }).lean()); }
export async function ratingMap(slugs) {
  await connectDB();
  const rows = await Review.aggregate([
    { $match: { status: 'approved', productSlug: { $in: slugs } } },
    { $group: { _id: '$productSlug', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  const m = {}; for (const r of rows) m[r._id] = { avg: Math.round(r.avg * 10) / 10, count: r.count };
  return m;
}
