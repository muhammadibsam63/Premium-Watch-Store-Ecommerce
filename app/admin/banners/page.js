import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CrudManager from '@/components/admin/CrudManager';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('content');
  if (denied) return <DeniedPanel perm="content" role={user.role} />;
  return (
    <CrudManager title="Banners" eyebrow="Content"
      sub="Hero banners are the homepage hero slides (active, in sort order). Promo banners render as a strip on the homepage. The announcement bar text is set in Homepage Studio."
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
