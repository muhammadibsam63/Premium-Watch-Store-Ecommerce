import { adminPage, ser } from '../../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import ProductForm from '@/components/admin/ProductForm';
import { connectDB } from '@/lib/db';
import { Category, Collection } from '@/lib/models';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('products');
  if (denied) return <DeniedPanel perm="products" role={user.role} />;
  await connectDB();
  const [categories, collections] = await Promise.all([
    Category.find().sort({ sortOrder: 1 }).lean(),
    Collection.find().sort({ sortOrder: 1 }).lean(),
  ]);
  return <ProductForm categories={ser(categories)} collections={ser(collections)} />;
}
