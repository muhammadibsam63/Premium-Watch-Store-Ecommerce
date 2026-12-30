import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import SettingsClient from '@/components/admin/SettingsClient';
import { getSettings } from '@/lib/data';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('settings');
  if (denied) return <DeniedPanel perm="settings" role={user.role} />;
  const settings = await getSettings().catch(() => ({}));
  return <SettingsClient settings={settings} />;
}
