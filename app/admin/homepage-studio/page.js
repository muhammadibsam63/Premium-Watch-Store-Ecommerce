import { adminPage, ser } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import HomepageStudioClient from '@/components/admin/HomepageStudioClient';
import { connectDB } from '@/lib/db';
import { Product, Collection, Banner } from '@/lib/models';
import { getSettings } from '@/lib/data';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('content');
  if (denied) return <DeniedPanel perm="content" role={user.role} />;
  await connectDB();
  const [settings, products, collections, heroSlides] = await Promise.all([
    getSettings().catch(() => ({})),
    Product.find({ status: 'published' }).sort({ name: 1 }).select('name slug images featured').lean(),
    Collection.find({ active: true }).sort({ sortOrder: 1 }).select('name slug image featured').lean(),
    Banner.find({ placement: 'hero' }).sort({ sortOrder: 1 }).lean(),
  ]);
  return (
    <HomepageStudioClient
      homepage={settings.homepage || {}}
      announcement={settings.announcement || {}}
      products={ser(products)}
      collections={ser(collections)}
      heroSlides={ser(heroSlides)}
    />
  );
}
