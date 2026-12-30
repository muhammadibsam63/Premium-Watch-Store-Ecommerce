import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { WatchConfig } from '@/lib/models';
import { requireUser, apiError } from '@/lib/auth';
import { getOrCreateCart, customPrice } from '@/lib/commerce';
import { watchConfigs } from '@/components/account/accountLib.js';

// One saved configuration, ownership-enforced: another customer's config id
// answers 404 for read, rename, add-to-cart and delete alike.
async function ownConfig(userId, id) {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  return WatchConfig.findOne({ _id: id, userId });
}
const notFound = () => Response.json({ error: 'Saved configuration not found.' }, { status: 404 });

export async function GET(req, { params }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const config = await ownConfig(user._id, id);
    if (!config) return notFound();
    const shaped = (await watchConfigs(user._id)).find((c) => String(c._id) === String(id));
    return Response.json({ config: shaped });
  } catch (e) { return apiError(e); }
}

export async function PATCH(req, { params }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const config = await ownConfig(user._id, id);
    if (!config) return notFound();
    const { name } = await req.json().catch(() => ({}));
    const clean = String(name || '').trim().slice(0, 80);
    if (!clean) return Response.json({ error: 'Give your configuration a name.' }, { status: 400 });
    config.name = clean;
    await config.save();
    return Response.json({ ok: true, name: clean });
  } catch (e) { return apiError(e); }
}

export async function POST(req, { params }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const config = await ownConfig(user._id, id);
    if (!config) return notFound();
    const body = await req.json().catch(() => ({}));
    if (body.action !== 'addToCart') return Response.json({ error: 'Unknown action.' }, { status: 400 });
    const qty = Math.max(1, Math.min(10, body.qty || 1));
    const unitPrice = await customPrice(config.selections || {});
    const cart = await getOrCreateCart(user, null);
    cart.items.push({
      name: config.name || 'Custom AUREVÉ Watch', image: '', unitPrice, qty,
      customConfig: config.selections || {},
    });
    await cart.save();
    const count = cart.items.filter((i) => !i.savedForLater).reduce((s, i) => s + (i.qty || 0), 0);
    return Response.json({ ok: true, cartCount: count, unitPrice });
  } catch (e) { return apiError(e); }
}

export async function DELETE(req, { params }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return notFound();
    await connectDB();
    const r = await WatchConfig.deleteOne({ _id: id, userId: user._id });
    if (!r.deletedCount) return notFound();
    return Response.json({ ok: true });
  } catch (e) { return apiError(e); }
}
