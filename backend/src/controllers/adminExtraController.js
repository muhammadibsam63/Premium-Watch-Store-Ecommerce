// Admin parity, part 1 of 2 — everything the Next.js admin API
// (app/api/admin/*) exposes that the Express core (adminController.js:
// dashboard/users/products/orders/refunds) did not yet cover.
// Part 2 lives in adminExtra2Controller.js; routes in routes/adminExtra.js
// (mounted at /admin by the integrator, paths defined relative).
//
// Parity rules followed throughout both files:
//  - Same permission keys as Next (enforced by requireAdmin in the route
//    file; per-key settings + user-action tiers are enforced in-controller
//    exactly as Next does).
//  - Same payload fields/messages as Next. Next wraps payloads as
//    { data: <payload> }; the Express core returns <payload> unwrapped.
//    send() below returns BOTH (payload keys at top level plus a `data`
//    mirror) so either consumer shape works unchanged.
//  - Same ActivityLog audit actions/entities as Next where Next logs.
//  - No password/token hashes or secrets are ever returned.
import crypto from 'crypto';
import { connectDB } from '../config/db.js';
import {
  Banner, BlogPost, Campaign, Category, Collection, Coupon, CustomizerOption,
  Media, Newsletter, Page, User, WatchConfig,
} from '../models/index.js';
import { httpError } from '../middleware/error.js';
import { logActivity } from '../middleware/auth.js';
import { slugify, esc } from '../utils/utils.js';
import { sendEmail, emailShell } from '../services/mailer.js';

/* ---------------- shared helpers (mirror app/api/admin/_helpers.js) ---- */

export const bad = httpError;
export const ser = (d) => JSON.parse(JSON.stringify(d ?? null));

export function send(res, payload, status = 200) {
  const body = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? { ...payload, data: payload }
    : { data: payload };
  return res.status(status).json(body);
}

/** asyncHandler + Next's friendly() error translation (dup key → 409…). */
export const h = (fn) => (req, res, next) => Promise.resolve()
  .then(() => fn(req, res, next))
  .catch((e) => {
    if (e?.code === 11000) {
      const field = Object.keys(e.keyPattern || e.keyValue || {})[0] || 'value';
      return next(bad(`That ${field} is already in use. Choose a different ${field}.`, 409));
    }
    if (e?.name === 'ValidationError') {
      return next(bad(Object.values(e.errors || {})[0]?.message || 'Validation failed'));
    }
    if (e?.name === 'CastError') return next(bad('Invalid id', 400));
    return next(e);
  });

export function paging(req) {
  const params = new URLSearchParams(
    Object.entries(req.query || {}).flatMap(([k, v]) =>
      (Array.isArray(v) ? v.map((x) => [k, String(x)]) : [[k, String(v)]])),
  );
  const page = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(params.get('limit') || '20', 10) || 20));
  return { page, limit, q: (params.get('q') || '').trim(), params };
}

export const str = (v, max = 2000) => (v == null ? undefined : String(v).trim().slice(0, max));
export const num = (v) => (v === '' || v == null ? undefined : Number(v));
export const bool = (v) => (v == null ? undefined : !!v);
export const dateOrUndef = (v) => (v ? new Date(v) : undefined);
export const strArr = (v) => (Array.isArray(v)
  ? v.map((x) => String(x).trim()).filter(Boolean)
  : typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter(Boolean) : undefined);
export const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
export const escRx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Generic list/create/get/patch/delete — same semantics, audit actions and
 * { rows, total, page, pages } shape as Next's listCreate/itemCrud.
 * cfg: { Model, entity, clean(body, existing?), validate(data, existing?),
 *        sort, searchFields, filter(params) }
 */
