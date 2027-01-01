'use client';
import { useAdminPage, useAdminData, adminApi, AdminLoading, AdminError } from '../_guard';
import { DeniedPanel, PageHead } from '@/components/admin/ui';
import ApiDownloadLink from '@/components/ApiDownloadLink';

const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

/* Record counts: the Express /security endpoint returns session +
   integration flags; counts are read from each list endpoint's total
   (permission-gated ones the role cannot see are simply omitted). */
const COUNT_SOURCES = [
  ['User', '/api/admin/users?limit=1'],
  ['Product', '/api/admin/products?limit=1'],
  ['Order', '/api/admin/orders?limit=1'],
  ['Category', '/api/admin/categories?limit=1'],
  ['Collection', '/api/admin/collections?limit=1'],
  ['Coupon', '/api/admin/coupons?limit=1'],
  ['Review', '/api/admin/testimonials?limit=1'],
  ['BlogPost', '/api/admin/journal?limit=1'],
  ['Newsletter', '/api/admin/newsletter?limit=1'],
  ['ContactMessage', '/api/admin/support?limit=1'],
  ['ActivityLog', '/api/admin/logs?limit=1'],
];

export default function Page() {
  const { user, denied, loading } = useAdminPage('security');
  const { data, loading: dataLoading, error } = useAdminData(async () => {
    const [security, ...countResults] = await Promise.all([
      adminApi('/api/admin/security'),
      ...COUNT_SOURCES.map(([, path]) => adminApi(path).catch(() => null)),
    ]);
    const counts = {};
    COUNT_SOURCES.forEach(([name], i) => {
      const total = countResults[i]?.total;
      if (typeof total === 'number') counts[name] = total;
    });
    return { security, counts };
  }, [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="security" role={user.role} />;
  if (error) return <AdminError error={error} />;
  const { counts } = data;
  const session = data.security?.session || {};
  const flags = data.security?.integrations || {};
  const mongo = !!flags.mongo;

  const integrations = [
    ['MongoDB connection', mongo, mongo ? 'Connected' : 'Not connected'],
    ['MONGODB_URI configured', !!flags.mongoUriConfigured, flags.mongoUriConfigured ? 'Set (value hidden)' : 'Not set — local fallback database in use outside production'],
    ['Session secret', !!flags.sessionSecret, 'Required in production'],
    ['Email (Brevo / Resend)', !!flags.emailConfigured, flags.brevoEmail ? 'Brevo configured' : flags.resendEmail ? 'Resend configured' : 'Not configured — set BREVO_API_KEY; emails are logged as not_configured, never faked'],
    ['Cloudinary media upload', !!flags.cloudinary, 'URL-based media works without it'],
    ['Online payments', !!flags.onlinePayments, 'Cash on delivery works without it'],
    ['Google sign-in', !!flags.googleAuth, 'Email/password sign-in works without it'],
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
            Last login: {fmtDate(session.lastLoginAt)}<br />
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
          <ApiDownloadLink className="btn btn-gold" path="/api/admin/security/export" filename="aureve-backup.json">Download backup JSON</ApiDownloadLink>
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
