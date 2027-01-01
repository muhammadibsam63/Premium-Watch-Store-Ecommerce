import mongoose from 'mongoose';
import { connectDB, dbMode } from '../config/db.js';
import { Product, Category, Collection } from '../models/index.js';
import { asyncHandler, httpError } from '../middleware/error.js';

export const health = asyncHandler(async (_req, res) => {
  await connectDB();
  const products = await Product.countDocuments({ status: 'published' });
  res.json({
    ok: true, brand: 'AUREVÉ', service: 'aureve-express-api',
    db: mongoose.connection.name, dbMode: dbMode(), products,
    time: new Date().toISOString(),
  });
});

const SORTS = {
  featured: { featured: -1, createdAt: -1 },
  newest: { createdAt: -1 },
  'price-asc': { price: 1 },
  'price-desc': { price: -1 },
  bestselling: { soldCount: -1, featured: -1 },
};

// GET /api/products?category=&collection=&gender=&movement=&material=&strap=
//   &dial=&minPrice=&maxPrice=&availability=in|out&featured=1&bestseller=1
//   &newArrival=1&limited=1&search=&sort=&page=&limit=
export const listProducts = asyncHandler(async (req, res) => {
  await connectDB();
  const q = req.query;
  const filter = { status: 'published' };
  if (q.category) filter.categorySlugs = q.category;
  if (q.collection) filter.collectionSlug = q.collection;
  if (q.gender) filter.gender = q.gender;
  if (q.movement) filter.movement = new RegExp(escapeRx(q.movement), 'i');
  if (q.material) filter.caseMaterial = new RegExp(escapeRx(q.material), 'i');
  if (q.strap) filter.strapMaterial = new RegExp(escapeRx(q.strap), 'i');
  if (q.dial) filter.dialColor = new RegExp(escapeRx(q.dial), 'i');
  if (q.featured) filter.featured = true;
  if (q.bestseller) filter.bestseller = true;
  if (q.newArrival) filter.newArrival = true;
  if (q.limited) filter.limited = true;
  if (q.availability === 'in') filter.stock = { $gt: 0 };
  if (q.availability === 'out') filter.stock = { $lte: 0 };
  const min = Number(q.minPrice); const max = Number(q.maxPrice);
  if (Number.isFinite(min) && q.minPrice !== undefined) filter.price = { ...filter.price, $gte: min };
  if (Number.isFinite(max) && q.maxPrice !== undefined) filter.price = { ...filter.price, $lte: max };
  if (q.search && String(q.search).trim().length >= 2) {
    const rx = new RegExp(escapeRx(String(q.search).trim()), 'i');
    filter.$or = [{ name: rx }, { description: rx }, { sku: rx }, { movement: rx }, { dialColor: rx }];
  }
  const limit = Math.min(500, Math.max(1, parseInt(q.limit || '60', 10) || 60));
  const page = Math.max(1, parseInt(q.page || '1', 10) || 1);
  const [products, total] = await Promise.all([
    Product.find(filter).sort(SORTS[q.sort] || SORTS.featured)
      .skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);
  res.json({ products, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
});

export const getProduct = asyncHandler(async (req, res) => {
  await connectDB();
  const product = await Product.findOne({ slug: req.params.slug, status: 'published' }).lean();
  if (!product) throw httpError('Product not found.', 404);
  const related = await Product.find({
    status: 'published', slug: { $ne: product.slug },
    $or: [{ collectionSlug: product.collectionSlug }, { categorySlugs: { $in: product.categorySlugs || [] } }],
  }).sort({ featured: -1, soldCount: -1 }).limit(4).lean();
  res.json({ product, related });
});

export const searchProducts = asyncHandler(async (req, res) => {
  await connectDB();
  const q = String(req.query.q || '');
  if (q.trim().length < 2) return res.json({ products: [] });
  const limit = Math.min(24, Math.max(1, parseInt(req.query.limit || '8', 10) || 8));
  const rx = new RegExp(escapeRx(q.trim()), 'i');
  const products = await Product.find({
    status: 'published',
    $or: [
      { name: rx }, { description: rx }, { sku: rx }, { movement: rx },
      { collectionSlug: rx }, { categorySlugs: rx }, { caseMaterial: rx },
      { dialColor: rx }, { strapMaterial: rx }, { strapColor: rx }, { caseSize: rx },
    ],
  }).select('name slug sku price salePrice images collectionSlug categorySlugs movement caseMaterial caseSize dialColor strapMaterial strapColor stock featured bestseller newArrival limited')
    .sort({ featured: -1, soldCount: -1 }).limit(limit).lean();
  return res.json({ products });
});

export const listCategories = asyncHandler(async (_req, res) => {
  await connectDB();
  const categories = await Category.find({ active: { $ne: false } }).sort({ sortOrder: 1 }).lean();
  res.json({ categories });
});

export const listCollections = asyncHandler(async (_req, res) => {
  await connectDB();
  const collections = await Collection.find({ active: { $ne: false } }).sort({ sortOrder: 1 }).lean();
  res.json({ collections });
});

export const getCollection = asyncHandler(async (req, res) => {
  await connectDB();
  const collection = await Collection.findOne({ slug: req.params.slug }).lean();
  if (!collection) throw httpError('Collection not found.', 404);
  const products = await Product.find({ status: 'published', collectionSlug: collection.slug })
    .sort({ featured: -1, createdAt: -1 }).lean();
  res.json({ collection, products });
});

function escapeRx(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
