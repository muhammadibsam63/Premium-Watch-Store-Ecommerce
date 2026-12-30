import { Coupon } from '@/lib/models';
import { itemCrud, bad, str, num, bool, dateOrUndef, strArr } from '../../_helpers';
const cfg = {
  Model: Coupon, perm: 'coupons', entity: 'Coupon',
  clean: (b) => ({ code: b.code ? String(b.code).trim().toUpperCase() : undefined, type: str(b.type), value: num(b.value), minSubtotal: num(b.minSubtotal), maxDiscount: num(b.maxDiscount), usageLimit: num(b.usageLimit), perUserLimit: num(b.perUserLimit), productSlugs: strArr(b.productSlugs), collectionSlugs: strArr(b.collectionSlugs), firstOrderOnly: bool(b.firstOrderOnly), startsAt: dateOrUndef(b.startsAt), expiresAt: dateOrUndef(b.expiresAt), active: bool(b.active) }),
  validate: (d) => { if (!d.code) throw bad('Coupon code is required'); if (d.type && !['percent','fixed','free_shipping'].includes(d.type)) throw bad('Invalid coupon type'); if (d.type === 'percent' && (d.value < 0 || d.value > 100)) throw bad('Percent value must be 0-100'); if (d.value < 0) throw bad('Value cannot be negative'); },
  sort: { createdAt: -1 }, searchFields: ['code'], filter: (p) => (p.get('active') ? { active: p.get('active') === 'true' } : {}),
};
export const { GET, PATCH, DELETE } = itemCrud(cfg);
