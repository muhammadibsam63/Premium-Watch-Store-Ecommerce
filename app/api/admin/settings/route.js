import { connectDB } from '@/lib/db';
import { StoreSettings } from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { HOMEPAGE_SECTIONS } from '@/lib/utils';
import { json, body, handle, bad } from '../_helpers';

/* Each settings key is guarded by the permission that owns its module, so
   e.g. a content manager can save the homepage without holding full
   Settings access, and shipping rates need the shipping permission. */
const KEY_PERM = {
  store: 'settings', seo: 'settings', maintenance: 'settings',
  customizer: 'settings', emailTemplates: 'settings', social: 'settings',
  shipping: 'shipping', homepage: 'content', announcement: 'content',
};

const nonNeg = (v, label) => {
  const n = Number(v);
  if (v === '' || v == null || Number.isNaN(n) || n < 0) throw bad(`${label} must be a number of 0 or more`);
  return n;
};

/** Validate + normalise a settings value before it is persisted. */
function cleanValue(key, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad('Settings value must be an object');
  if (key === 'shipping') {
    return {
      ...value,
      standardFee: nonNeg(value.standardFee ?? 0, 'Standard fee'),
      expressFee: nonNeg(value.expressFee ?? 0, 'Express fee'),
      freeAbove: value.freeAbove === '' || value.freeAbove == null ? null : nonNeg(value.freeAbove, 'Free-shipping threshold'),
    };
  }
  if (key === 'homepage') {
    const out = { ...value };
    for (const [section] of HOMEPAGE_SECTIONS) {
      if (out[section] !== undefined) out[section] = !!out[section];
    }
    if (out.sectionOrder !== undefined) {
      const valid = new Set(HOMEPAGE_SECTIONS.map(([s]) => s));
      if (!Array.isArray(out.sectionOrder) || out.sectionOrder.some((s) => !valid.has(s))) {
        throw bad('Section order contains an unknown homepage section');
      }
      out.sectionOrder = [...new Set(out.sectionOrder)];
    }
    for (const k of ['featuredProductSlugs', 'featuredCollectionSlugs']) {
      if (out[k] !== undefined) {
        if (!Array.isArray(out[k])) throw bad(`${k} must be a list`);
        out[k] = [...new Set(out[k].map((s) => String(s).trim()).filter(Boolean))].slice(0, 24);
      }
    }
    delete out.sections; // legacy nested shape the homepage never read
    return out;
  }
  if (key === 'announcement') {
    return { text: String(value.text || '').trim().slice(0, 300), visible: value.visible !== false };
  }
  return value;
}

export async function GET(req) {
  try {
    const key = new URL(req.url).searchParams.get('key');
    if (key) {
      if (!KEY_PERM[key]) throw bad(`Unknown settings key "${key}"`);
      await requireAdmin(KEY_PERM[key]);
      const settings = await getSettings();
      return json({ key, value: settings[key] ?? null });
    }
    await requireAdmin('settings');
    return json({ settings: await getSettings() });
  } catch (e) { return handle(e); }
}

/** PATCH { key, value } or { settings: { key: value, ... } } */
export async function PATCH(req) {
  try {
    const b = await body(req);
    const entries = b.settings && typeof b.settings === 'object' ? Object.entries(b.settings)
      : b.key ? [[b.key, b.value]] : [];
    if (!entries.length) throw bad('Nothing to save');
    for (const [key] of entries) {
      if (!KEY_PERM[key]) throw bad(`Unknown settings key "${key}"`);
    }
    // One permission check per distinct owning module; throws 401/403.
    let actor = null;
    for (const perm of [...new Set(entries.map(([k]) => KEY_PERM[k]))]) {
      actor = await requireAdmin(perm);
    }
    await connectDB();
    for (const [key, value] of entries) {
      await StoreSettings.findOneAndUpdate({ key }, { value: cleanValue(key, value) }, { upsert: true });
    }
    await logActivity(actor, 'settings-update', 'StoreSettings', '', entries.map(([k]) => k).join(', '));
    const all = await getSettings();
    const saved = Object.fromEntries(entries.map(([k]) => [k, all[k]]));
    return json({ settings: saved, message: 'Settings saved' });
  } catch (e) { return handle(e); }
}
