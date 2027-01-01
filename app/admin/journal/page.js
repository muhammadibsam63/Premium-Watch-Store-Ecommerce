'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CrudManager from '@/components/admin/CrudManager';

export default function Page() {
  const { user, denied, loading } = useAdminPage('content');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="content" role={user.role} />;
  return (
    <CrudManager title="Journal" eyebrow="Content" sub="Stories from the house — published posts appear in the storefront journal."
      endpoint="/api/admin/journal" defaults={{ status: 'draft', author: 'AUREVÉ Atelier' }}
      filter={{ param: 'status', label: 'Status', options: ['published', 'draft'] }}
      columns={[{ key: 'image', label: 'Image', format: 'image' }, { key: 'title', label: 'Title' }, { key: 'category', label: 'Category' }, { key: 'status', label: 'Status', format: 'badge' }, { key: 'publishedAt', label: 'Published', format: 'date' }]}
      fields={[
        { key: 'title', label: 'Title', required: true, full: true },
        { key: 'slug', label: 'Slug', hint: 'Leave blank to generate from title' },
        { key: 'category', label: 'Category' },
        { key: 'author', label: 'Author' },
        { key: 'status', label: 'Status', type: 'select', options: ['published', 'draft'] },
        { key: 'image', label: 'Cover image URL', type: 'image', full: true },
        { key: 'excerpt', label: 'Excerpt', type: 'textarea', full: true },
        { key: 'body', label: 'Body', type: 'textarea', rows: 12, full: true },
        { key: 'seoTitle', label: 'SEO title' },
        { key: 'seoDescription', label: 'SEO description' },
      ]} />
);
}
