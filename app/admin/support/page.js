import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import SupportClient from '@/components/admin/SupportClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('support');
  if (denied) return <DeniedPanel perm="support" role={user.role} />;
  return <SupportClient  />;
}
