'use client';
import '@/styles/luxury-admin-bi.css';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useAdminPage, AdminLoading } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CatalogueClient from './_catalogue';

function ProductsPage() {
  const { user, denied, loading } = useAdminPage('products');
  const sp = useSearchParams();
  if (loading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="products" role={user.role} />;
  return (
    <CatalogueClient
      initialQ={sp?.get('q') || ''}
      initialStock={['in', 'low', 'out'].includes(sp?.get('stock')) ? sp.get('stock') : ''}
      initialStatus={['published', 'draft', 'archived'].includes(sp?.get('status')) ? sp.get('status') : ''}
      initialSort={sp?.get('sort') || ''}
    />
  );
}

export default function Page() {
  return (
    <Suspense fallback={<AdminLoading />}>
      <ProductsPage />
    </Suspense>
  );
}
