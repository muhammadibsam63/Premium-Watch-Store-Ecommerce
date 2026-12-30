import { connectDB } from '@/lib/db';
import { ContactMessage } from '@/lib/models';
import { rateLimit, apiError } from '@/lib/auth';
export async function POST(req) {
  try {
    const { name, email, phone, subject, message, orderNumber } = await req.json();
    if (!name || !email || !message) return Response.json({ error: 'Name, email and message are required.' }, { status: 400 });
    if (!rateLimit(`contact:${email}`, 5, 60000)) return Response.json({ error: 'Too many messages. Please wait a minute.' }, { status: 429 });
    await connectDB();
    await ContactMessage.create({ name, email, phone, subject, message, orderNumber });
    return Response.json({ ok: true });
  } catch (e) { return apiError(e); }
}
