import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
import { requireUser, apiError } from '@/lib/auth';
import { prefsOf } from '@/components/account/accountLib.js';

const LANGUAGES = ['en', 'ur'];
const CURRENCIES = ['PKR'];

// Account settings: notification preferences, marketing consent and account
// preferences, persisted on the user record. The marketing toggle mirrors
// marketingConsent, which is what campaign sends actually check.
export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({ settings: prefsOf(user) });
  } catch (e) { return apiError(e); }
}

export async function PATCH(req) {
  try {
    const user = await requireUser();
    const body = await req.json().catch(() => ({}));
    const current = prefsOf(user);
    const n = body.notifications || {};
    const bool = (v, fallback) => (typeof v === 'boolean' ? v : fallback);
    const marketing = bool(n.marketingEmails, bool(body.marketingConsent, current.marketingConsent));
    const preferences = {
      notifications: {
        orderUpdates: bool(n.orderUpdates, current.notifications.orderUpdates),
        shippingUpdates: bool(n.shippingUpdates, current.notifications.shippingUpdates),
        paymentAlerts: bool(n.paymentAlerts, current.notifications.paymentAlerts),
        accountAlerts: bool(n.accountAlerts, current.notifications.accountAlerts),
        marketingEmails: marketing,
      },
      language: LANGUAGES.includes(body.language) ? body.language : current.language,
      currency: CURRENCIES.includes(body.currency) ? body.currency : current.currency,
    };
    await connectDB();
    const updated = await User.findByIdAndUpdate(
      user._id,
      { preferences, marketingConsent: marketing },
      { new: true },
    ).lean();
    return Response.json({ settings: prefsOf(updated) });
  } catch (e) { return apiError(e); }
}