export function crud(cfg) {
  return {
    list: h(async (req, res) => {
      await connectDB();
      const { page, limit, q, params } = paging(req);
      const filter = { ...(cfg.filter ? cfg.filter(params) : {}) };
      if (q && cfg.searchFields?.length) {
        filter.$or = cfg.searchFields.map((f) => ({ [f]: { $regex: escRx(q), $options: 'i' } }));
      }
      const [rows, total] = await Promise.all([
        cfg.Model.find(filter).sort(cfg.sort || { createdAt: -1 })
          .skip((page - 1) * limit).limit(limit).lean(),
        cfg.Model.countDocuments(filter),
      ]);
      return send(res, { rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
    }),
    create: h(async (req, res) => {
      await connectDB();
      const data = compact(cfg.clean(req.body || {}));
      if (cfg.validate) cfg.validate(data);
      const doc = await cfg.Model.create(data);
      await logActivity(req.user, 'create', cfg.entity, doc._id,
        data.name || data.title || data.code || data.email || '');
      return send(res, ser(doc), 201);
    }),
    get: h(async (req, res) => {
      await connectDB();
      const doc = await cfg.Model.findById(req.params.id).lean();
      if (!doc) throw bad(`${cfg.entity} not found`, 404);
      return send(res, ser(doc));
    }),
    patch: h(async (req, res) => {
      await connectDB();
      const existing = await cfg.Model.findById(req.params.id);
      if (!existing) throw bad(`${cfg.entity} not found`, 404);
      const data = compact(cfg.clean(req.body || {}, existing));
      if (cfg.validate) cfg.validate({ ...existing.toObject(), ...data }, existing);
      Object.assign(existing, data);
      await existing.save();
      await logActivity(req.user, 'update', cfg.entity, req.params.id, Object.keys(data).join(', '));
      return send(res, ser(existing));
    }),
    del: h(async (req, res) => {
      await connectDB();
      const doc = await cfg.Model.findByIdAndDelete(req.params.id);
      if (!doc) throw bad(`${cfg.entity} not found`, 404);
      await logActivity(req.user, 'delete', cfg.entity, req.params.id,
        doc.name || doc.title || doc.code || '');
      return send(res, { deleted: true, id: req.params.id });
    }),
  };
}

/* ---------------- generic CRUD modules (configs verbatim from Next) ---- */

export const banners = crud({
  Model: Banner, entity: 'Banner',
  clean: (b) => ({ title: str(b.title), subtitle: str(b.subtitle), image: str(b.image), ctaLabel: str(b.ctaLabel), ctaHref: str(b.ctaHref), placement: str(b.placement), sortOrder: num(b.sortOrder), active: bool(b.active) }),
  validate: (d) => { if (d.placement && !['hero', 'promo', 'announcement'].includes(d.placement)) throw bad('Invalid placement'); },
  sort: { placement: 1, sortOrder: 1 }, searchFields: ['title'],
  filter: (p) => (p.get('placement') ? { placement: p.get('placement') } : {}),
});

export const campaigns = crud({
  Model: Campaign, entity: 'Campaign',
  clean: (b) => ({ name: str(b.name), subject: str(b.subject), body: str(b.body, 60000), segment: str(b.segment), status: str(b.status) }),
  validate: (d) => { if (!d.name || !d.subject) throw bad('Campaign name and subject are required'); },
  sort: { createdAt: -1 }, searchFields: ['name', 'subject'],
});

export const categories = crud({
  Model: Category, entity: 'Category',
  clean: (b) => ({ name: str(b.name), slug: slugify(b.slug || b.name || '') || undefined, description: str(b.description), image: str(b.image), sortOrder: num(b.sortOrder), active: bool(b.active) }),
  validate: (d) => { if (!d.name) throw bad('Name is required'); if (!d.slug) throw bad('Slug is required'); },
  sort: { sortOrder: 1, name: 1 }, searchFields: ['name', 'slug'],
});

export const collections = crud({
  Model: Collection, entity: 'Collection',
  clean: (b) => ({ name: str(b.name), slug: slugify(b.slug || b.name || '') || undefined, tagline: str(b.tagline), description: str(b.description), image: str(b.image), featured: bool(b.featured), sortOrder: num(b.sortOrder), active: bool(b.active) }),
  validate: (d) => { if (!d.name) throw bad('Name is required'); if (!d.slug) throw bad('Slug is required'); },
  sort: { sortOrder: 1, name: 1 }, searchFields: ['name', 'slug', 'tagline'],
});

export const coupons = crud({
  Model: Coupon, entity: 'Coupon',
  clean: (b) => ({ code: b.code ? String(b.code).trim().toUpperCase() : undefined, type: str(b.type), value: num(b.value), minSubtotal: num(b.minSubtotal), maxDiscount: num(b.maxDiscount), usageLimit: num(b.usageLimit), perUserLimit: num(b.perUserLimit), productSlugs: strArr(b.productSlugs), collectionSlugs: strArr(b.collectionSlugs), firstOrderOnly: bool(b.firstOrderOnly), startsAt: dateOrUndef(b.startsAt), expiresAt: dateOrUndef(b.expiresAt), active: bool(b.active) }),
  validate: (d) => {
    if (!d.code) throw bad('Coupon code is required');
    if (d.type && !['percent', 'fixed', 'free_shipping'].includes(d.type)) throw bad('Invalid coupon type');
    if (d.type === 'percent' && (d.value < 0 || d.value > 100)) throw bad('Percent value must be 0-100');
    if (d.value < 0) throw bad('Value cannot be negative');
  },
  sort: { createdAt: -1 }, searchFields: ['code'],
  filter: (p) => (p.get('active') ? { active: p.get('active') === 'true' } : {}),
});

export const customizer = crud({
  Model: CustomizerOption, entity: 'CustomizerOption',
  clean: (b) => ({ group: str(b.group), label: str(b.label), value: str(b.value), priceDelta: num(b.priceDelta), image: str(b.image), swatch: str(b.swatch), sortOrder: num(b.sortOrder), active: bool(b.active) }),
  validate: (d) => { if (!d.group || !d.label || !d.value) throw bad('Group, label and value are required'); },
  sort: { group: 1, sortOrder: 1 }, searchFields: ['label', 'value', 'group'],
  filter: (p) => (p.get('group') ? { group: p.get('group') } : {}),
});

export const journal = crud({
  Model: BlogPost, entity: 'BlogPost',
  clean: (b) => ({ title: str(b.title), slug: slugify(b.slug || b.title || '') || undefined, excerpt: str(b.excerpt), body: str(b.body, 60000), image: str(b.image), category: str(b.category), author: str(b.author), status: str(b.status), publishedAt: dateOrUndef(b.publishedAt) || (b.status === 'published' ? new Date() : undefined), seoTitle: str(b.seoTitle), seoDescription: str(b.seoDescription) }),
  validate: (d) => {
    if (!d.title) throw bad('Title is required');
    if (!d.slug) throw bad('Slug is required');
    if (d.status && !['published', 'draft'].includes(d.status)) throw bad('Invalid status');
  },
  sort: { createdAt: -1 }, searchFields: ['title', 'slug', 'category'],
  filter: (p) => (p.get('status') ? { status: p.get('status') } : {}),
});

export const pages = crud({
  Model: Page, entity: 'Page',
  clean: (b) => ({ slug: slugify(b.slug || b.title || '') || undefined, title: str(b.title), body: str(b.body, 60000), status: str(b.status), seoTitle: str(b.seoTitle), seoDescription: str(b.seoDescription) }),
  validate: (d) => {
    if (!d.slug) throw bad('Slug is required');
    if (d.status && !['published', 'draft'].includes(d.status)) throw bad('Invalid status');
  },
  sort: { slug: 1 }, searchFields: ['title', 'slug'],
  filter: (p) => (p.get('status') ? { status: p.get('status') } : {}),
});

/* ---------------- campaigns: send -------------------------------------- */

export const sendCampaign = h(async (req, res) => {
  await connectDB();
  const { id } = req.params;
  const campaign = await Campaign.findById(id);
  if (!campaign) throw bad('Campaign not found', 404);
  if (!campaign.subject || !campaign.body) throw bad('Campaign needs a subject and body before sending');
  let recipients = [];
  if (campaign.segment === 'customers') {
    recipients = (await User.find({ role: 'customer', status: 'active', marketingConsent: true })
      .select('email').lean()).map((u) => u.email);
  } else {
    recipients = (await Newsletter.find({ status: 'subscribed' }).select('email').lean())
      .map((n) => n.email);
  }
  recipients = [...new Set(recipients.filter(Boolean))];
  if (!recipients.length) throw bad('No subscribed recipients for this segment yet', 409);
  let sent = 0; let notConfigured = 0; let failed = 0;
  for (const to of recipients) {
    const r = await sendEmail({
      to, template: 'campaign', subject: campaign.subject,
      html: emailShell(esc(campaign.subject), `<div>${esc(campaign.body).replace(/\n/g, '<br/>')}</div>`),
    });
    if (r.sent) sent++; else if (r.reason === 'not_configured') notConfigured++; else failed++;
  }
  campaign.sentCount = (campaign.sentCount || 0) + sent;
  campaign.sentAt = new Date();
  campaign.status = sent > 0 ? 'sent' : campaign.status;
  await campaign.save();
  await logActivity(req.user, 'campaign-send', 'Campaign', id, `${sent}/${recipients.length} sent`);
  const message = notConfigured
    ? `Email is not configured (BREVO_API_KEY / RESEND_API_KEY missing) — 0 of ${recipients.length} emails sent. Attempts logged.`
    : `Campaign sent to ${sent} of ${recipients.length} recipients${failed ? ` (${failed} failed)` : ''}`;
  return send(res, { campaign: ser(campaign), sent, total: recipients.length, notConfigured, failed, message });
});

/* ---------------- customizer: saved configs (read-only) ----------------- */

export const customizerConfigs = h(async (req, res) => {
  await connectDB();
  const { page, limit, q } = paging(req);
  const filter = {};
  if (q) filter.$or = [{ name: { $regex: escRx(q), $options: 'i' } }];
  const [rows, total, agg] = await Promise.all([
    WatchConfig.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    WatchConfig.countDocuments(filter),
    WatchConfig.aggregate([{
      $group: {
        _id: null, total: { $sum: 1 },
        account: { $sum: { $cond: [{ $ne: [{ $ifNull: ['$userId', null] }, null] }, 1, 0] } },
        avgPrice: { $avg: '$totalPrice' },
      },
    }]),
  ]);
  const userIds = [...new Set(rows.map((r) => r.userId && String(r.userId)).filter(Boolean))];
  const users = userIds.length
    ? await User.find({ _id: { $in: userIds } }).select('name email').lean() : [];
  const uById = Object.fromEntries(users.map((u) => [String(u._id), u]));
  const s = agg[0] || { total: 0, account: 0, avgPrice: 0 };
  return send(res, {
    rows: ser(rows.map((r) => ({
      ...r,
      owner: r.userId && uById[String(r.userId)]
        ? { type: 'account', name: uById[String(r.userId)].name, email: uById[String(r.userId)].email }
        : { type: 'guest', name: 'Guest', email: '' },
    }))),
    total, page, pages: Math.max(1, Math.ceil(total / limit)),
    stats: { total: s.total, account: s.account, guest: s.total - s.account, avgPrice: Math.round(s.avgPrice || 0) },
  });
});

/* ---------------- hero slides (defaults mirror lib/heroSlides.js) ------- */

const HERO_SLIDE_DEFAULTS = [
  {
    kicker: '01 — The Emerald Collection', name: 'THE EMERALD COLLECTION',
    image: '/images/hero-emerald.webp',
    alt: 'AUREVÉ Emerald Royal automatic watch with emerald dial and steel bracelet, shown in full',
    lines: ['TIME IS YOUR', 'SIGNATURE.'],
    copy: 'Discover exceptional timepieces crafted to transcend moments and define generations.',
    cta: ['EXPLORE THE COLLECTION', '/shop'], cta2: ['DISCOVER OUR CRAFT', '/craftsmanship'],
  },
  {
    kicker: '02 — The Art of Precision', name: 'THE ART OF PRECISION',
    image: '/images/blackMesh.jpg',
    alt: 'AUREVÉ matte black minimalist watch with mesh strap, shown in full',
    lines: ['PRECISION,', 'COMPOSED QUIETLY.'],
    copy: 'Regulated movements, sapphire crystal and dials drawn with restraint — accuracy you can feel on the wrist.',
    cta: ['EXPLORE THE COLLECTION', '/shop'], cta2: ['INSIDE THE ATELIER', '/craftsmanship'],
  },
  {
    kicker: '03 — Timeless Signatures', name: 'TIMELESS SIGNATURES',
    image: '/images/roseCream.jpg',
    alt: 'AUREVÉ ivory and rose-gold-tone watch with mesh strap on emerald silk, shown in full',
    lines: ['WORN TODAY.', 'KEPT FOR DECADES.'],
    copy: 'Signatures of the house in warm ivory and champagne gold — composed to be inherited, not replaced.',
    cta: ['EXPLORE THE COLLECTION', '/collections'], cta2: ['BUILD YOUR WATCH', '/build-your-watch'],
  },
];

const cleanMax = (v, max = 300) => String(v ?? '').trim().slice(0, max);

function normalizeHeroSlide(db, i = 0) {
  const d = HERO_SLIDE_DEFAULTS[i] || HERO_SLIDE_DEFAULTS[0];
  if (!db) return { ...d };
  const lines = (Array.isArray(db.headlineLines) ? db.headlineLines : [])
    .map((l) => cleanMax(l, 80)).filter(Boolean).slice(0, 3);
  return {
    kicker: cleanMax(db.eyebrow) || d.kicker,
    name: cleanMax(db.title, 80) || d.name,
    image: cleanMax(db.image, 600) || d.image,
    alt: cleanMax(db.imageAlt) || d.alt,
    lines: lines.length ? lines : d.lines,
    copy: cleanMax(db.copy, 400) || cleanMax(db.subtitle, 400) || d.copy,
    cta: [cleanMax(db.ctaLabel, 60) || d.cta[0], cleanMax(db.ctaHref, 300) || d.cta[1]],
    cta2: [cleanMax(db.cta2Label, 60) || d.cta2[0], cleanMax(db.cta2Href, 300) || d.cta2[1]],
  };
}

const slotOf = (db, i) => {
  const n = normalizeHeroSlide(db, i);
  return {
    id: db?._id ? String(db._id) : null,
    visible: db ? db.active !== false : true,
    saved: !!db,
    eyebrow: n.kicker, name: n.name, headlineLines: n.lines, copy: n.copy,
    image: n.image, imageAlt: n.alt,
    ctaLabel: n.cta[0], ctaHref: n.cta[1], cta2Label: n.cta2[0], cta2Href: n.cta2[1],
  };
};

export const getHeroSlides = h(async (_req, res) => {
  await connectDB();
  const rows = await Banner.find({ placement: 'hero' }).sort({ sortOrder: 1, createdAt: 1 }).lean();
  return send(res, {
    slides: [0, 1, 2].map((i) => slotOf(rows[i], i)),
    extraHeroBanners: Math.max(0, rows.length - 3),
    defaults: HERO_SLIDE_DEFAULTS.map((d, i) => slotOf(null, i)),
  });
});

function cleanHref(v, label) {
  const href = cleanMax(v, 300);
  if (!href) return '';
  if (!href.startsWith('/') && !/^https:\/\//i.test(href)) {
    throw bad(`${label} must start with “/” (site page) or “https://”`);
  }
  return href;
}

export const putHeroSlides = h(async (req, res) => {
  await connectDB();
  const b = req.body || {};
  if (!Array.isArray(b.slides) || b.slides.length !== 3) {
    throw bad('Exactly three hero slides are required');
  }
  const slides = b.slides.map((s, i) => {
    const lines = (Array.isArray(s.headlineLines) ? s.headlineLines : [s.headlineLines])
      .flatMap((l) => String(l ?? '').split('\n')).map((l) => cleanMax(l, 80)).filter(Boolean).slice(0, 3);
    if (!lines.length) throw bad(`Slide ${i + 1}: headline is required`);
    const image = cleanMax(s.image, 600);
    if (image && !image.startsWith('/') && !/^https:\/\//i.test(image)) {
      throw bad(`Slide ${i + 1}: image must be a site path (/images/…) or an https URL`);
    }
    return {
      title: cleanMax(s.name, 80) || HERO_SLIDE_DEFAULTS[i].name,
      eyebrow: cleanMax(s.eyebrow, 120),
      headlineLines: lines,
      copy: cleanMax(s.copy, 400),
      subtitle: cleanMax(s.copy, 400),
      image: image || HERO_SLIDE_DEFAULTS[i].image,
      imageAlt: cleanMax(s.imageAlt, 300),
      ctaLabel: cleanMax(s.ctaLabel, 60), ctaHref: cleanHref(s.ctaHref, `Slide ${i + 1} button link`),
      cta2Label: cleanMax(s.cta2Label, 60), cta2Href: cleanHref(s.cta2Href, `Slide ${i + 1} second button link`),
      placement: 'hero', sortOrder: i, active: s.visible !== false,
    };
  });
  if (!slides.some((s) => s.active)) {
    throw bad('At least one hero slide must stay visible on the homepage');
  }
  const existing = await Banner.find({ placement: 'hero' }).sort({ sortOrder: 1, createdAt: 1 });
  const saved = [];
  for (let i = 0; i < 3; i++) {
    if (existing[i]) {
      Object.assign(existing[i], slides[i]);
      await existing[i].save();
      saved.push(existing[i]);
    } else {
      saved.push(await Banner.create(slides[i]));
    }
  }
  let hiddenExtras = 0;
  for (const extra of existing.slice(3)) {
    if (extra.active) { extra.active = false; await extra.save(); hiddenExtras++; }
  }
  await logActivity(req.user, 'hero-slides-save', 'Banner', '',
    slides.map((s, i) => `${i + 1}:${s.active ? 'visible' : 'hidden'} ${s.title}`).join(' · '));
  return send(res, {
    slides: saved.map((doc, i) => slotOf(ser(doc), i)),
    message: `Hero slides saved — ${slides.filter((s) => s.active).length} visible on the homepage`
      + (hiddenExtras ? ` (${hiddenExtras} extra legacy hero banner(s) hidden)` : ''),
  });
});

/* ---------------- media ------------------------------------------------- */

const cloudinaryConfigured = () => !!(
  process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY
  && process.env.CLOUDINARY_API_SECRET);

export const listMedia = h(async (req, res) => {
  await connectDB();
  const { page, limit, q } = paging(req);
  // Next interpolates q unescaped here; escape it (same results for plain
  // text, no regex-injection 500s on queries like "[").
  const filter = q ? { $or: [{ url: { $regex: escRx(q), $options: 'i' } }, { alt: { $regex: escRx(q), $options: 'i' } }] } : {};
  const [rows, total] = await Promise.all([
    Media.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Media.countDocuments(filter),
  ]);
  return send(res, {
    rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)),
    cloudinaryConfigured: cloudinaryConfigured(),
  });
});

