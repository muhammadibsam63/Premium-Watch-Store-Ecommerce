'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import MediaClient from '@/components/admin/MediaClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('media');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="media" role={user.role} />;
  return <MediaClient  />;
}
