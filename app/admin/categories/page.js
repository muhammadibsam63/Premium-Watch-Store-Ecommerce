import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
export const dynamic = 'force-dynamic';
import CrudManager from '@/components/admin/CrudManager';

export default async function Page() {
  const { user, denied } = await adminPage('categories');
  if (denied) return <DeniedPanel perm="categories" role={user.role} />;
  return (
    <CrudManager title="Categories" eyebrow="Catalogue" sub="Group timepieces for browsing and filters."
      endpoint="/api/admin/categories" defaults={{ active: true, sortOrder: 0 }}
      columns={[{ key: 'image', label: 'Image', format: 'image' }, { key: 'name', label: 'Name' }, { key: 'slug', label: 'Slug' }, { key: 'sortOrder', label: 'Order' }, { key: 'active', label: 'Active', format: 'bool' }]}
      fields={[
        { key: 'name', label: 'Name', required: true },
        { key: 'slug', label: 'Slug', hint: 'Leave blank to generate from name' },
        { key: 'image', label: 'Image URL', type: 'image', full: true },
        { key: 'description', label: 'Description', type: 'textarea', full: true },
        { key: 'sortOrder', label: 'Sort order', type: 'number' },
        { key: 'active', label: 'Active', type: 'checkbox' },
      ]} />
);
}
