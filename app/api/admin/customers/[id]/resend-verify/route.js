import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
import { requireAdmin, logActivity, apiError, mailerConfigured } from '@/lib/auth';
import { issueVerification, appUrlFrom } from '@/lib/verification';
import { requireUserAction } from '@/lib/userAdmin';
import { recordCustomerActivity } from '@/lib/customerActivity';

export async function POST(req, { params }) {
  try {
    const actor = await requireAdmin('customers');
    requireUserAction(actor, 'resend_verify');
    await connectDB();
    const { id } = await params;
    const user = await User.findById(id);
    if (!user) return Response.json({ error: 'Customer not found' }, { status: 404 });
    if (user.role !== 'customer' || (user.status || 'active') === 'deleted') {
      return Response.json({ error: 'Verification codes can only be resent to customer accounts' }, { status: 409 });
    }
    if (user.emailVerified) return Response.json({ ok: true, alreadyVerified: true, message: 'This customer is already verified.', emailConfigured: mailerConfigured() });
    const mail = await issueVerification(user, appUrlFrom(req));
    if (mail.reason === 'cooldown') {
      return Response.json({ error: `A code was sent recently. Please wait ${mail.retryAfter} seconds before resending.`, code: 'COOLDOWN', retryAfter: mail.retryAfter }, { status: 429 });
    }
    if (!mail.sent) {
      // Honest failure: issueVerification restored the previous code, so
      // the customer can still use it. Surface the reason as an error so
      // the admin UI toasts it instead of claiming success.
      await logActivity(actor, 'customer-resend-verification-failed', 'User', id,
        `${user.email} (${mail.reason || 'delivery failed'})`);
      const notConfigured = mail.reason === 'not_configured' || !mailerConfigured();
      return Response.json({
        ok: false, emailConfigured: mailerConfigured(), reason: mail.reason || 'failed',
        error: notConfigured
          ? 'Email delivery is not configured, so no verification code was sent. The previous code (if any) is still valid.'
          : `Verification email could not be delivered (${mail.reason || 'delivery failed'}). The previous code (if any) is still valid — try again shortly.`,
      }, { status: notConfigured ? 503 : 502 });
    }
    await logActivity(actor, 'customer-resend-verification', 'User', id, user.email);
    await recordCustomerActivity({ event: 'verification_resent', user, actor, req });
    return Response.json({
      ok: true, emailConfigured: true,
      message: `Verification code sent to ${user.email}.`,
    });
  } catch (e) { return apiError(e); }
}
