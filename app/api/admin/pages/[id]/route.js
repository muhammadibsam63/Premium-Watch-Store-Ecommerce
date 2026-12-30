import { Page } from '@/lib/models';
import { itemCrud, bad, str, num, bool, dateOrUndef, strArr } from '../../_helpers';
import { slugify } from '@/lib/utils';
const cfg = {
  Model: Page, perm: 'content', entity: 'Page',
  clean: (b) => ({ slug: slugify(b.slug || b.title || '') || undefined, title: str(b.title), body: str(b.body, 60000), status: str(b.status), seoTitle: str(b.seoTitle), seoDescription: str(b.seoDescription) }),
  validate: (d) => { if (!d.slug) throw bad('Slug is required'); if (d.status && !['published','draft'].includes(d.status)) throw bad('Invalid status'); },
  sort: { slug: 1 }, searchFields: ['title','slug'], filter: (p) => (p.get('status') ? { status: p.get('status') } : {}),
};
export const { GET, PATCH, DELETE } = itemCrud(cfg);
