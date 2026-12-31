import { getSessionUser } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import { Notification, ContactMessage } from '@/lib/models';
import { isStaff, ROLE_PERMISSIONS } from '@/lib/utils';
import AdminShell from '@/components/admin/AdminShell';
import { Toasts } from '@/components/admin/ui';
import '@/styles/luxury-users.css';
import '@/styles/luxury-command.css';
import '@/styles/flagship-admin.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'House Console — AUREVÉ', robots: { index: false, follow: false } };

export default async function AdminLayout({ children }) {
  const user = await getSessionUser();
  // Non-staff (e.g. /admin/login): render bare; each protected page redirects.
  if (!user || !isStaff(user.role)) return (<><Toasts />{children}</>);
  let bellCount = 0;
  try {
    await connectDB();
    const [unread, fresh] = await Promise.all([
      Notification.countDocuments({ userId: user._id, read: false }),
      ContactMessage.countDocuments({ status: 'new' }),
    ]);
    bellCount = unread + fresh;
  } catch { /* bell is non-critical */ }
  return (
    <AdminShell
      user={{ name: user.name, email: user.email, role: user.role }}
      perms={ROLE_PERMISSIONS[user.role] || []}
      bellCount={bellCount}
    >
      {children}
    </AdminShell>
  );
}
