import Link from 'next/link';
import { adminPage, ser } from '../_guard';
import { Badge, DeniedPanel, Empty, PageHead } from '@/components/admin/ui';
import { connectDB } from '@/lib/db';
import { User, ActivityLog } from '@/lib/models';
import { ROLE_LABELS, STAFF_ROLES } from '@/lib/utils';
export const dynamic = 'force-dynamic';
const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

/* Admin Management: who holds administrative access right now, and what
   admins have done recently. Creating/suspending people lives in Staff
   Management; permission sets live in Roles & Permissions. */
export default async function Page() {
  const { user, denied } = await adminPage('staff');
  if (denied) return <DeniedPanel perm="staff" role={user.role} />;
  await connectDB();
  const [admins, staff, activity] = await Promise.all([
    User.find({ role: { $in: ['super_admin', 'admin', 'manager'] } })
      .select('name email role status lastLoginAt createdAt').sort({ createdAt: 1 }).lean(),
    User.find({ role: { $in: STAFF_ROLES } }).select('role status').lean(),
    ActivityLog.find().sort({ createdAt: -1 }).limit(10).lean(),
  ]);
  const activeByRole = Object.fromEntries(STAFF_ROLES.map((r) => [
    r, staff.filter((m) => m.role === r && m.status === 'active').length,
  ]));

  return (
    <div>
      <PageHead eyebrow="System" title="Admin Management"
        sub="Administrative access at a glance — every account below can reach this console.">
        <Link href="/admin/staff" className="btn btn-gold btn-sm">Staff Management</Link>
        <Link href="/admin/roles" className="btn btn-ghost btn-sm">Roles &amp; Permissions</Link>
      </PageHead>

      <div className="stat-grid" style={{ marginBottom: 18 }}>
        {STAFF_ROLES.map((r) => (
          <div key={r} className="stat-card">
            <p className="muted">{ROLE_LABELS[r]}</p>
            <h2>{activeByRole[r]}</h2>
            <p className="muted" style={{ fontSize: 12 }}>active account(s)</p>
          </div>
        ))}
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="card">
          <h3 style={{ marginTop: 0 }}>Administrators</h3>
          {!admins.length ? <Empty text="No administrator accounts found." /> : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Admin</th><th>Role</th><th>Status</th><th>Last login</th></tr></thead>
              <tbody>{ser(admins).map((a) => (
                <tr key={a._id}>
                  <td>{a.name}{String(a._id) === String(user._id) && <span className="badge badge-gold" style={{ marginLeft: 8 }}>you</span>}
                    <div className="muted" style={{ fontSize: 12 }}>{a.email}</div></td>
                  <td>{ROLE_LABELS[a.role] || a.role}</td>
                  <td><Badge value={a.status} /></td>
                  <td>{fmtDate(a.lastLoginAt)}</td>
                </tr>))}
              </tbody>
            </table></div>
          )}
          <p className="muted" style={{ fontSize: 13 }}>
            Promote, suspend or remove people in <Link href="/admin/staff" className="gold">Staff Management</Link>.
            Only a Super Admin can grant Super Admin access, and the last active Super Admin cannot be demoted.
          </p>
        </section>

        <section className="card">
          <div className="flex" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Recent admin activity</h3>
            <Link href="/admin/logs" className="gold">Activity Logs →</Link>
          </div>
          {!activity.length ? <Empty text="No admin activity recorded yet." /> : (
            <div className="adm-activity">
              {ser(activity).map((a) => (
                <p key={a._id} className="adm-activity-item" style={{ margin: 0 }}>
                  <Badge value={a.action} /> <strong>{a.entity}</strong>{a.details ? ` — ${a.details}` : ''}
                  <span className="muted" style={{ display: 'block', fontSize: 12 }}>
                    {a.actor} ({ROLE_LABELS[a.actorRole] || a.actorRole || 'system'}) · {fmtDate(a.createdAt)}
                  </span>
                </p>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
