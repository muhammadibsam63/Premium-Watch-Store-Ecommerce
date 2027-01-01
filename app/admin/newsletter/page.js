'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import NewsletterClient from '@/components/admin/NewsletterClient';

export default function Page() {
  const { user, denied, loading } = useAdminPage('newsletter');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="newsletter" role={user.role} />;
  return <NewsletterClient  />;
}
