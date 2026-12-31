import '@/styles/luxury-admin-bi.css';
import { adminPage } from './_guard';
import { DeniedPanel } from '@/components/admin/ui';
import DashboardClient from './_dashboard';

export const dynamic = 'force-dynamic';

export default async function AdminDashboard() {
  const { user, denied } = await adminPage('dashboard');
  if (denied) return <DeniedPanel perm="dashboard" role={user.role} />;
  return <DashboardClient userName={user.name} role={user.role} />;
}
