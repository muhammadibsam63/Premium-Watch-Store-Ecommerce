'use client';
import { useParams } from 'next/navigation';
import { useAdminPage, AdminLoading } from '../../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import UserDetailClient from '@/components/admin/UserDetailClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('users');
  const { id } = useParams();
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="users" role={user.role} />;
  return <UserDetailClient userId={id} />;
}
