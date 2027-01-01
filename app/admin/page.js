'use client';
import '@/styles/luxury-admin-bi.css';
import { useAdminPage, AdminLoading } from './_guard';
import { DeniedPanel } from '@/components/admin/ui';
import DashboardClient from './_dashboard';


export default function AdminDashboard() {
  const { user, denied, loading } = useAdminPage('dashboard');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="dashboard" role={user.role} />;
  return <DashboardClient userName={user.name} role={user.role} />;
}
