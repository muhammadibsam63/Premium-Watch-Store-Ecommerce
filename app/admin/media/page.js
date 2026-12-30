import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import MediaClient from '@/components/admin/MediaClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('media');
  if (denied) return <DeniedPanel perm="media" role={user.role} />;
  return <MediaClient  />;
}
