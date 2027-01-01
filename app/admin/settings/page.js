'use client';
import { useAdminPage, useAdminData, adminApi, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import SettingsClient from '@/components/admin/SettingsClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('settings');
  const { data, loading: dataLoading, error } = useAdminData(
    () => adminApi('/api/admin/settings'), [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="settings" role={user.role} />;
  if (error) return <AdminError error={error} />;
  return <SettingsClient settings={data?.settings || {}} />;
}
