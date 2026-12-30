import { getSessionUser } from '@/lib/auth.js';
import { connectDB } from '@/lib/db.js';
import { Notification } from '@/lib/models.js';
import { serialize } from '@/lib/data.js';
import NotificationsList from '@/components/account/NotificationsList.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Notifications — AUREVÉ' };
export default async function NotificationsPage() {
  const user = await getSessionUser();
  if (!user) return null;
  await connectDB();
  const notifications = serialize(await Notification.find({ userId: user._id }).sort({ createdAt: -1 }).limit(100).lean());
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1><em>Notifications</em></h1>
        <p>Order updates and atelier news, newest first.</p>
      </div>
      <NotificationsList initial={notifications} />
    </div>
  );
}
