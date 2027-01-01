'use client';
import { useAdminPage, useAdminData, fetchAllRows, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import NotificationsClient from '@/components/admin/NotificationsClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('notifications');
  const { data: customers, loading: dataLoading, error } = useAdminData(async () => {
    const rows = await fetchAllRows('/api/admin/users?status=active');
    return rows
      .map((c) => ({ _id: c._id, name: c.name, email: c.email }))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      .slice(0, 500);
  }, [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="notifications" role={user.role} />;
  if (error) return <AdminError error={error} />;
  return <NotificationsClient customers={customers || []} />;
}
