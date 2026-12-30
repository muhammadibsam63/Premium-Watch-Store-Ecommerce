import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import InventoryClient from '@/components/admin/InventoryClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('inventory');
  if (denied) return <DeniedPanel perm="inventory" role={user.role} />;
  return <InventoryClient  />;
}
