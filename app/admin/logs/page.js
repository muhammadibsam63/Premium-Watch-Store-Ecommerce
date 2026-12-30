import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import LogsClient from '@/components/admin/LogsClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('logs');
  if (denied) return <DeniedPanel perm="logs" role={user.role} />;
  return <LogsClient  />;
}
