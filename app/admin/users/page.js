import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import UsersClient from '@/components/admin/UsersClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('users');
  if (denied) return <DeniedPanel perm="users" role={user.role} />;
  return <UsersClient />;
}
