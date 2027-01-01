'use client';
import { useAdminPage, useAdminData, adminApi, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import HeroSlidesClient from '@/components/admin/HeroSlidesClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('content');
  const { data, loading: dataLoading, error } = useAdminData(
    () => adminApi('/api/admin/hero-slides'), [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="content" role={user.role} />;
  if (error) return <AdminError error={error} />;
  return <HeroSlidesClient initialSlides={data?.slides || []} />;
}
