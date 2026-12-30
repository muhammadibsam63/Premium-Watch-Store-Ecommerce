import { Category } from '@/lib/models';
import { itemCrud, bad, str, num, bool, dateOrUndef, strArr } from '../../_helpers';
import { slugify } from '@/lib/utils';
const cfg = {
  Model: Category, perm: 'categories', entity: 'Category',
  clean: (b) => ({ name: str(b.name), slug: slugify(b.slug || b.name || '') || undefined, description: str(b.description), image: str(b.image), sortOrder: num(b.sortOrder), active: bool(b.active) }),
  validate: (d) => { if (!d.name) throw bad('Name is required'); if (!d.slug) throw bad('Slug is required'); },
  sort: { sortOrder: 1, name: 1 }, searchFields: ['name','slug'],
};
export const { GET, PATCH, DELETE } = itemCrud(cfg);
