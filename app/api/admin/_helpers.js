import { connectDB } from '@/lib/db';
import { requireAdmin, apiError, logActivity } from '@/lib/auth';

export const json = (data, status = 200) => Response.json({ data }, { status });
export const bad = (message, status = 400) => Object.assign(new Error(message), { status });

export async function body(req) {
  try { return (await req.json()) || {}; } catch { return {}; }
}
export function paging(req) {
  const u = new URL(req.url);
  const page = Math.max(1, parseInt(u.searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(u.searchParams.get('limit') || '20', 10) || 20));
  return { page, limit, q: (u.searchParams.get('q') || '').trim(), params: u.searchParams };
}
export const ser = (d) => JSON.parse(JSON.stringify(d));

/** Translate mongoose duplicate-key errors into clear 409s. */
export function friendly(e) {
  if (e?.code === 11000) {
    const field = Object.keys(e.keyPattern || e.keyValue || {})[0] || 'value';
    return bad(`That ${field} is already in use. Choose a different ${field}.`, 409);
  }
  if (e?.name === 'ValidationError') return bad(Object.values(e.errors)[0]?.message || 'Validation failed');
  if (e?.name === 'CastError') return bad('Invalid id', 400);
  return e;
}
export const handle = (e) => apiError(friendly(e));

export const str = (v, max = 2000) => (v == null ? undefined : String(v).trim().slice(0, max));
export const num = (v) => (v === '' || v == null ? undefined : Number(v));
export const bool = (v) => (v == null ? undefined : !!v);
export const dateOrUndef = (v) => (v ? new Date(v) : undefined);
export const strArr = (v) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean)
  : typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter(Boolean) : undefined);
/** Drop undefined keys so PATCH doesn't blank fields. */
export const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/**
 * Generic list+create / item handlers.
 * cfg: { Model, perm, entity, clean(body, existing?), validate(data, existing?), sort, searchFields, filter(params)->obj }
 */
export function listCreate(cfg) {
  return {
    async GET(req) {
      try {
        await requireAdmin(cfg.perm); await connectDB();
        const { page, limit, q, params } = paging(req);
        const filter = { ...(cfg.filter ? cfg.filter(params) : {}) };
        if (q && cfg.searchFields?.length) {
          filter.$or = cfg.searchFields.map((f) => ({ [f]: { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }));
        }
        const [rows, total] = await Promise.all([
          cfg.Model.find(filter).sort(cfg.sort || { createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
          cfg.Model.countDocuments(filter),
        ]);
        return json({ rows: ser(rows), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
      } catch (e) { return handle(e); }
    },
    async POST(req) {
      try {
        const actor = await requireAdmin(cfg.perm); await connectDB();
        const data = compact(cfg.clean(await body(req)));
        if (cfg.validate) cfg.validate(data);
        const doc = await cfg.Model.create(data);
        await logActivity(actor, 'create', cfg.entity, doc._id, data.name || data.title || data.code || data.email || '');
        return json(ser(doc), 201);
      } catch (e) { return handle(e); }
    },
  };
}

export function itemCrud(cfg) {
  return {
    async GET(req, { params }) {
      try {
        await requireAdmin(cfg.perm); await connectDB();
        const { id } = await params;
        const doc = await cfg.Model.findById(id).lean();
        if (!doc) throw bad(`${cfg.entity} not found`, 404);
        return json(ser(doc));
      } catch (e) { return handle(e); }
    },
    async PATCH(req, { params }) {
      try {
        const actor = await requireAdmin(cfg.perm); await connectDB();
        const { id } = await params;
        const existing = await cfg.Model.findById(id);
        if (!existing) throw bad(`${cfg.entity} not found`, 404);
        const data = compact(cfg.clean(await body(req), existing));
        if (cfg.validate) cfg.validate({ ...existing.toObject(), ...data }, existing);
        Object.assign(existing, data);
        await existing.save();
        await logActivity(actor, 'update', cfg.entity, id, Object.keys(data).join(', '));
        return json(ser(existing));
      } catch (e) { return handle(e); }
    },
    async DELETE(req, { params }) {
      try {
        const actor = await requireAdmin(cfg.perm); await connectDB();
        const { id } = await params;
        const doc = await cfg.Model.findByIdAndDelete(id);
        if (!doc) throw bad(`${cfg.entity} not found`, 404);
        await logActivity(actor, 'delete', cfg.entity, id, doc.name || doc.title || doc.code || '');
        return json({ deleted: true, id });
      } catch (e) { return handle(e); }
    },
  };
}
