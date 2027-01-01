'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CrudManager from '@/components/admin/CrudManager';

export default function Page() {
  const { user, denied, loading } = useAdminPage('content');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="content" role={user.role} />;
  return (
    <CrudManager title="Pages" eyebrow="Content" sub="Static pages such as About, Warranty, Shipping and Returns."
      endpoint="/api/admin/pages" defaults={{ status: 'published' }}
      filter={{ param: 'status', label: 'Status', options: ['published', 'draft'] }}
      columns={[{ key: 'title', label: 'Title' }, { key: 'slug', label: 'Slug' }, { key: 'status', label: 'Status', format: 'badge' }, { key: 'updatedAt', label: 'Updated', format: 'date' }]}
      fields={[
        { key: 'title', label: 'Title', required: true },
        { key: 'slug', label: 'Slug', required: true },
        { key: 'status', label: 'Status', type: 'select', options: ['published', 'draft'] },
        { key: 'body', label: 'Body', type: 'textarea', rows: 12, full: true },
        { key: 'seoTitle', label: 'SEO title' },
        { key: 'seoDescription', label: 'SEO description' },
      ]} />
);
}
