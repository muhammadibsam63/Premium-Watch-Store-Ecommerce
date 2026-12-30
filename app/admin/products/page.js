import { adminPage } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import ProductsClient from '@/components/admin/ProductsClient';
export const dynamic = 'force-dynamic';

export default async function Page({ searchParams }) {
  const { user, denied } = await adminPage('products');
  if (denied) return <DeniedPanel perm="products" role={user.role} />;
  const sp = await searchParams;
  return <ProductsClient initialQ={sp?.q || ''} />;
}
