import { adminPage, ser } from '../_guard';
import { DeniedPanel } from '@/components/admin/ui';
import HeroSlidesClient from '@/components/admin/HeroSlidesClient';
import { connectDB } from '@/lib/db';
import { Banner } from '@/lib/models';
import { normalizeHeroSlide } from '@/lib/heroSlides';
export const dynamic = 'force-dynamic';

export default async function Page() {
  const { user, denied } = await adminPage('content');
  if (denied) return <DeniedPanel perm="content" role={user.role} />;
  await connectDB();
  const rows = await Banner.find({ placement: 'hero' }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  const slides = [0, 1, 2].map((i) => {
    const db = rows[i];
    const n = normalizeHeroSlide(db, i);
    return {
      id: db?._id ? String(db._id) : null,
      visible: db ? db.active !== false : true,
      saved: !!db,
      eyebrow: n.kicker, name: n.name, headlineLines: n.lines, copy: n.copy,
      image: n.image, imageAlt: n.alt,
      ctaLabel: n.cta[0], ctaHref: n.cta[1], cta2Label: n.cta2[0], cta2Href: n.cta2[1],
    };
  });
  return <HeroSlidesClient initialSlides={ser(slides)} />;
}
