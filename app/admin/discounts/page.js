'use client';
import { useAdminPage, useAdminData, fetchAllRows, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import DiscountsClient from '@/components/admin/DiscountsClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('discounts');
  const { data: collections, loading: dataLoading, error } = useAdminData(
    () => fetchAllRows('/api/admin/collections'), [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="discounts" role={user.role} />;
  if (error) return <AdminError error={error} />;
  return <DiscountsClient collections={collections || []} />;
}
