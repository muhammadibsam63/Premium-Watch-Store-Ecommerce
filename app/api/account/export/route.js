import { connectDB } from '@/lib/db';
import { Address, Notification, Review, WatchConfig, Wishlist, Product } from '@/lib/models';
import { requireUser, apiError } from '@/lib/auth';
import { ownOrders, ownTickets, prefsOf } from '@/components/account/accountLib.js';

// Download everything the account holds about the signed-in customer as JSON.
// Scoped strictly to the session user; no secrets or internal notes included.
export async function GET() {
  try {
    const user = await requireUser();
    await connectDB();
    const [orders, addresses, notifications, reviews, configs, tickets, wish] = await Promise.all([
      ownOrders(user._id),
      Address.find({ userId: user._id }).lean(),
      Notification.find({ userId: user._id }).sort({ createdAt: -1 }).limit(200).lean(),
      Review.find({ userId: user._id }).lean(),
      WatchConfig.find({ userId: user._id }).lean(),
      ownTickets(user),
      Wishlist.findOne({ userId: user._id }).lean(),
    ]);
    const wishProducts = wish?.productIds?.length
      ? await Product.find({ _id: { $in: wish.productIds } }).select('name slug price salePrice').lean()
      : [];
    const payload = {
      exportedAt: new Date().toISOString(),
      account: {
        name: user.name, firstName: user.firstName || '', lastName: user.lastName || '',
        displayName: user.displayName || '',
        dateOfBirth: user.dateOfBirth || null,
        email: user.email, phone: user.phone || '',
        emailVerified: !!user.emailVerified, memberSince: user.createdAt,
        settings: prefsOf(user),
      },
      orders: orders.map(({ internalNotes, ...o }) => o),
      addresses, notifications, reviews,
      watchConfigurations: configs,
      supportRequests: tickets,
      wishlist: wishProducts,
    };
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': 'attachment; filename="aureve-my-data.json"',
      },
    });
  } catch (e) { return apiError(e); }
}
