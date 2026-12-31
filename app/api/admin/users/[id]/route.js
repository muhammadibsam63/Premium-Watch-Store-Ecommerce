import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { User, Order, Address, Wishlist, Product, PaymentTx, CustomerActivity } from '@/lib/models';
import { requireAdmin } from '@/lib/auth';
import { canUserAction } from '@/lib/utils';
import { safeUser, editUser, bad } from '@/lib/userAdmin';
import { json, body, ser, handle } from '../../_helpers';

// User detail: real records only — profile, orders, payments, addresses,
// wishlist, login/account activity timeline, admin notes, security state.
export async function GET(req, { params }) {
  try {
    const actor = await requireAdmin('users'); await connectDB();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) throw bad('Invalid user id', 400);
    const user = await User.findById(id).lean();
    if (!user) throw bad('User not found', 404);
    if (user.role !== 'customer') throw bad('Staff accounts are managed under Admin Users', 409);
    const [orders, addresses, wishlist, activity] = await Promise.all([
      Order.find({ userId: id }).sort({ createdAt: -1 }).limit(100).lean(),
      Address.find({ userId: id }).sort({ isDefault: -1, createdAt: -1 }).lean(),
      Wishlist.findOne({ userId: id }).lean(),
      CustomerActivity.find({ userId: id }).sort({ createdAt: -1 }).limit(100).lean(),
    ]);
    const orderIds = orders.map((o) => o._id);
    const [payments, wishProducts] = await Promise.all([
      orderIds.length
        ? PaymentTx.find({ orderId: { $in: orderIds } }).sort({ createdAt: -1 }).lean()
        : [],
      wishlist?.productIds?.length
        ? Product.find({ _id: { $in: wishlist.productIds } }).select('name slug price salePrice images').lean()
        : [],
    ]);
    const spentOrders = orders.filter((o) => !['cancelled', 'refunded'].includes(o.status));
    const totalSpent = spentOrders.reduce((s, o) => s + (o.total || 0), 0);
    return json({
      user: ser(safeUser(user)),
      orders: ser(orders),
      // Payment history: gateway transactions when present, plus each
      // order's own payment method/status (COD state is real data too).
      payments: ser(payments),
      orderPayments: ser(orders.map((o) => ({
        orderId: o._id, orderNumber: o.orderNumber, method: o.paymentMethod,
        status: o.paymentStatus, total: o.total, createdAt: o.createdAt,
      }))),
      addresses: ser(addresses),
      wishlist: ser(wishProducts),
      activity: ser(activity),
      stats: {
        orderCount: orders.length, totalSpent,
        averageOrder: spentOrders.length ? Math.round(totalSpent / spentOrders.length) : 0,
        lastOrderAt: orders[0]?.createdAt || null,
      },
      capabilities: {
        edit: canUserAction(actor.role, 'edit'), note: canUserAction(actor.role, 'note'),
        suspend: canUserAction(actor.role, 'suspend'), reactivate: canUserAction(actor.role, 'reactivate'),
        delete: canUserAction(actor.role, 'delete'), markVerified: canUserAction(actor.role, 'mark_verified'),
        resendVerify: canUserAction(actor.role, 'resend_verify'),
      },
    });
  } catch (e) { return handle(e); }
}

export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('users'); await connectDB();
    const { id } = await params;
    const result = await editUser(actor, id, { fields: await body(req), req });
    return json({ user: ser(result.user), message: result.message });
  } catch (e) { return handle(e); }
}
