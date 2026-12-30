'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, act, toast, Badge, Empty, PageHead } from './ui';
import { ALL_PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS, STAFF_ROLES } from '@/lib/utils';

/* The matrix below is the exact ROLE_PERMISSIONS map the server enforces:
   every /api/admin route calls requireAdmin(permission), which 403s roles
   without it, and the sidebar hides modules the role cannot open. Role
   definitions live in code (lib/utils.js); who holds which role is edited
   here and under Admin Management. */
export default function RolesClient({ currentUserId, currentRole }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { const d = await api('/api/admin/staff'); setRows(d.rows); }
    catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function changeRole(member, role) {
    if (!window.confirm(`Change ${member.email} to ${ROLE_LABELS[role]}? Their access changes immediately.`)) { load(); return; }
    const r = await act(setBusy,
      () => api(`/api/admin/staff/${member._id}`, { method: 'PATCH', body: { role } }),
      (res) => res.message || 'Role updated');
    if (r) load(); else load();
  }

  const can = (role, perm) => (ROLE_PERMISSIONS[role] || []).includes('*') || (ROLE_PERMISSIONS[role] || []).includes(perm);
  return (
    <div>
      <PageHead eyebrow="System" title="Roles & Permissions"
        sub="Server-enforced on every admin API route — a role without a permission gets a 403 and never sees the module in the sidebar.">
        <Link href="/admin/staff" className="btn btn-ghost btn-sm">Admin Management →</Link>
      </PageHead>

      <div className="stat-grid" style={{ marginBottom: 18 }}>
        {STAFF_ROLES.map((role) => (
          <div key={role} className="stat-card">
            <p className="muted">{ROLE_LABELS[role]}</p>
            <h2>{rows.filter((m) => m.role === role && m.status === 'active').length}</h2>
            <p className="muted" style={{ fontSize: 12 }}>
              active member(s) · {role === 'super_admin' ? 'all permissions' : `${(ROLE_PERMISSIONS[role] || []).length} permissions`}
              {role === currentRole ? ' · your role' : ''}
            </p>
          </div>
        ))}
      </div>

      <section className="card" style={{ marginBottom: 18 }}>
        <h3 style={{ marginTop: 0 }}>Permission matrix</h3>
        <div className="table-wrap"><table className="tbl">
          <thead><tr><th>Permission</th>{STAFF_ROLES.map((r) => <th key={r}>{ROLE_LABELS[r]}</th>)}</tr></thead>
          <tbody>
            {ALL_PERMISSIONS.map((p) => (
              <tr key={p}>
                <td style={{ textTransform: 'capitalize' }}>{p}</td>
                {STAFF_ROLES.map((r) => {
                  const ok = can(r, p);
                  return <td key={r} style={{ color: ok ? '#7fd6a4' : 'var(--adm-muted,#A9B1AA)' }}
                    aria-label={`${ROLE_LABELS[r]} ${ok ? 'can' : 'cannot'} access ${p}`}>{ok ? '✓' : '—'}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table></div>
        <p className="muted" style={{ fontSize: 13 }}>
          Permission sets are defined in code so they cannot be widened from the browser;
          assign people to roles below. Only a Super Admin can grant or change Super Admin access,
          and the last active Super Admin can never be demoted.
        </p>
      </section>

      <section className="card">
        <h3 style={{ marginTop: 0 }}>Assign roles</h3>
        {loading ? <div className="skeleton" style={{ height: 160 }} />
          : !rows.length ? <Empty text="No staff accounts found." />
          : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Member</th><th>Role</th><th>Status</th><th>Permissions</th></tr></thead>
              <tbody>
                {rows.map((m) => {
                  const self = String(m._id) === String(currentUserId);
                  return (
                    <tr key={m._id}>
                      <td>{m.name}{self && <span className="badge badge-gold" style={{ marginLeft: 8 }}>you</span>}
                        <div className="muted" style={{ fontSize: 12 }}>{m.email}</div></td>
                      <td>
                        <select className="select" value={m.role} disabled={busy || self}
                          aria-label={`Role for ${m.email}`}
                          onChange={(e) => changeRole(m, e.target.value)}>
                          {STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </select>
                      </td>
                      <td><Badge value={m.status} /></td>
                      <td className="muted" style={{ fontSize: 13 }}>
                        {m.role === 'super_admin' ? 'All' : (ROLE_PERMISSIONS[m.role] || []).join(', ') || 'None'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          )}
      </section>
    </div>
  );
}
