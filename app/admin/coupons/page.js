'use client';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CrudManager from '@/components/admin/CrudManager';
import Link from 'next/link';

export default function Page() {
  const { user, denied, loading } = useAdminPage('coupons');
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="coupons" role={user.role} />;
  return (
    <CrudManager title="Coupons" eyebrow="Sales" sub="Discount codes validated at checkout against these exact rules. Product sale prices live under Discounts."
      endpoint="/api/admin/coupons" defaults={{ type: 'percent', value: 10, active: true, firstOrderOnly: false }}
      columns={[{ key: 'code', label: 'Code' }, { key: 'type', label: 'Type', format: 'badge' }, { key: 'value', label: 'Value' }, { key: 'usedCount', label: 'Used' }, { key: 'usageLimit', label: 'Limit' }, { key: 'expiresAt', label: 'Expires', format: 'date' }, { key: 'active', label: 'Active', format: 'bool' }]}
      fields={[
        { key: 'code', label: 'Code', required: true },
        { key: 'type', label: 'Type', type: 'select', options: [{ value: 'percent', label: 'Percent off' }, { value: 'fixed', label: 'Fixed amount off' }, { value: 'free_shipping', label: 'Free shipping' }] },
        { key: 'value', label: 'Value (% or PKR)', type: 'number' },
        { key: 'minSubtotal', label: 'Minimum subtotal (PKR)', type: 'number' },
        { key: 'maxDiscount', label: 'Max discount cap (PKR)', type: 'number' },
        { key: 'usageLimit', label: 'Total usage limit', type: 'number' },
        { key: 'perUserLimit', label: 'Per-customer limit', type: 'number' },
        { key: 'productSlugs', label: 'Only these product slugs', type: 'tags', full: true },
        { key: 'collectionSlugs', label: 'Only these collection slugs', type: 'tags', full: true },
        { key: 'startsAt', label: 'Starts', type: 'date' },
        { key: 'expiresAt', label: 'Expires', type: 'date' },
        { key: 'firstOrderOnly', label: 'First order only', type: 'checkbox' },
        { key: 'active', label: 'Active', type: 'checkbox' },
      ]}>
      <div className="tabs" role="navigation" aria-label="Discounts and coupons">
        <Link href="/admin/discounts" className="tab">Product discounts</Link>
        <span className="tab active" aria-current="page">Coupon codes</span>
      </div>
    </CrudManager>
);
}
