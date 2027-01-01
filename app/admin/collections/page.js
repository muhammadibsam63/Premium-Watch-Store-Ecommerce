'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CrudManager from '@/components/admin/CrudManager';

export default function Page() {
  const { user, denied, loading } = useAdminPage('collections');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="collections" role={user.role} />;
  return (
    <CrudManager title="Collections" eyebrow="Catalogue" sub="Curated lines such as Emerald Royal and Heritage."
      endpoint="/api/admin/collections" defaults={{ active: true, featured: false, sortOrder: 0 }}
      columns={[{ key: 'image', label: 'Image', format: 'image' }, { key: 'name', label: 'Name' }, { key: 'slug', label: 'Slug' }, { key: 'featured', label: 'Featured', format: 'bool' }, { key: 'active', label: 'Active', format: 'bool' }]}
      fields={[
        { key: 'name', label: 'Name', required: true },
        { key: 'slug', label: 'Slug', hint: 'Leave blank to generate from name' },
        { key: 'tagline', label: 'Tagline', full: true },
        { key: 'image', label: 'Image URL', type: 'image', full: true },
        { key: 'description', label: 'Description', type: 'textarea', full: true },
        { key: 'sortOrder', label: 'Sort order', type: 'number' },
        { key: 'featured', label: 'Featured', type: 'checkbox' },
        { key: 'active', label: 'Active', type: 'checkbox' },
      ]} />
);
}
