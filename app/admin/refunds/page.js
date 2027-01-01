'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import RefundsClient from '@/components/admin/RefundsClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('refunds');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="refunds" role={user.role} />;
  return <RefundsClient />;
}
