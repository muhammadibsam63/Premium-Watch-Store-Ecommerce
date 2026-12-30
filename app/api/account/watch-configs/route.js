import { connectDB } from '@/lib/db';
import { WatchConfig } from '@/lib/models';
import { requireUser, apiError } from '@/lib/auth';
import { watchConfigs } from '@/components/account/accountLib.js';

// My Watch Studio — saved Build Your Watch configurations owned by the user.
// GET  — list own configurations with labels + live price.
// POST — { action: 'claim', guestId }: attach configurations saved as a guest
//        in this browser (random guest UUID, unowned) to the account.
export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({ configs: await watchConfigs(user._id) });
  } catch (e) { return apiError(e); }
}

export async function POST(req) {
  try {
    const user = await requireUser();
    const body = await req.json().catch(() => ({}));
    if (body.action !== 'claim') return Response.json({ error: 'Unknown action.' }, { status: 400 });
    const guestId = String(body.guestId || '').trim();
    if (!guestId || guestId.length > 80) return Response.json({ configs: await watchConfigs(user._id), claimed: 0 });
    await connectDB();
    const r = await WatchConfig.updateMany(
      { guestId, $or: [{ userId: { $exists: false } }, { userId: null }] },
      { $set: { userId: user._id } },
    );
    return Response.json({ configs: await watchConfigs(user._id), claimed: r.modifiedCount || 0 });
  } catch (e) { return apiError(e); }
}
