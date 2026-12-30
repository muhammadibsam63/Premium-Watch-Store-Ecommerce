import { adminPage, ser } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import NotificationsClient from '@/components/admin/NotificationsClient';
import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('notifications');
  if (denied) return <DeniedPanel perm="notifications" role={user.role} />;
  await connectDB();
  const customers = await User.find({ role: 'customer', status: 'active' }).select('name email').sort({ name: 1 }).limit(500).lean();
  return <NotificationsClient customers={ser(customers)} />;
}
