import { requireAdmin } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import mongoose from 'mongoose';
import { json, handle } from '../_helpers';

export async function GET() {
  try {
    const actor = await requireAdmin('security');
    let mongo = false;
    try { await connectDB(); mongo = mongoose.connection.readyState === 1; } catch { mongo = false; }
    return json({
      session: { name: actor.name, email: actor.email, role: actor.role, lastLoginAt: actor.lastLoginAt || null },
      integrations: {
        mongo,
        mongoUriConfigured: !!process.env.MONGODB_URI,
        brevoEmail: !!process.env.BREVO_API_KEY,
        resendEmail: !!process.env.RESEND_API_KEY,
        emailConfigured: !!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY),
        cloudinary: !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET),
        onlinePayments: !!(process.env.PAYMENT_PROVIDER_KEY || process.env.STRIPE_SECRET_KEY || process.env.PAYFAST_MERCHANT_ID),
        googleAuth: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
        sessionSecret: !!(process.env.SESSION_SECRET || process.env.AUTH_SECRET),
      },
    });
  } catch (e) { return handle(e); }
}
