import { CustomizerOption } from '@/lib/models';
import { itemCrud, bad, str, num, bool, dateOrUndef, strArr } from '../../_helpers';
const cfg = {
  Model: CustomizerOption, perm: 'customizer', entity: 'CustomizerOption',
  clean: (b) => ({ group: str(b.group), label: str(b.label), value: str(b.value), priceDelta: num(b.priceDelta), image: str(b.image), swatch: str(b.swatch), sortOrder: num(b.sortOrder), active: bool(b.active) }),
  validate: (d) => { if (!d.group || !d.label || !d.value) throw bad('Group, label and value are required'); },
  sort: { group: 1, sortOrder: 1 }, searchFields: ['label','value','group'], filter: (p) => (p.get('group') ? { group: p.get('group') } : {}),
};
export const { GET, PATCH, DELETE } = itemCrud(cfg);
