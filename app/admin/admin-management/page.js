'use client';
import Link from 'next/link';
import { useAdminPage, useAdminData, adminApi, AdminLoading, AdminError } from '../_guard';
import { Badge, DeniedPanel, Empty, PageHead } from '@/components/admin/ui';
import { ROLE_LABELS, STAFF_ROLES } from '@/lib/utils';
const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

/* Admin Management: who holds administrative access right now, and what
   admins have done recently. Creating/suspending people lives in Staff
   Management; permission sets live in Roles & Permissions. */
export default function Page() {
  const { user, denied, loading } = useAdminPage('staff');
  const { data, loading: dataLoading, error } = useAdminData(async () => {
    const [staffData, logsData] = await Promise.all([
      adminApi('/api/admin/staff'),
      // Activity needs the logs permission; without it the panel is empty.
      adminApi('/api/admin/logs?limit=10').catch(() => ({ rows: [] })),
    ]);
    const staff = staffData?.rows || [];
    return {
      admins: staff.filter((m) => ['super_admin', 'admin', 'manager'].includes(m.role)),
      staff,
      activity: logsData?.rows || [],
    };
  }, [], !loading && !denied);
  if (loading || dataLoading) return <AdminLoading />;
  if (denied) return <DeniedPanel perm="staff" role={user.role} />;
  if (error) return <AdminError error={error} />;
  const { admins, staff, activity } = data;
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
              <tbody>{admins.map((a) => (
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
              {activity.map((a) => (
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