export const createMedia = h(async (req, res) => {
  await connectDB();
  const url = str(req.body?.url);
  if (!url || !/^https?:\/\//i.test(url)) throw bad('A valid http(s) image URL is required');
  const doc = await Media.create({ url, alt: str(req.body?.alt) || '', source: 'url', uploadedBy: req.user.email });
  await logActivity(req.user, 'create', 'Media', doc._id, url);
  return send(res, { media: ser(doc), message: 'Media added' }, 201);
});

export const getMedia = h(async (req, res) => {
  await connectDB();
  const doc = await Media.findById(req.params.id).lean();
  if (!doc) throw bad('Media not found', 404);
  return send(res, { media: ser(doc) });
});

export const patchMedia = h(async (req, res) => {
  await connectDB();
  const doc = await Media.findByIdAndUpdate(
    req.params.id, { alt: str(req.body?.alt) ?? '' }, { new: true },
  );
  if (!doc) throw bad('Media not found', 404);
  await logActivity(req.user, 'update', 'Media', req.params.id, 'alt text');
  return send(res, { media: ser(doc), message: 'Alt text saved' });
});

export const deleteMedia = h(async (req, res) => {
  await connectDB();
  const doc = await Media.findByIdAndDelete(req.params.id);
  if (!doc) throw bad('Media not found', 404);
  await logActivity(req.user, 'delete', 'Media', req.params.id, doc.url);
  return send(res, { deleted: true, message: 'Media deleted (hosted file, if any, is not removed)' });
});

/** Minimal single-file multipart/form-data reader (no multer dependency in
 *  the backend). Reads the raw stream — express.json() leaves multipart
 *  bodies untouched, so the stream is still available here. */
function readMultipart(req, maxBytes = 11 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const type = req.headers['content-type'] || '';
    const m = /boundary=(?:"([^"]+)"|([^;]+))/.exec(type);
    if (!m) return reject(bad('Expected a multipart/form-data upload'));
    const boundary = Buffer.from(`--${(m[1] || m[2]).trim()}`);
    const chunks = []; let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > maxBytes) { req.destroy(); reject(bad('File is larger than 10 MB')); return; }
      chunks.push(c);
    });
    req.on('error', reject);
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      const fields = {}; let file = null;
      let start = buf.indexOf(boundary);
      while (start !== -1) {
        const partStart = start + boundary.length;
        if (buf[partStart] === 45 && buf[partStart + 1] === 45) break; // "--" end
        const headerEnd = buf.indexOf('\r\n\r\n', partStart);
        if (headerEnd === -1) break;
        const headers = buf.slice(partStart, headerEnd).toString('utf8');
        const next = buf.indexOf(boundary, headerEnd + 4);
        if (next === -1) break;
        // Part body ends with CRLF before the next boundary.
        const body = buf.slice(headerEnd + 4, Math.max(headerEnd + 4, next - 2));
        const name = /name="([^"]+)"/.exec(headers)?.[1];
        const filename = /filename="([^"]*)"/.exec(headers)?.[1];
        if (name && filename) {
          file = {
            field: name, filename,
            contentType: /content-type:\s*([^\r\n]+)/i.exec(headers)?.[1]?.trim()
              || 'application/octet-stream',
            data: body,
          };
        } else if (name) fields[name] = body.toString('utf8');
        start = next;
      }
      resolve({ fields, file });
    });
  });
}

