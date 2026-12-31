import '@/styles/luxury-admin-bi.css';
import { notFound } from 'next/navigation';
import { adminPage, ser } from '../../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import ProductEditor from '../_editor';
import { connectDB } from '@/lib/db';
import { Category, Collection, Product } from '@/lib/models';
import { soldQtyBySlug } from '@/app/api/admin/_bi';

export const dynamic = 'force-dynamic';

export default async function Page({ params }) {
  const { user, denied } = await adminPage('products');
  if (denied) return <DeniedPanel perm="products" role={user.role} />;
  const { id } = await params;
  await connectDB();
  const [product, categories, collections] = await Promise.all([
    Product.findById(id).lean().catch(() => null),
    Category.find().sort({ sortOrder: 1, name: 1 }).lean(),
    Collection.find().sort({ sortOrder: 1, name: 1 }).lean(),
  ]);
  if (!product) notFound();
  const sold = await soldQtyBySlug([product.slug]);
  const cloudinaryConfigured = !!(process.env.CLOUDINARY_CLOUD_NAME
    && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
  return (
    <ProductEditor
      product={{ ...ser(product), soldQty: sold[product.slug]?.soldQty || 0 }}
      categories={ser(categories)}
      collections={ser(collections)}
      cloudinaryConfigured={cloudinaryConfigured}
    />
  );
}
