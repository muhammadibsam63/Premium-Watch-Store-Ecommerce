'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CustomerActivityClient from '@/components/admin/CustomerActivityClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('customer_activity');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="customer_activity" role={user.role} />;
  return <CustomerActivityClient />;
}
