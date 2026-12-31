import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import WishlistsClient from '@/components/admin/WishlistsClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('wishlists');
  if (denied) return <DeniedPanel perm="wishlists" role={user.role} />;
  return <WishlistsClient />;
}
