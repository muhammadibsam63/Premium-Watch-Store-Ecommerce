'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, act, toast, Badge, Empty, Field, Modal, PageHead, fmtDate } from './ui';
import { ALL_PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS, STAFF_ROLES } from '@/lib/utils';

const ROLES = STAFF_ROLES;
const ALL_PERMS = ALL_PERMISSIONS;
const roleLabel = (r) => ROLE_LABELS[r] || r.replace(/_/g, ' ');

export default function StaffClient({ currentUserId }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'support' });
  const [resetFor, setResetFor] = useState(null);
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try { const d = await api('/api/admin/staff'); setRows(d.rows); }
    catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function create(e) {
    e.preventDefault();
    const r = await act(setBusy, () => api('/api/admin/staff', { method: 'POST', body: form }), (res) => res.message);
    if (r) { setCreating(false); setForm({ name: '', email: '', password: '', role: 'support' }); load(); }
  }
  async function patch(member, payload, confirmMsg) {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    const r = await act(setBusy, () => api(`/api/admin/staff/${member._id}`, { method: 'PATCH', body: payload }), (res) => res.message);
    if (r) load();
  }
  async function remove(member) {
    if (!window.confirm(`Remove staff account ${member.email}?`)) return;
    const r = await act(setBusy, () => api(`/api/admin/staff/${member._id}`, { method: 'DELETE' }), (res) => res.message);
    if (r) load();
  }
  async function resetPassword(e) {
    e.preventDefault();
    const r = await act(setBusy, () => api(`/api/admin/staff/${resetFor._id}`, { method: 'PATCH', body: { password: newPassword } }), 'Password reset');
    if (r) { setResetFor(null); setNewPassword(''); }
  }

  return (
    <div>
      <PageHead eyebrow="System" title="Staff Management" sub="The last active super admin can never be demoted, suspended or removed.">
        <button type="button" className="btn btn-gold" onClick={() => setCreating(true)}>+ New Staff</button>
      </PageHead>
      <div className="card" style={{ marginBottom: 18 }}>
        {loading ? <div className="skeleton" style={{ height: 160 }} />
          : !rows.length ? <Empty text="No staff accounts found." />
          : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr><th>Member</th><th>Role</th><th>Status</th><th>Last login</th><th>Actions</th></tr></thead>
              <tbody>
                {rows.map((m) => {
                  const self = String(m._id) === String(currentUserId);
                  return (
                    <tr key={m._id}>
                      <td>{m.name}{self && <span className="badge badge-gold" style={{ marginLeft: 8 }}>you</span>}
                        <div className="muted" style={{ fontSize: 12 }}>{m.email}</div></td>
                      <td>
                        <select className="select" value={m.role} disabled={busy || self} aria-label={`Role for ${m.email}`}
                          onChange={(e) => patch(m, { role: e.target.value }, `Change ${m.email} to ${roleLabel(e.target.value)}?`)}>
                          {ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
                        </select>
                      </td>
                      <td><Badge value={m.status} /></td>
                      <td>{fmtDate(m.lastLoginAt)}</td>
                      <td><div className="flex gap" style={{ flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setResetFor(m)}>Reset password</button>
                        {m.status === 'active'
                          ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy || self} onClick={() => patch(m, { status: 'suspended' }, `Suspend ${m.email}?`)}>Suspend</button>
                          : <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => patch(m, { status: 'active' })}>Activate</button>}
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy || self} onClick={() => remove(m)}>Remove</button>
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          )}
      </div>

      <section className="card">
        <h3 style={{ marginTop: 0 }}>Roles & permissions matrix</h3>
        <div className="table-wrap"><table className="tbl">
          <thead><tr><th>Permission</th>{ROLES.map((r) => <th key={r} style={{ textTransform: 'capitalize' }}>{roleLabel(r)}</th>)}</tr></thead>
          <tbody>
            {ALL_PERMS.map((p) => (
              <tr key={p}><td style={{ textTransform: 'capitalize' }}>{p}</td>
                {ROLES.map((r) => {
                  const ok = (ROLE_PERMISSIONS[r] || []).includes('*') || (ROLE_PERMISSIONS[r] || []).includes(p);
                  return <td key={r} style={{ color: ok ? '#7fd6a4' : 'var(--muted,#A9B1AA)' }}>{ok ? '✓' : '—'}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>

      {creating && (
        <Modal title="New staff member" onClose={() => setCreating(false)}>
          <form onSubmit={create}>
            <Field label="Name *"><input className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Email *"><input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Temporary password * (min 8 characters)"><input className="input" type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
            <Field label="Role">
              <select className="select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {ROLES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
              </select>
            </Field>
            <div className="flex gap" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setCreating(false)}>Cancel</button>
              <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? 'Creating…' : 'Create staff'}</button>
            </div>
          </form>
        </Modal>
      )}
      {resetFor && (
        <Modal title={`Reset password — ${resetFor.email}`} onClose={() => setResetFor(null)}>
          <form onSubmit={resetPassword}>
            <Field label="New password * (min 8 characters)">
              <input className="input" type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </Field>
            <div className="flex gap" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setResetFor(null)}>Cancel</button>
              <button type="submit" className="btn btn-gold" disabled={busy}>{busy ? 'Resetting…' : 'Reset password'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
