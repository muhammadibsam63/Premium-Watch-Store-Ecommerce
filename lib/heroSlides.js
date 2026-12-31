/* ── Hero slide defaults + normalisation ────────────────────────────────
   Single source of truth for the three flagship hero slides.
   - components/Hero.js renders these verbatim when no managed slides are
     saved in the database (identical to the previous hardcoded copy).
   - The Hero Slides admin (/admin/hero-slides) edits Banner records
     (placement 'hero'); lib/data.js getHeroSlides() feeds them to Hero.
   - A slide is "managed" once it carries editorial fields (eyebrow /
     headlineLines / copy / ctaLabel). Legacy hero banners (image/title
     only, from the old Banners screen) keep the legacy merge behaviour:
     their image (full-watch frames only) and CTA href overlay the
     defaults, everything else stays the house copy. */

export const HERO_SLIDE_DEFAULTS = [
  {
    kicker: '01 — The Emerald Collection',
    name: 'THE EMERALD COLLECTION',
    image: '/images/hero-emerald.webp',
    alt: 'AUREVÉ Emerald Royal automatic watch with emerald dial and steel bracelet, shown in full',
    lines: ['TIME IS YOUR', 'SIGNATURE.'],
    copy: 'Discover exceptional timepieces crafted to transcend moments and define generations.',
    cta: ['EXPLORE THE COLLECTION', '/shop'],
    cta2: ['DISCOVER OUR CRAFT', '/craftsmanship'],
  },
  {
    kicker: '02 — The Art of Precision',
    name: 'THE ART OF PRECISION',
    image: '/images/blackMesh.jpg',
    alt: 'AUREVÉ matte black minimalist watch with mesh strap, shown in full',
    lines: ['PRECISION,', 'COMPOSED QUIETLY.'],
    copy: 'Regulated movements, sapphire crystal and dials drawn with restraint — accuracy you can feel on the wrist.',
    cta: ['EXPLORE THE COLLECTION', '/shop'],
    cta2: ['INSIDE THE ATELIER', '/craftsmanship'],
  },
  {
    kicker: '03 — Timeless Signatures',
    name: 'TIMELESS SIGNATURES',
    image: '/images/roseCream.jpg',
    alt: 'AUREVÉ ivory and rose-gold-tone watch with mesh strap on emerald silk, shown in full',
    lines: ['WORN TODAY.', 'KEPT FOR DECADES.'],
    copy: 'Signatures of the house in warm ivory and champagne gold — composed to be inherited, not replaced.',
    cta: ['EXPLORE THE COLLECTION', '/collections'],
    cta2: ['BUILD YOUR WATCH', '/build-your-watch'],
  },
];

/* Photography verified for FULL-WATCH visibility (whole case, dial and
   strap inside the frame; the stage uses object-fit:contain). A managed
   slide image outside this set is still honoured when an admin sets it
   deliberately in Hero Slides (they see a preview); legacy banners keep
   the old restriction so an arbitrary banner can never crop a watch. */
export const FULL_WATCH_IMAGES = new Set([
  '/images/hero-emerald.webp', '/images/blackMesh.jpg', '/images/roseCream.jpg',
  '/images/bronze.jpg', '/images/steelGrey.jpg',
]);

const clean = (v, max = 300) => String(v ?? '').trim().slice(0, max);

export const isManagedSlide = (s) => !!(s && (
  clean(s.eyebrow) || (Array.isArray(s.headlineLines) && s.headlineLines.some((l) => clean(l)))
  || clean(s.copy) || clean(s.ctaLabel)
));

/** DB slide (Banner) + position → render-ready slide, defaults filling gaps. */
export function normalizeHeroSlide(db, i = 0) {
  const d = HERO_SLIDE_DEFAULTS[i] || HERO_SLIDE_DEFAULTS[0];
  if (!db) return { ...d };
  const lines = (Array.isArray(db.headlineLines) ? db.headlineLines : [])
    .map((l) => clean(l, 80)).filter(Boolean).slice(0, 3);
  return {
    kicker: clean(db.eyebrow) || d.kicker,
    name: clean(db.title, 80) || d.name,
    image: clean(db.image, 600) || d.image,
    alt: clean(db.imageAlt) || d.alt,
    lines: lines.length ? lines : d.lines,
    copy: clean(db.copy, 400) || clean(db.subtitle, 400) || d.copy,
    cta: [clean(db.ctaLabel, 60) || d.cta[0], clean(db.ctaHref, 300) || d.cta[1]],
    cta2: [clean(db.cta2Label, 60) || d.cta2[0], clean(db.cta2Href, 300) || d.cta2[1]],
  };
}

/** Slides prop (from getHeroSlides) → the list Hero renders.
 *  - No slides saved → the three house defaults, unchanged.
 *  - Managed slides → exactly the visible managed slides (max 3), in order.
 *  - Legacy banners only → old overlay behaviour over the three defaults. */
export function resolveHeroSlides(slides) {
  const list = Array.isArray(slides) ? slides.filter(Boolean) : [];
  if (!list.length) return HERO_SLIDE_DEFAULTS.map((s) => ({ ...s }));
  if (list.some(isManagedSlide)) {
    return list.slice(0, 3).map((s, i) => normalizeHeroSlide(s, i));
  }
  return HERO_SLIDE_DEFAULTS.map((s, i) => {
    const db = list[i];
    return {
      ...s,
      image: db?.image && FULL_WATCH_IMAGES.has(db.image) ? db.image : s.image,
      cta: [s.cta[0], db?.ctaHref || s.cta[1]],
    };
  });
}
