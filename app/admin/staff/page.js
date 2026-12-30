import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import StaffClient from '@/components/admin/StaffClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('staff');
  if (denied) return <DeniedPanel perm="staff" role={user.role} />;
  return <StaffClient currentUserId={String(user._id)} />;
}
