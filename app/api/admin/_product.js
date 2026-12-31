import { Product } from '@/lib/models';
import { slugify } from '@/lib/utils';
import { bad, str, num, bool, dateOrUndef, strArr, compact } from './_helpers';

export function cleanProduct(b) {
  return compact({
    name: str(b.name), slug: b.slug || b.name ? slugify(b.slug || b.name) : undefined,
    sku: b.sku ? String(b.sku).trim().toUpperCase() : undefined,
    description: str(b.description, 20000), story: str(b.story, 20000),
    price: num(b.price), salePrice: b.salePrice === '' || b.salePrice === null ? null : num(b.salePrice),
    images: Array.isArray(b.images) ? b.images.filter((i) => i?.url).map((i) => ({ url: String(i.url).trim(), alt: str(i.alt) || '' })) : undefined,
    categorySlugs: strArr(b.categorySlugs), collectionSlug: str(b.collectionSlug),
    gender: str(b.gender), movement: str(b.movement), caseMaterial: str(b.caseMaterial), caseSize: str(b.caseSize),
    dialColor: str(b.dialColor), strapMaterial: str(b.strapMaterial), strapColor: str(b.strapColor),
    waterResistance: str(b.waterResistance), glass: str(b.glass), warranty: str(b.warranty),
    caseFinish: str(b.caseFinish), tags: strArr(b.tags), badges: strArr(b.badges),
    stock: num(b.stock), lowStockThreshold: num(b.lowStockThreshold),
    variants: Array.isArray(b.variants) ? b.variants.filter((v) => v?.sku).map((v) => ({
      sku: String(v.sku).trim().toUpperCase(), label: str(v.label) || '', caseSize: str(v.caseSize) || '',
      caseMaterial: str(v.caseMaterial) || '', caseFinish: str(v.caseFinish) || '', dialColor: str(v.dialColor) || '',
      strapMaterial: str(v.strapMaterial) || '', strapColor: str(v.strapColor) || '',
      priceDelta: Number(v.priceDelta) || 0, stock: Math.max(0, Math.trunc(Number(v.stock) || 0)),
    })) : undefined,
    featured: bool(b.featured), bestseller: bool(b.bestseller), newArrival: bool(b.newArrival), limited: bool(b.limited),
    status: str(b.status), publishAt: b.publishAt === null || b.publishAt === '' ? null : dateOrUndef(b.publishAt),
    seoTitle: str(b.seoTitle), seoDescription: str(b.seoDescription),
  });
}

const isImageUrl = (u) => /^https?:\/\/\S+$/i.test(u) || /^\/\S*$/.test(u);

export function validateProduct(d) {
  if (!d.name) throw bad('Product name is required');
  if (!d.sku) throw bad('SKU is required');
  if (!/^[A-Z0-9][A-Z0-9\-_]*$/i.test(d.sku)) throw bad('SKU may only contain letters, numbers, hyphens and underscores');
  if (!d.slug) throw bad('Slug is required');
  if (d.price == null || !Number.isFinite(d.price) || d.price < 0) throw bad('Price must be a number, 0 or more');
  if (d.salePrice != null && (!Number.isFinite(d.salePrice) || d.salePrice < 0)) throw bad('Sale price cannot be negative');
  if (d.salePrice != null && d.salePrice >= d.price) throw bad('Sale price must be lower than the regular price');
  if (d.stock != null && (!Number.isFinite(d.stock) || d.stock < 0 || !Number.isInteger(d.stock))) throw bad('Stock must be a whole number, 0 or more');
  if (d.lowStockThreshold != null && (!Number.isFinite(d.lowStockThreshold) || d.lowStockThreshold < 0 || !Number.isInteger(d.lowStockThreshold))) {
    throw bad('Low-stock threshold must be a whole number, 0 or more');
  }
  if (d.status && !['published', 'draft', 'archived'].includes(d.status)) throw bad('Invalid status');
  if (d.gender && !['men', 'women', 'unisex'].includes(d.gender)) throw bad('Invalid gender');
  if (Array.isArray(d.images)) {
    for (const img of d.images) {
      if (!isImageUrl(img.url)) throw bad(`Image URL is not valid: “${String(img.url).slice(0, 80)}”. Use a full https:// URL or a site path starting with /.`);
    }
    if (d.images.length > 24) throw bad('A product can have at most 24 images');
  }
  if (d.publishAt && Number.isNaN(new Date(d.publishAt).getTime())) throw bad('Publish date is not valid');
  const skus = (d.variants || []).map((v) => v.sku);
  if (new Set(skus).size !== skus.length) throw bad('Variant SKUs must be unique within the product');
}

/** Clear duplicate SKU/slug errors before hitting the unique index. */
export async function assertUniqueProduct(d, excludeId) {
  const clash = await Product.findOne({
    $or: [{ sku: d.sku }, { slug: d.slug }],
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  }).select('name sku slug').lean();
  if (clash) {
    if (clash.sku === d.sku) throw bad(`SKU “${d.sku}” is already used by “${clash.name}”. Choose a different SKU.`, 409);
    throw bad(`Slug “${d.slug}” is already used by “${clash.name}”. Choose a different slug.`, 409);
  }
}
