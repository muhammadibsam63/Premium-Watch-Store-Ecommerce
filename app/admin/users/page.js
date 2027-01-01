'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import UsersClient from '@/components/admin/UsersClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('users');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="users" role={user.role} />;
  return <UsersClient />;
}
