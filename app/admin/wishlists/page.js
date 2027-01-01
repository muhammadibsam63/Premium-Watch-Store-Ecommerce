'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import WishlistsClient from '@/components/admin/WishlistsClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('wishlists');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="wishlists" role={user.role} />;
  return <WishlistsClient />;
}
