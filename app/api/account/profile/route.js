import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
import { requireUser, publicUser, apiError } from '@/lib/auth';

// Partial profile update for the signed-in customer. Only fields actually
// sent are changed (the previous version wiped phone/marketingConsent when
// they were omitted). avatarUrl accepts an https image URL or '' to clear;
// direct upload needs Cloudinary, which the profile page reports honestly.
export async function PATCH(req) {
  try {
    const me = await requireUser();
    const body = await req.json().catch(() => ({}));
    const update = {};
    if (typeof body.name === 'string') {
      const name = body.name.trim().slice(0, 80);
      if (name.length < 2) return Response.json({ error: 'Enter your full name.' }, { status: 400 });
      update.name = name;
    }
    if (typeof body.phone === 'string') update.phone = body.phone.trim().slice(0, 30);
    if (typeof body.marketingConsent === 'boolean') {
      update.marketingConsent = body.marketingConsent;
      update['preferences.notifications.marketingEmails'] = body.marketingConsent;
    }
    if (typeof body.avatarUrl === 'string') {
      const url = body.avatarUrl.trim().slice(0, 600);
      if (url && !/^https:\/\/[^\s]+$/i.test(url)) {
        return Response.json({ error: 'Profile picture must be an https image URL.' }, { status: 400 });
      }
      update.avatarUrl = url;
    }
    if (!Object.keys(update).length) return Response.json({ error: 'Nothing to update.' }, { status: 400 });
    await connectDB();
    const u = await User.findByIdAndUpdate(me._id, update, { new: true }).lean();
    return Response.json({ user: { ...publicUser(u), avatarUrl: u.avatarUrl || '' } });
  } catch (e) { return apiError(e); }
}
