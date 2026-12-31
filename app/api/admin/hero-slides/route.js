import { connectDB } from '@/lib/db';
import { Banner } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { json, body, ser, handle, bad } from '../_helpers';
import { HERO_SLIDE_DEFAULTS, normalizeHeroSlide } from '@/lib/heroSlides';

export const dynamic = 'force-dynamic';

/* Hero Slides admin: exactly three editorial slides, persisted as
   Banner records (placement 'hero', sortOrder = slot). Until an admin
   saves here, GET returns the house defaults and the homepage renders
   them unchanged. At least one slide must stay visible. */

const slotOf = (db, i) => {
  const n = normalizeHeroSlide(db, i);
  return {
    id: db?._id ? String(db._id) : null,
    visible: db ? db.active !== false : true,
    saved: !!db,
    eyebrow: n.kicker, name: n.name, headlineLines: n.lines, copy: n.copy,
    image: n.image, imageAlt: n.alt,
    ctaLabel: n.cta[0], ctaHref: n.cta[1], cta2Label: n.cta2[0], cta2Href: n.cta2[1],
  };
};

export async function GET() {
  try {
    await requireAdmin('content'); await connectDB();
    const rows = await Banner.find({ placement: 'hero' }).sort({ sortOrder: 1, createdAt: 1 }).lean();
    return json({
      slides: [0, 1, 2].map((i) => slotOf(rows[i], i)),
      extraHeroBanners: Math.max(0, rows.length - 3),
      defaults: HERO_SLIDE_DEFAULTS.map((d, i) => slotOf(null, i)),
    });
  } catch (e) { return handle(e); }
}

const clean = (v, max) => String(v ?? '').trim().slice(0, max);
function cleanHref(v, label) {
  const href = clean(v, 300);
  if (!href) return '';
  if (!href.startsWith('/') && !/^https:\/\//i.test(href)) {
    throw bad(`${label} must start with “/” (site page) or “https://”`);
  }
  return href;
}

export async function PUT(req) {
  try {
    const actor = await requireAdmin('content'); await connectDB();
    const b = await body(req);
    if (!Array.isArray(b.slides) || b.slides.length !== 3) {
      throw bad('Exactly three hero slides are required');
    }
    const slides = b.slides.map((s, i) => {
      const lines = (Array.isArray(s.headlineLines) ? s.headlineLines : [s.headlineLines])
        .flatMap((l) => String(l ?? '').split('\n')).map((l) => clean(l, 80)).filter(Boolean).slice(0, 3);
      if (!lines.length) throw bad(`Slide ${i + 1}: headline is required`);
      const image = clean(s.image, 600);
      if (image && !image.startsWith('/') && !/^https:\/\//i.test(image)) {
        throw bad(`Slide ${i + 1}: image must be a site path (/images/…) or an https URL`);
      }
      return {
        title: clean(s.name, 80) || HERO_SLIDE_DEFAULTS[i].name,
        eyebrow: clean(s.eyebrow, 120),
        headlineLines: lines,
        copy: clean(s.copy, 400),
        subtitle: clean(s.copy, 400),
        image: image || HERO_SLIDE_DEFAULTS[i].image,
        imageAlt: clean(s.imageAlt, 300),
        ctaLabel: clean(s.ctaLabel, 60), ctaHref: cleanHref(s.ctaHref, `Slide ${i + 1} button link`),
        cta2Label: clean(s.cta2Label, 60), cta2Href: cleanHref(s.cta2Href, `Slide ${i + 1} second button link`),
        placement: 'hero', sortOrder: i, active: s.visible !== false,
      };
    });
    if (!slides.some((s) => s.active)) {
      throw bad('At least one hero slide must stay visible on the homepage');
    }
    const existing = await Banner.find({ placement: 'hero' }).sort({ sortOrder: 1, createdAt: 1 });
    const saved = [];
    for (let i = 0; i < 3; i++) {
      if (existing[i]) {
        Object.assign(existing[i], slides[i]);
        await existing[i].save();
        saved.push(existing[i]);
      } else {
        saved.push(await Banner.create(slides[i]));
      }
    }
    // Any legacy hero banners beyond the three slots are hidden so the
    // homepage shows exactly what this screen shows.
    let hiddenExtras = 0;
    for (const extra of existing.slice(3)) {
      if (extra.active) { extra.active = false; await extra.save(); hiddenExtras++; }
    }
    await logActivity(actor, 'hero-slides-save', 'Banner', '',
      slides.map((s, i) => `${i + 1}:${s.active ? 'visible' : 'hidden'} ${s.title}`).join(' · '));
    return json({
      slides: saved.map((doc, i) => slotOf(ser(doc), i)),
      message: `Hero slides saved — ${slides.filter((s) => s.active).length} visible on the homepage`
        + (hiddenExtras ? ` (${hiddenExtras} extra legacy hero banner(s) hidden)` : ''),
    });
  } catch (e) { return handle(e); }
}
