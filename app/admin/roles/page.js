'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import RolesClient from '@/components/admin/RolesClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('staff');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="staff" role={user.role} />;
  return <RolesClient currentUserId={String(user._id)} currentRole={user.role} />;
}
