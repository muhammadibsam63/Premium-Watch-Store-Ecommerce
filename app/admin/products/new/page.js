'use client';
import '@/styles/luxury-admin-bi.css';
import { useAdminPage, useAdminData, adminApi, fetchAllRows, AdminLoading, AdminError } from '../../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import ProductEditor from '../_editor';

async function loadTaxonomy() {
  const [categories, collections, media] = await Promise.all([
    fetchAllRows('/api/admin/categories'),
    fetchAllRows('/api/admin/collections'),
    // Cloudinary flag lives on the media list; roles without the media
    // permission simply get the URL-upload UI (flag false).
    adminApi('/api/admin/media?limit=1').catch(() => null),
  ]);
  return { categories, collections, cloudinaryConfigured: !!media?.cloudinaryConfigured };
}

export default function Page() {
  const { user, denied, loading } = useAdminPage('products');
  const { data, loading: dataLoading, error } = useAdminData(loadTaxonomy, [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="products" role={user.role} />;
  if (error) return <AdminError error={error} />;
  return (
    <ProductEditor
      categories={data.categories}
      collections={data.collections}
      cloudinaryConfigured={data.cloudinaryConfigured}
    />
  );
}
