import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { Address } from '@/lib/models';
import { requireUser, apiError } from '@/lib/auth';

/* Saved addresses — strictly the signed-in customer's own records.
 * Fields are whitelisted (never mass-assigned, so a client cannot set
 * userId/_id or reassign an address). `type` ('shipping' | 'billing') and
 * `area` are additive fields: lib/models.js (not owned here) has no such
 * paths yet, so they are written via the raw collection and read with
 * lean(). Legacy addresses without a type count as shipping. The default
 * flag is per type: one default shipping + one default billing address. */

const TYPES = ['shipping', 'billing'];
const PROVINCES = ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan',
  'Islamabad Capital Territory', 'Gilgit-Baltistan', 'Azad Jammu & Kashmir'];
const clean = (v, max = 120) => String(v ?? '').trim().slice(0, max);
const typeOf = (a) => (TYPES.includes(a?.type) ? a.type : 'shipping');

function validate(body, { partial = false } = {}) {
  const out = {}; const extra = {};
  const need = (key, label, max = 120) => {
    if (typeof body[key] !== 'string') {
      if (!partial) return `${label} is required.`;
      return null;
    }
    const v = clean(body[key], max);
    if (!v) return `${label} is required.`;
    out[key] = v;
    return null;
  };
  for (const [key, label, max] of [
    ['fullName', 'Full name', 80], ['line1', 'Street address', 200],
    ['city', 'City', 60], ['province', 'Province', 60],
  ]) {
    const err = need(key, label, max);
    if (err) return { error: err, field: key };
  }
  if (out.province && !PROVINCES.includes(out.province)) {
    return { error: 'Select a valid province.', field: 'province' };
  }
  if (typeof body.label === 'string') out.label = clean(body.label, 40) || 'Home';
  if (typeof body.line2 === 'string') out.line2 = clean(body.line2, 200);
  if (typeof body.postalCode === 'string') {
    const pc = clean(body.postalCode, 12);
    if (pc && !/^[A-Za-z0-9 -]{3,12}$/.test(pc)) return { error: 'Enter a valid postal code.', field: 'postalCode' };
    out.postalCode = pc;
  }
  if (typeof body.phone === 'string') {
    const phone = clean(body.phone, 30);
    if (phone && !/^\+?[\d\s()-]{7,20}$/.test(phone)) return { error: 'Enter a valid phone number.', field: 'phone' };
    out.phone = phone;
  } else if (!partial) out.phone = '';
  if (typeof body.country === 'string') out.country = clean(body.country, 60) || 'Pakistan';
  if (typeof body.isDefault === 'boolean') out.isDefault = body.isDefault;
  if (typeof body.type === 'string') {
    if (!TYPES.includes(body.type)) return { error: 'Address type must be shipping or billing.', field: 'type' };
    extra.type = body.type;
  } else if (!partial) extra.type = 'shipping';
  if (typeof body.area === 'string') extra.area = clean(body.area, 80);
  else if (!partial) extra.area = '';
  return { out, extra };
}

async function clearDefaults(userId, type, exceptId) {
  const mine = await Address.find({ userId }).select('_id').lean();
  const ids = mine.map((a) => a._id);
  if (!ids.length) return;
  const full = await Address.find({ _id: { $in: ids } }).lean();
  const targets = full
    .filter((a) => a.isDefault && typeOf(a) === type && String(a._id) !== String(exceptId || ''))
    .map((a) => a._id);
  if (targets.length) await Address.updateMany({ _id: { $in: targets }, userId }, { $set: { isDefault: false } });
}

const view = (a) => JSON.parse(JSON.stringify({ ...a, type: typeOf(a), area: a.area || '' }));

export async function GET() {
  try {
    const u = await requireUser(); await connectDB();
    const addresses = await Address.find({ userId: u._id }).sort({ isDefault: -1, createdAt: -1 }).lean();
    return Response.json({ addresses: addresses.map(view) });
  } catch (e) { return apiError(e); }
}

export async function POST(req) {
  try {
    const u = await requireUser();
    const body = await req.json().catch(() => ({}));
    const { out, extra, error, field } = validate(body);
    if (error) return Response.json({ error, field }, { status: 400 });
    await connectDB();
    const count = await Address.countDocuments({ userId: u._id });
    if (count >= 20) return Response.json({ error: 'You can save up to 20 addresses. Delete one to add another.' }, { status: 400 });
    const isDefault = out.isDefault === true || count === 0;
    const a = await Address.create({ ...out, isDefault, userId: u._id });
    await Address.collection.updateOne(
      { _id: a._id }, { $set: { type: extra.type, area: extra.area } },
    );
    if (isDefault) await clearDefaults(u._id, extra.type, a._id);
    const saved = await Address.findById(a._id).lean();
    return Response.json({ address: view(saved) }, { status: 201 });
  } catch (e) { return apiError(e); }
}

export async function PATCH(req) {
  try {
    const u = await requireUser();
    const body = await req.json().catch(() => ({}));
    const { id } = body;
    if (!mongoose.isValidObjectId(id)) return Response.json({ error: 'Address not found.' }, { status: 404 });
    const { out, extra, error, field } = validate(body, { partial: true });
    if (error) return Response.json({ error, field }, { status: 400 });
    await connectDB();
    const existing = await Address.findOne({ _id: id, userId: u._id }).lean();
    if (!existing) return Response.json({ error: 'Address not found.' }, { status: 404 });
    const type = extra.type || typeOf(existing);
    if (Object.keys(out).length) {
      await Address.updateOne({ _id: id, userId: u._id }, { $set: out });
    }
    if (Object.keys(extra).length) {
      await Address.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(String(id)) },
        { $set: { ...extra, updatedAt: new Date() } },
      );
    }
    if (out.isDefault === true) await clearDefaults(u._id, type, id);
    const saved = await Address.findOne({ _id: id, userId: u._id }).lean();
    return Response.json({ address: view(saved) });
  } catch (e) { return apiError(e); }
}

export async function DELETE(req) {
  try {
    const u = await requireUser();
    const body = await req.json().catch(() => ({}));
    const id = body.id || new URL(req.url).searchParams.get('id');
    if (!mongoose.isValidObjectId(id)) return Response.json({ error: 'Address not found.' }, { status: 404 });
    await connectDB();
    const existing = await Address.findOne({ _id: id, userId: u._id }).lean();
    if (!existing) return Response.json({ error: 'Address not found.' }, { status: 404 });
    await Address.deleteOne({ _id: id, userId: u._id });
    // Promote the newest remaining address of the same type to default.
    if (existing.isDefault) {
      const rest = await Address.find({ userId: u._id }).sort({ createdAt: -1 }).lean();
      const next = rest.find((a) => typeOf(a) === typeOf(existing));
      if (next) await Address.updateOne({ _id: next._id, userId: u._id }, { $set: { isDefault: true } });
    }
    return Response.json({ ok: true });
  } catch (e) { return apiError(e); }
}
