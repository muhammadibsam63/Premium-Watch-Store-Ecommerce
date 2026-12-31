import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import TestimonialsClient from '@/components/admin/TestimonialsClient';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('reviews');
  if (denied) return <DeniedPanel perm="reviews" role={user.role} />;
  return <TestimonialsClient />;
}
