import { adminPage, ser } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import DiscountsClient from '@/components/admin/DiscountsClient';
import { getCollections } from '@/lib/data';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('discounts');
  if (denied) return <DeniedPanel perm="discounts" role={user.role} />;
  const collections = await getCollections().catch(() => []);
  return <DiscountsClient collections={ser(collections)} />;
}
