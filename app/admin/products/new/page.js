import '@/styles/luxury-admin-bi.css';
import { adminPage, ser } from '../../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import ProductEditor from '../_editor';
import { connectDB } from '@/lib/db';
import { Category, Collection } from '@/lib/models';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('products');
  if (denied) return <DeniedPanel perm="products" role={user.role} />;
  await connectDB();
  const [categories, collections] = await Promise.all([
    Category.find().sort({ sortOrder: 1, name: 1 }).lean(),
    Collection.find().sort({ sortOrder: 1, name: 1 }).lean(),
  ]);
  const cloudinaryConfigured = !!(process.env.CLOUDINARY_CLOUD_NAME
    && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
  return (
    <ProductEditor
      categories={ser(categories)}
      collections={ser(collections)}
      cloudinaryConfigured={cloudinaryConfigured}
    />
  );
}
