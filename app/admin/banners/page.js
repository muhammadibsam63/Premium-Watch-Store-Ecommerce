'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CrudManager from '@/components/admin/CrudManager';

export default function Page() {
  const { user, denied, loading } = useAdminPage('content');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="content" role={user.role} />;
  return (
    <CrudManager title="Banners" eyebrow="Content"
      sub="Promo banners render as a strip on the homepage. The three homepage hero slides are managed under Content → Hero Slides; announcement text lives in Homepage Sections."
      endpoint="/api/admin/banners"
      defaults={{ placement: 'hero', active: true, sortOrder: 0 }}
      filter={{ param: 'placement', label: 'Placement', options: ['hero', 'promo', 'announcement'] }}
      columns={[
        { key: 'image', label: 'Image', format: 'image' }, { key: 'title', label: 'Title' },
        { key: 'subtitle', label: 'Subtitle' },
        { key: 'placement', label: 'Placement', format: 'badge' }, { key: 'sortOrder', label: 'Order' },
        { key: 'active', label: 'Active', format: 'bool' },
      ]}
      fields={[
        { key: 'title', label: 'Title' }, { key: 'subtitle', label: 'Subtitle' },
        { key: 'image', label: 'Image URL', type: 'image', full: true },
        { key: 'ctaLabel', label: 'Button label' }, { key: 'ctaHref', label: 'Button link' },
        { key: 'placement', label: 'Placement', type: 'select', options: ['hero', 'promo', 'announcement'] },
        { key: 'sortOrder', label: 'Sort order', type: 'number' },
        { key: 'active', label: 'Active', type: 'checkbox' },
      ]} />
  );
}
