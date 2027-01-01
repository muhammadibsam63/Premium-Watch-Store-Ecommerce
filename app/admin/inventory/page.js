'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import InventoryClient from '@/components/admin/InventoryClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('inventory');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="inventory" role={user.role} />;
  return <InventoryClient  />;
}
