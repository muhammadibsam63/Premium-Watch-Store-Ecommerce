import { notFound } from 'next/navigation';
import { adminPage, ser } from '../../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import ProductForm from '@/components/admin/ProductForm';
import { connectDB } from '@/lib/db';
import { Category, Collection, Product } from '@/lib/models';
export const dynamic = 'force-dynamic';

export default async function Page({ params }) {
  const { user, denied } = await adminPage('products');
  if (denied) return <DeniedPanel perm="products" role={user.role} />;
  const { id } = await params;
  await connectDB();
  const [product, categories, collections] = await Promise.all([
    Product.findById(id).lean().catch(() => null),
    Category.find().sort({ sortOrder: 1 }).lean(),
    Collection.find().sort({ sortOrder: 1 }).lean(),
  ]);
  if (!product) notFound();
  return <ProductForm product={ser(product)} categories={ser(categories)} collections={ser(collections)} />;
}
