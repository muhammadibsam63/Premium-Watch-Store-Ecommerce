'use client';
import { useAdminPage, useAdminData, adminApi, fetchAllRows, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import HomepageStudioClient from '@/components/admin/HomepageStudioClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('content');
  const { data, loading: dataLoading, error } = useAdminData(async () => {
    const [homepage, announcement, products, collections, heroSlides] = await Promise.all([
      adminApi('/api/admin/settings?key=homepage').then((d) => d?.value || {}).catch(() => ({})),
      adminApi('/api/admin/settings?key=announcement').then((d) => d?.value || {}).catch(() => ({})),
      fetchAllRows('/api/admin/products?status=published'),
      fetchAllRows('/api/admin/collections'),
      fetchAllRows('/api/admin/banners?placement=hero'),
    ]);
    return {
      homepage, announcement,
      products: [...products].sort((a, b) => String(a.name).localeCompare(String(b.name))),
      collections: collections.filter((c) => c.active),
      heroSlides: [...heroSlides].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
    };
  }, [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="content" role={user.role} />;
  if (error) return <AdminError error={error} />;
  return (
    <HomepageStudioClient
      homepage={data.homepage}
      announcement={data.announcement}
      products={data.products}
      collections={data.collections}
      heroSlides={data.heroSlides}
    />
  );
}
