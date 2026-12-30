import { connectDB } from '@/lib/db';
import { Newsletter } from '@/lib/models';
import { randomToken, apiError } from '@/lib/auth';
import { validateEmailAddress } from '@/lib/emailValidation';
export async function POST(req) {
  try {
    const { email } = await req.json();
    const check = await validateEmailAddress(email);
    if (!check.ok) {
      return Response.json(
        { error: check.error, code: check.code, field: 'email', ...(check.suggestion ? { suggestion: check.suggestion } : {}) },
        { status: 400 },
      );
    }
    await connectDB();
    await Newsletter.updateOne({ email: check.email },
      { $set: { status: 'subscribed' }, $setOnInsert: { unsubscribeToken: randomToken() } }, { upsert: true });
    return Response.json({ ok: true });
  } catch (e) { return apiError(e); }
}
export async function GET(req) {
  try {
    const token = new URL(req.url).searchParams.get('unsubscribe');
    if (!token) return Response.json({ error: 'Missing token' }, { status: 400 });
    await connectDB();
    await Newsletter.updateOne({ unsubscribeToken: token }, { $set: { status: 'unsubscribed' } });
    return new Response('You have been unsubscribed from the AUREVÉ list.', { headers: { 'Content-Type': 'text/plain' } });
  } catch (e) { return apiError(e); }
}
