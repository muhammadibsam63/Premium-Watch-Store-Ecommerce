import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CustomersClient from '@/components/admin/CustomersClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('customers');
  if (denied) return <DeniedPanel perm="customers" role={user.role} />;
  return <CustomersClient  />;
}
