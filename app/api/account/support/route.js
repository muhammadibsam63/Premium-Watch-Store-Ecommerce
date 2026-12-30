import { connectDB } from '@/lib/db';
import { ContactMessage, Order } from '@/lib/models';
import { requireUser, apiError, rateLimit } from '@/lib/auth';
import { ownTickets, ticketView, SUPPORT_CATEGORIES } from '@/components/account/accountLib.js';

// Support Center tickets (ContactMessage, the same inbox the admin Support
// desk works). GET lists only the signed-in customer's tickets; POST opens a
// new one stamped with their userId.
export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({ tickets: await ownTickets(user), categories: SUPPORT_CATEGORIES });
  } catch (e) { return apiError(e); }
}

export async function POST(req) {
  try {
    const user = await requireUser();
    if (!rateLimit(`acct-support:${user._id}`, 10, 60000)) {
      return Response.json({ error: 'Too many messages. Please wait a minute.' }, { status: 429 });
    }
    const body = await req.json().catch(() => ({}));
    const subject = String(body.subject || '').trim().slice(0, 160);
    const message = String(body.message || '').trim().slice(0, 5000);
    const category = SUPPORT_CATEGORIES.includes(body.category) ? body.category : 'Other';
    const orderNumber = String(body.orderNumber || '').trim().toUpperCase().slice(0, 40);
    if (!subject) return Response.json({ error: 'Add a subject so the atelier can route your request.' }, { status: 400 });
    if (message.length < 10) return Response.json({ error: 'Please describe your request in a little more detail (at least 10 characters).' }, { status: 400 });
    await connectDB();
    if (orderNumber) {
      // Only attach orders that are actually theirs (account or checkout email).
      const owned = await Order.exists({
        orderNumber,
        $or: [{ userId: user._id }, { 'customer.email': String(user.email).toLowerCase() }],
      });
      if (!owned) return Response.json({ error: 'That order number is not on your account. Check it, or leave the field empty.' }, { status: 400 });
    }
    const ticket = await ContactMessage.create({
      name: user.name, email: String(user.email).toLowerCase(), phone: user.phone || '',
      subject, message, category, orderNumber: orderNumber || undefined,
      userId: user._id, status: 'new',
      thread: [{ author: 'customer', body: message, at: new Date() }],
    });
    return Response.json({ ticket: ticketView(JSON.parse(JSON.stringify(ticket))) });
  } catch (e) { return apiError(e); }
}
