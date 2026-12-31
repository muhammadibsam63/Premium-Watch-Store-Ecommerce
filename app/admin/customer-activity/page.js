import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CustomerActivityClient from '@/components/admin/CustomerActivityClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('customer_activity');
  if (denied) return <DeniedPanel perm="customer_activity" role={user.role} />;
  return <CustomerActivityClient />;
}
