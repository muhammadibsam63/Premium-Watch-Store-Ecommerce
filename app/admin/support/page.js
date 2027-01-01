'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import SupportClient from '@/components/admin/SupportClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('support');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="support" role={user.role} />;
  return <SupportClient  />;
}
