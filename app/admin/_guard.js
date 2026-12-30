import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { hasPermission, isStaff } from '@/lib/utils';

/** Server guard for admin pages. Redirects non-staff to login.
 *  Returns { user, denied } — if denied, render <DeniedPanel perm role/>. */
export async function adminPage(perm) {
  const user = await getSessionUser();
  if (!user || !isStaff(user.role)) redirect('/admin/login');
  return { user, denied: perm ? !hasPermission(user.role, perm) : false };
}
export const ser = (d) => JSON.parse(JSON.stringify(d));
