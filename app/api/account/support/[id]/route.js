import { connectDB } from '@/lib/db';
import { ContactMessage } from '@/lib/models';
import { requireUser, apiError, rateLimit } from '@/lib/auth';
import { ownTicket, ticketView } from '@/components/account/accountLib.js';

// One support ticket, ownership-enforced (404 for anyone else's ticket).
// POST appends a customer follow-up and re-opens the ticket for the atelier.
const notFound = () => Response.json({ error: 'Support request not found.' }, { status: 404 });

export async function GET(req, { params }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const ticket = await ownTicket(user, id);
    if (!ticket) return notFound();
    return Response.json({ ticket: ticketView(ticket) });
  } catch (e) { return apiError(e); }
}

export async function POST(req, { params }) {
  try {
    const user = await requireUser();
    if (!rateLimit(`acct-support-reply:${user._id}`, 20, 60000)) {
      return Response.json({ error: 'Too many messages. Please wait a minute.' }, { status: 429 });
    }
    const { id } = await params;
    const found = await ownTicket(user, id);
    if (!found) return notFound();
    const { message } = await req.json().catch(() => ({}));
    const clean = String(message || '').trim().slice(0, 5000);
    if (!clean) return Response.json({ error: 'Write a message first.' }, { status: 400 });
    await connectDB();
    const ticket = await ContactMessage.findById(id);
    if (!ticket) return notFound();
    // Claim legacy contact-form messages (verified-email match) on first reply.
    if (!ticket.userId) ticket.userId = user._id;
    if (!ticket.thread?.length && ticket.message) {
      ticket.thread = [{ author: 'customer', body: ticket.message, at: ticket.createdAt || new Date() }];
      if (ticket.reply) ticket.thread.push({ author: 'support', body: ticket.reply, at: ticket.updatedAt || new Date() });
    }
    ticket.thread.push({ author: 'customer', body: clean, at: new Date() });
    if (['replied', 'resolved', 'archived'].includes(ticket.status)) {
      ticket.status = ticket.assignedTo ? 'assigned' : 'new';
    }
    await ticket.save();
    return Response.json({ ticket: ticketView(JSON.parse(JSON.stringify(ticket))) });
  } catch (e) { return apiError(e); }
}
