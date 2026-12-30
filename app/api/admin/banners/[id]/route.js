import { Banner } from '@/lib/models';
import { itemCrud, bad, str, num, bool, dateOrUndef, strArr } from '../../_helpers';
const cfg = {
  Model: Banner, perm: 'content', entity: 'Banner',
  clean: (b) => ({ title: str(b.title), subtitle: str(b.subtitle), image: str(b.image), ctaLabel: str(b.ctaLabel), ctaHref: str(b.ctaHref), placement: str(b.placement), sortOrder: num(b.sortOrder), active: bool(b.active) }),
  validate: (d) => { if (d.placement && !['hero','promo','announcement'].includes(d.placement)) throw bad('Invalid placement'); },
  sort: { placement: 1, sortOrder: 1 }, searchFields: ['title'], filter: (p) => (p.get('placement') ? { placement: p.get('placement') } : {}),
};
export const { GET, PATCH, DELETE } = itemCrud(cfg);
