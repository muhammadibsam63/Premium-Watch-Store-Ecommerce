import { connectDB } from '@/lib/db';
import { Order } from '@/lib/models';
import { apiError, rateLimit } from '@/lib/auth';
export async function GET(req) {
  try {
    const sp = new URL(req.url).searchParams;
    const orderNumber = sp.get('orderNumber'); const email = sp.get('email');
    if (!orderNumber || !email) return Response.json({ error: 'Order number and email are required.' }, { status: 400 });
    if (!rateLimit(`track:${email}`, 20, 60000)) return Response.json({ error: 'Too many attempts.' }, { status: 429 });
    await connectDB();
    const order = await Order.findOne({ orderNumber: orderNumber.trim().toUpperCase(), 'customer.email': email.toLowerCase().trim() }).lean();
    if (!order) return Response.json({ error: 'No order found with that number and email.' }, { status: 404 });
    const { internalNotes, ...safe } = order;
    return Response.json({ order: JSON.parse(JSON.stringify(safe)) });
  } catch (e) { return apiError(e); }
}
