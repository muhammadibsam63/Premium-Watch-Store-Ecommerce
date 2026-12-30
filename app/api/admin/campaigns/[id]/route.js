import { Campaign } from '@/lib/models';
import { itemCrud, bad, str, num, bool, dateOrUndef, strArr } from '../../_helpers';
const cfg = {
  Model: Campaign, perm: 'marketing', entity: 'Campaign',
  clean: (b) => ({ name: str(b.name), subject: str(b.subject), body: str(b.body, 60000), segment: str(b.segment), status: str(b.status) }),
  validate: (d) => { if (!d.name || !d.subject) throw bad('Campaign name and subject are required'); },
  sort: { createdAt: -1 }, searchFields: ['name','subject'],
};
export const { GET, PATCH, DELETE } = itemCrud(cfg);
