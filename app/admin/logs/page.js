'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import LogsClient from '@/components/admin/LogsClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('logs');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="logs" role={user.role} />;
  return <LogsClient  />;
}
