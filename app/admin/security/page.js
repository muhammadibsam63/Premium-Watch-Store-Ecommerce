import mongoose from 'mongoose';
import { adminPage } from '../_guard';
import { DeniedPanel, PageHead } from '@/components/admin/ui';
import { connectDB } from '@/lib/db';
import * as M from '@/lib/models';

export const dynamic = 'force-dynamic';
const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

export default async function Page() {
  const { user, denied } = await adminPage('security');
  if (denied) return <DeniedPanel perm="security" role={user.role} />;
  let mongo = false;
  const counts = {};
  try {
    await connectDB();
    mongo = mongoose.connection.readyState === 1;
    for (const name of ['User', 'Product', 'Order', 'Category', 'Collection', 'Coupon', 'Review', 'BlogPost', 'Newsletter', 'ContactMessage', 'ActivityLog']) {
      counts[name] = await M[name].countDocuments();
    }
  } catch { mongo = false; }

  const integrations = [
    ['MongoDB connection', mongo, mongo ? 'Connected' : 'Not connected'],
    ['MONGODB_URI configured', !!process.env.MONGODB_URI, process.env.MONGODB_URI ? 'Set (value hidden)' : 'Not set — local fallback database in use outside production'],
    ['Session secret', !!(process.env.SESSION_SECRET || process.env.AUTH_SECRET), 'Required in production'],
    ['Email (Brevo / Resend)', !!(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY), process.env.BREVO_API_KEY ? 'Brevo configured' : process.env.RESEND_API_KEY ? 'Resend configured' : 'Not configured — set BREVO_API_KEY; emails are logged as not_configured, never faked'],
    ['Cloudinary media upload', !!(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET), 'URL-based media works without it'],
    ['Online payments', !!(process.env.PAYMENT_PROVIDER_KEY || process.env.STRIPE_SECRET_KEY || process.env.PAYFAST_MERCHANT_ID), 'Cash on delivery works without it'],
    ['Google sign-in', !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET), 'Email/password sign-in works without it'],
  ];

  return (
    <div>
      <PageHead eyebrow="System" title="Admin Profile" sub="Session, integration status (booleans only — secret values are never shown) and data backup." />
      <div className="grid-2" style={{ alignItems: 'start', marginBottom: 18 }}>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Your session</h3>
          <p style={{ lineHeight: 2, margin: 0 }}>
            Signed in as <strong>{user.name}</strong> ({user.email})<br />
            Role: <span className="badge badge-gold">{user.role.replace(/_/g, ' ')}</span><br />
            Last login: {fmtDate(user.lastLoginAt)}<br />
            Account status: {user.status}
          </p>
          <p className="muted" style={{ fontSize: 13 }}>
            Sessions use a signed, httpOnly cookie. Suspended accounts are rejected on every request.
            Every admin mutation is written to the activity log.
          </p>
        </section>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Backup export</h3>
          <p className="muted">
            Download a JSON export of business data (catalogue, orders, coupons, content, settings and more).
            User password hashes, carts, wishlists and raw analytics are counted but deliberately not included.
          </p>
          {Object.keys(counts).length > 0 && (
            <p className="muted" style={{ fontSize: 13 }}>
              Current records: {Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(' · ')}
            </p>
          )}
          <a className="btn btn-gold" href="/api/admin/security/export">Download backup JSON</a>
        </section>
      </div>
      <section className="card">
        <h3 style={{ marginTop: 0 }}>Integrations</h3>
        <div className="table-wrap"><table className="tbl">
          <thead><tr><th>Integration</th><th>Status</th><th>Note</th></tr></thead>
          <tbody>
            {integrations.map(([name, ok, note]) => (
              <tr key={name}>
                <td>{name}</td>
                <td>{ok ? <span className="badge badge-green">configured</span> : <span className="badge badge-gold">not configured</span>}</td>
                <td className="muted">{note}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
    </div>
  );
}
