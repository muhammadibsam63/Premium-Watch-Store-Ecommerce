/* Curated editorial photography for collection banners.
   Some catalogue records carry weak lifestyle shots (washed-out,
   arm-dominant, watch cropped, or a readable third-party dial).
   Banners must always show a sharp, rich, watch-dominant frame, so
   known collections use the house's curated asset regardless of the
   stored record image. Unknown collections keep their record image. */
const CURATED = {
  'emerald-royal': '/images/hero-emerald.webp',
  'limited-editions': '/images/gilt-skeleton-chronograph-43.jpg',
  'chronograph-atelier': '/images/chronoBlue.jpg',
  'nocturne': '/images/obsidian-skeleton-chronograph.jpg',
  'sovereign-series': '/images/goldDate.jpg',
  'heritage': '/images/gilt-skeleton-chronograph-43.jpg',
  'minimalist': '/images/hero-emerald.webp',
};

export function curatedCollectionImage(slug, fallback) {
  return CURATED[slug] || fallback || '';
}
