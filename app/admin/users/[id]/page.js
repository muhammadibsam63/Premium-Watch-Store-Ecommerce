import { adminPage } from '../../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import UserDetailClient from '@/components/admin/UserDetailClient';
export const dynamic = 'force-dynamic';

export default async function Page({ params }) {
  const { user, denied } = await adminPage('users');
  if (denied) return <DeniedPanel perm="users" role={user.role} />;
  const { id } = await params;
  return <UserDetailClient userId={id} />;
}
