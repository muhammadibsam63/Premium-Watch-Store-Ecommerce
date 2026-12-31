import '@/styles/luxury-admin-bi.css';
import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import CatalogueClient from './_catalogue';

export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }) {
  const { user, denied } = await adminPage('products');
  if (denied) return <DeniedPanel perm="products" role={user.role} />;
  const sp = await searchParams;
  return (
    <CatalogueClient
      initialQ={sp?.q || ''}
      initialStock={['in', 'low', 'out'].includes(sp?.stock) ? sp.stock : ''}
      initialStatus={['published', 'draft', 'archived'].includes(sp?.status) ? sp.status : ''}
      initialSort={sp?.sort || ''}
    />
  );
}
