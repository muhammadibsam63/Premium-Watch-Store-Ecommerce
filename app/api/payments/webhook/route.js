import crypto from 'crypto';
import { connectDB } from '@/lib/db';
import { Order, PaymentTx } from '@/lib/models';
// Online payment webhook: verifies HMAC signature when PAYMENT_WEBHOOK_SECRET is
// configured. Without provider credentials this endpoint refuses events — an
// order is NEVER marked paid from a frontend success message.
export async function POST(req) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret || !process.env.PAYMENT_PROVIDER_KEY) {
    return Response.json({ error: 'Online payment provider is not configured.' }, { status: 501 });
  }
  const raw = await req.text();
  const signature = req.headers.get('x-payment-signature') || '';
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  const ok = signature.length === expected.length && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  if (!ok) return Response.json({ error: 'Invalid signature.' }, { status: 401 });
  let event; try { event = JSON.parse(raw); } catch { return Response.json({ error: 'Invalid payload.' }, { status: 400 }); }
  await connectDB();
  const { orderNumber, status, providerRef, amount } = event;
  const order = await Order.findOne({ orderNumber });
  if (!order) return Response.json({ error: 'Order not found.' }, { status: 404 });
  if (order.paymentStatus === 'paid') return Response.json({ ok: true, duplicate: true });
  await PaymentTx.create({ orderId: order._id, orderNumber, provider: process.env.PAYMENT_PROVIDER || 'configured-provider', providerRef, amount: amount || order.total, status: status === 'paid' ? 'paid' : 'failed', raw: event });
  if (status === 'paid' && Number(amount) === order.total) {
    order.paymentStatus = 'paid';
    order.statusHistory.push({ status: order.status, note: 'Online payment verified via webhook', by: 'payment-webhook' });
    await order.save();
  }
  return Response.json({ ok: true });
}
