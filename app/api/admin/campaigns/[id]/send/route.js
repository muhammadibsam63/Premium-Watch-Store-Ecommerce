import { connectDB } from '@/lib/db';
import { Campaign, Newsletter, User } from '@/lib/models';
import { requireAdmin, logActivity, sendEmail, emailShell } from '@/lib/auth';
import { esc } from '@/lib/utils';
import { json, ser, handle, bad } from '../../../_helpers';

export async function POST(req, { params }) {
  try {
    const actor = await requireAdmin('marketing'); await connectDB();
    const { id } = await params;
    const campaign = await Campaign.findById(id);
    if (!campaign) throw bad('Campaign not found', 404);
    if (!campaign.subject || !campaign.body) throw bad('Campaign needs a subject and body before sending');
    let recipients = [];
    if (campaign.segment === 'customers') {
      recipients = (await User.find({ role: 'customer', status: 'active', marketingConsent: true }).select('email').lean()).map((u) => u.email);
    } else {
      recipients = (await Newsletter.find({ status: 'subscribed' }).select('email').lean()).map((n) => n.email);
    }
    recipients = [...new Set(recipients.filter(Boolean))];
    if (!recipients.length) throw bad('No subscribed recipients for this segment yet', 409);
    let sent = 0, notConfigured = 0, failed = 0;
    for (const to of recipients) {
      const r = await sendEmail({ to, template: 'campaign', subject: campaign.subject,
        html: emailShell(esc(campaign.subject), `<div>${esc(campaign.body).replace(/\n/g, '<br/>')}</div>`) });
      if (r.sent) sent++; else if (r.reason === 'not_configured') notConfigured++; else failed++;
    }
    campaign.sentCount = (campaign.sentCount || 0) + sent;
    campaign.sentAt = new Date();
    campaign.status = sent > 0 ? 'sent' : campaign.status;
    await campaign.save();
    await logActivity(actor, 'campaign-send', 'Campaign', id, `${sent}/${recipients.length} sent`);
    const message = notConfigured
      ? `Email is not configured (BREVO_API_KEY / RESEND_API_KEY missing) — 0 of ${recipients.length} emails sent. Attempts logged.`
      : `Campaign sent to ${sent} of ${recipients.length} recipients${failed ? ` (${failed} failed)` : ''}`;
    return json({ campaign: ser(campaign), sent, total: recipients.length, notConfigured, failed, message });
  } catch (e) { return handle(e); }
}
