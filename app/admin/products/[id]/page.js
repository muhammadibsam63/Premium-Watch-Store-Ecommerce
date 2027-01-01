'use client';
import '@/styles/luxury-admin-bi.css';
import { useParams } from 'next/navigation';
import { useAdminPage, useAdminData, adminApi, fetchAllRows, AdminLoading, AdminError } from '../../_guard';
import { DeniedPanel, Empty } from '@/components/admin/ui';
import ProductEditor from '../_editor';

async function loadTaxonomy() {
  const [categories, collections, media] = await Promise.all([
    fetchAllRows('/api/admin/categories'),
    fetchAllRows('/api/admin/collections'),
    // Cloudinary flag lives on the media list; roles without the media
    // permission simply get the URL-upload UI (flag false).
    adminApi('/api/admin/media?limit=1').catch(() => null),
  ]);
  return { categories, collections, cloudinaryConfigured: !!media?.cloudinaryConfigured };
}

export default function Page() {
  const { user, denied, loading } = useAdminPage('products');
  const { id } = useParams();
  const { data, loading: dataLoading, error } = useAdminData(async () => {
    const [detail, taxonomy] = await Promise.all([
      adminApi(`/api/admin/products/${id}`).catch((e) => {
        if (e?.status === 404 || e?.status === 400) return null;
        throw e;
      }),
      loadTaxonomy(),
    ]);
    const product = detail?.product || detail || null;
    if (!product) return { product: null, ...taxonomy };
    // soldQty: the list endpoint computes it per row; detail does not.
    let soldQty = product.soldQty || 0;
    if (!soldQty && product.slug) {
      const found = await adminApi(`/api/admin/products?q=${encodeURIComponent(product.sku || product.slug)}&limit=100`)
        .catch(() => null);
      soldQty = (found?.rows || []).find((r) => String(r._id) === String(product._id))?.soldQty || 0;
    }
    return { product: { ...product, soldQty }, ...taxonomy };
  }, [id], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="products" role={user.role} />;
  if (error) return <AdminError error={error} />;
  if (!data?.product) return <Empty text="Product not found." />;
  return (
    <ProductEditor
      product={data.product}
      categories={data.categories}
      collections={data.collections}
      cloudinaryConfigured={data.cloudinaryConfigured}
    />
  );
}
