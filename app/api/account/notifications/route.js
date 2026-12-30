import { connectDB } from '@/lib/db';
import { Notification } from '@/lib/models';
import { requireUser, apiError } from '@/lib/auth';
export async function GET() {
  try { const u = await requireUser(); await connectDB();
    const notifications = await Notification.find({ userId: u._id }).sort({ createdAt: -1 }).limit(50).lean();
    return Response.json({ notifications: JSON.parse(JSON.stringify(notifications)) });
  } catch (e) { return apiError(e); }
}
export async function POST(req) {
  try { const u = await requireUser(); const { id } = await req.json().catch(() => ({})); await connectDB();
    if (id) await Notification.updateOne({ _id: id, userId: u._id }, { $set: { read: true } });
    else await Notification.updateMany({ userId: u._id }, { $set: { read: true } });
    return Response.json({ ok: true });
  } catch (e) { return apiError(e); }
}
