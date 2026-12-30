import { BlogPost } from '@/lib/models';
import { itemCrud, bad, str, num, bool, dateOrUndef, strArr } from '../../_helpers';
import { slugify } from '@/lib/utils';
const cfg = {
  Model: BlogPost, perm: 'content', entity: 'BlogPost',
  clean: (b) => ({ title: str(b.title), slug: slugify(b.slug || b.title || '') || undefined, excerpt: str(b.excerpt), body: str(b.body, 60000), image: str(b.image), category: str(b.category), author: str(b.author), status: str(b.status), publishedAt: dateOrUndef(b.publishedAt) || (b.status === 'published' ? new Date() : undefined), seoTitle: str(b.seoTitle), seoDescription: str(b.seoDescription) }),
  validate: (d) => { if (!d.title) throw bad('Title is required'); if (!d.slug) throw bad('Slug is required'); if (d.status && !['published','draft'].includes(d.status)) throw bad('Invalid status'); },
  sort: { createdAt: -1 }, searchFields: ['title','slug','category'], filter: (p) => (p.get('status') ? { status: p.get('status') } : {}),
};
export const { GET, PATCH, DELETE } = itemCrud(cfg);
