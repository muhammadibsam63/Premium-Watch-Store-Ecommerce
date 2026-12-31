import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import RefundsClient from '@/components/admin/RefundsClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('refunds');
  if (denied) return <DeniedPanel perm="refunds" role={user.role} />;
  return <RefundsClient />;
}
