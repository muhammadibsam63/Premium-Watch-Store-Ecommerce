'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import StaffClient from '@/components/admin/StaffClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('staff');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="staff" role={user.role} />;
  return <StaffClient currentUserId={String(user._id)} />;
}
