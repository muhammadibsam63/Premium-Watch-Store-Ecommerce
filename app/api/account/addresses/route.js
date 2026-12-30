import { connectDB } from '@/lib/db';
import { Address } from '@/lib/models';
import { requireUser, apiError } from '@/lib/auth';
export async function GET() {
  try { const u = await requireUser(); await connectDB();
    const addresses = await Address.find({ userId: u._id }).sort({ isDefault: -1, createdAt: -1 }).lean();
    return Response.json({ addresses: JSON.parse(JSON.stringify(addresses)) });
  } catch (e) { return apiError(e); }
}
export async function POST(req) {
  try { const u = await requireUser(); const body = await req.json(); await connectDB();
    if (body.isDefault) await Address.updateMany({ userId: u._id }, { $set: { isDefault: false } });
    const a = await Address.create({ ...body, userId: u._id });
    return Response.json({ address: JSON.parse(JSON.stringify(a)) });
  } catch (e) { return apiError(e); }
}
export async function PATCH(req) {
  try { const u = await requireUser(); const { id, ...body } = await req.json(); await connectDB();
    if (body.isDefault) await Address.updateMany({ userId: u._id }, { $set: { isDefault: false } });
    const a = await Address.findOneAndUpdate({ _id: id, userId: u._id }, body, { new: true });
    if (!a) return Response.json({ error: 'Address not found.' }, { status: 404 });
    return Response.json({ address: JSON.parse(JSON.stringify(a)) });
  } catch (e) { return apiError(e); }
}
export async function DELETE(req) {
  try { const u = await requireUser(); const { id } = await req.json(); await connectDB();
    await Address.deleteOne({ _id: id, userId: u._id });
    return Response.json({ ok: true });
  } catch (e) { return apiError(e); }
}