export const uploadMedia = h(async (req, res) => {
  await connectDB();
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    // Honest not-configured, same message/status as Next. Sent directly:
    // the core errorHandler masks >=500 messages, which would hide this.
    return res.status(501).json({
      error: 'File upload is not configured: set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET. You can still add media by URL.',
    });
  }
  const { fields, file } = await readMultipart(req);
  if (!file || !file.data.length) throw bad('Choose a file to upload');
  if (file.data.length > 10 * 1024 * 1024) throw bad('File is larger than 10 MB');
  // Signed Cloudinary upload over HTTPS (no cloudinary package needed):
  // signature = sha1("folder=aureve&timestamp=<ts>" + api_secret).
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto.createHash('sha1')
    .update(`folder=aureve&timestamp=${timestamp}${CLOUDINARY_API_SECRET}`).digest('hex');
  const form = new FormData();
  form.append('file', new Blob([file.data], { type: file.contentType }), file.filename || 'upload');
  form.append('folder', 'aureve');
  form.append('timestamp', String(timestamp));
  form.append('api_key', CLOUDINARY_API_KEY);
  form.append('signature', signature);
  const up = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUDINARY_CLOUD_NAME)}/image/upload`,
    { method: 'POST', body: form },
  );
  const result = await up.json().catch(() => ({}));
  if (!up.ok || !result.secure_url) {
    return res.status(502).json({
      error: `Cloudinary upload failed${result?.error?.message ? `: ${result.error.message}` : ''}`,
    });
  }
  const doc = await Media.create({
    url: result.secure_url, publicId: result.public_id, source: 'cloudinary',
    width: result.width, height: result.height,
    alt: String(fields.alt || ''), uploadedBy: req.user.email,
  });
  await logActivity(req.user, 'upload', 'Media', doc._id, result.public_id);
  return send(res, { media: ser(doc), message: 'Uploaded to Cloudinary' }, 201);
});

/* ---------------- newsletter -------------------------------------------- */

export const listNewsletter = h(async (req, res) => {
  await connectDB();
  const { page, limit, q, params } = paging(req);
  const filter = {};
  if (params.get('status')) filter.status = params.get('status');
  if (q) filter.email = { $regex: escRx(q), $options: 'i' };
  const [rows, total, subscribed] = await Promise.all([
    Newsletter.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Newsletter.countDocuments(filter),
    Newsletter.countDocuments({ status: 'subscribed' }),
  ]);
  return send(res, { rows: ser(rows), total, subscribed, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

export const createNewsletter = h(async (req, res) => {
  await connectDB();
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email address');
  const doc = await Newsletter.findOneAndUpdate(
    { email }, { status: 'subscribed' }, { upsert: true, new: true },
  );
  await logActivity(req.user, 'subscribe', 'Newsletter', doc._id, email);
  return send(res, { row: ser(doc), message: `${email} subscribed` }, 201);
});

export const getNewsletter = h(async (req, res) => {
  await connectDB();
  const doc = await Newsletter.findById(req.params.id).lean();
  if (!doc) throw bad('Subscriber not found', 404);
  return send(res, { row: ser(doc) });
});

export const patchNewsletter = h(async (req, res) => {
  await connectDB();
  const { status } = req.body || {};
  if (!['subscribed', 'unsubscribed'].includes(status)) throw bad('Invalid status');
  const doc = await Newsletter.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (!doc) throw bad('Subscriber not found', 404);
  await logActivity(req.user, `newsletter-${status}`, 'Newsletter', req.params.id, doc.email);
  return send(res, { row: ser(doc), message: `${doc.email} ${status}` });
});

export const deleteNewsletter = h(async (req, res) => {
  await connectDB();
  const doc = await Newsletter.findByIdAndDelete(req.params.id);
  if (!doc) throw bad('Subscriber not found', 404);
  await logActivity(req.user, 'delete', 'Newsletter', req.params.id, doc.email);
  return send(res, { deleted: true, message: 'Subscriber removed' });
});
