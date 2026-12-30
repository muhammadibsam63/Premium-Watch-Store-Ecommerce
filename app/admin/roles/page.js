import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import RolesClient from '@/components/admin/RolesClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('staff');
  if (denied) return <DeniedPanel perm="staff" role={user.role} />;
  return <RolesClient currentUserId={String(user._id)} currentRole={user.role} />;
}
