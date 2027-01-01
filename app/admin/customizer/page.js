'use client';
import { useAdminPage, useAdminData, adminApi, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CrudManager from '@/components/admin/CrudManager';
import CustomizerBase from '@/components/admin/CustomizerBase';
import CustomizerConfigs from '@/components/admin/CustomizerConfigs';

export default function Page() {
  const { user, denied, loading } = useAdminPage('customizer');
  const { data: settings, loading: dataLoading, error } = useAdminData(
    async () => (await adminApi('/api/public/settings').catch(() => ({})))?.settings || {},
    [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="customizer" role={user.role} />;
  if (error) return <AdminError error={error} />;
  return (
    <>
    <CrudManager title="Build Your Watch" eyebrow="Catalogue"
      sub="Build-Your-Watch choices, grouped. Price deltas add to the base price."
      endpoint="/api/admin/customizer" defaults={{ group: 'dialColor', active: true, sortOrder: 0, priceDelta: 0 }}
      groupBy="group"
      columns={[{ key: 'label', label: 'Label' }, { key: 'value', label: 'Value' }, { key: 'priceDelta', label: 'Price delta', format: 'money' }, { key: 'sortOrder', label: 'Order' }, { key: 'active', label: 'Active', format: 'bool' }]}
      fields={[
        { key: 'group', label: 'Group', type: 'select', options: ['model','caseSize','caseMaterial','caseFinish','dial','dialColor','indexStyle','strapMaterial','strapColor','movement'] },
        { key: 'label', label: 'Label', required: true },
        { key: 'value', label: 'Value', required: true, hint: 'Stored in the customer configuration' },
        { key: 'priceDelta', label: 'Price delta (PKR)', type: 'number' },
        { key: 'swatch', label: 'Swatch colour (hex)', placeholder: '#063D32' },
        { key: 'image', label: 'Image URL', type: 'image', full: true },
        { key: 'sortOrder', label: 'Sort order', type: 'number' },
        { key: 'active', label: 'Active', type: 'checkbox' },
      ]}>
      <CustomizerBase basePrice={settings?.customizer?.basePrice} />
    </CrudManager>
    <CustomizerConfigs />
    </>
  );
}
