import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import NewsletterClient from '@/components/admin/NewsletterClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('newsletter');
  if (denied) return <DeniedPanel perm="newsletter" role={user.role} />;
  return <NewsletterClient  />;
}
