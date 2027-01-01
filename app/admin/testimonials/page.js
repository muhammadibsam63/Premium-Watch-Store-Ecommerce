'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import TestimonialsClient from '@/components/admin/TestimonialsClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('reviews');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="reviews" role={user.role} />;
  return <TestimonialsClient />;
}
