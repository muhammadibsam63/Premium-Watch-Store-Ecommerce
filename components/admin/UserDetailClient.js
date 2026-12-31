'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, act, toast, Badge, Empty, Field, PageHead, Modal } from './ui';
import { UserAvatar, StatusBadge, VerifiedBadgeCell } from './UsersClient';
import { fmtPKR, fmtKarachi, CUSTOMER_ACTIVITY_EVENTS } from '@/lib/utils';

export function ActivityTimeline({ items }) {
  if (!items?.length) return <Empty text="No login or account activity recorded yet." />;
  return (
    <ul className="usr-timeline">
      {items.map((a) => (
        <li key={a._id}>
          <div className="usr-ev">{CUSTOMER_ACTIVITY_EVENTS[a.event] || a.event}</div>
          <div className="usr-ev-meta">
            {fmtKarachi(a.createdAt)}
            {a.email ? ` · ${a.email}` : ''}
            {a.actorEmail ? ` · by ${a.actorEmail} (${String(a.actorRole || '').replace(/_/g, ' ')})` : ''}
            {a.details ? ` · ${a.details}` : ''}
            {a.ipHash ? ` · IP hash ${a.ipHash}` : ''}
            {a.userAgent ? <><br />{a.userAgent}</> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function UserDetailClient({ userId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null); // edit | suspend | delete
  const [form, setForm] = useState({});
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await api(`/api/admin/users/${userId}`);
      setData(d);
      setForm({
        name: d.user.name || '', phone: d.user.phone || '',
        firstName: d.user.firstName || '', lastName: d.user.lastName || '',
        marketingConsent: !!d.user.marketingConsent,
      });
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [userId]);
  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="skeleton" style={{ height: 360 }} />;
  if (!data) return <Empty text="User could not be loaded." />;
  const { user, orders, payments, orderPayments, addresses, wishlist, activity, stats, capabilities: caps } = data;
  const deleted = user.status === 'deleted';

  async function action(payload, after) {
    const r = await act(setBusy,
      () => api(`/api/admin/users/${userId}/actions`, { method: 'POST', body: payload }),
      (res) => res.message);
    if (r) { setModal(null); after?.(); load(); }
    return r;
  }
  async function saveEdit() {
    const r = await act(setBusy,
      () => api(`/api/admin/users/${userId}`, { method: 'PATCH', body: form }),
      (res) => res.message);
    if (r) { setModal(null); load(); }
  }

  return (
    <div>
      <PageHead eyebrow="Customers · User" title={user.name}
        sub={`${user.email} · registered ${fmtKarachi(user.createdAt)}`}>
        <StatusBadge status={user.status} />
        <VerifiedBadgeCell user={user} />
        <Link href="/admin/users" className="btn btn-ghost btn-sm">← Users</Link>
      </PageHead>

      <div className="usr-stats" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))' }}>
        {[
          ['Total orders', stats.orderCount, 'all statuses'],
          ['Total spending', fmtPKR(stats.totalSpent), 'excl. cancelled/refunded'],
          ['Average order', stats.averageOrder ? fmtPKR(stats.averageOrder) : '—', 'paid-value orders'],
          ['Last login', user.lastLoginAt ? fmtKarachi(user.lastLoginAt) : 'Never', 'recorded at sign-in'],
        ].map(([label, value, sub]) => (
          <div key={label} className="card usr-stat"><p>{label}</p>
            <h2 style={{ fontSize: '1.15rem', overflowWrap: 'anywhere' }}>{value}</h2><small>{sub}</small></div>
        ))}
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 18, minWidth: 0 }}>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Personal &amp; contact</h3>
            <div className="usr-usercell" style={{ marginBottom: 14 }}>
              <UserAvatar user={user} />
              <div><div className="usr-name">{user.name}</div>
                <div className="usr-sub">{user.email}</div></div>
            </div>
            <dl className="usr-kv">
              <div><dt>Phone</dt><dd>{user.phone || '—'}</dd></div>
              <div><dt>Marketing consent</dt><dd>{user.marketingConsent ? 'Opted in' : 'Not opted in'}</dd></div>
              <div><dt>Registered</dt><dd>{fmtKarachi(user.createdAt)}</dd></div>
              <div><dt>Last login</dt><dd>{user.lastLoginAt ? fmtKarachi(user.lastLoginAt) : 'Never'}</dd></div>
              <div><dt>Email verified</dt>
                <dd>{user.emailVerified
                  ? `Yes${user.emailVerifiedAt ? ` · ${fmtKarachi(user.emailVerifiedAt)}` : ''}${user.emailVerifiedBy ? ` · marked by ${user.emailVerifiedBy}` : ''}`
                  : 'No'}</dd></div>
              <div><dt>Account status</dt><dd>{user.status}</dd></div>
              {user.suspendedAt && (
                <div><dt>Suspended</dt>
                  <dd>{fmtKarachi(user.suspendedAt)} by {user.suspendedBy || 'admin'}
                    {user.suspensionReason ? ` — ${user.suspensionReason}` : ''}</dd></div>
              )}
              {user.deletedAt && (
                <div><dt>Deleted</dt><dd>{fmtKarachi(user.deletedAt)} by {user.deletedBy || 'admin'} (anonymized)</dd></div>
              )}
            </dl>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Order history</h3>
            {!orders.length ? <Empty text="No orders yet." /> : (
              <div className="table-wrap usr-table-wrap"><table className="tbl usr-tbl">
                <thead><tr><th>Order</th><th>Total</th><th>Status</th><th>Payment</th><th>Date</th></tr></thead>
                <tbody>{orders.map((o) => (
                  <tr key={o._id}>
                    <td data-label="Order"><Link href={`/admin/orders/${o._id}`} className="gold">{o.orderNumber}</Link></td>
                    <td data-label="Total">{fmtPKR(o.total)}</td>
                    <td data-label="Status"><Badge value={o.status} /></td>
                    <td data-label="Payment"><Badge value={o.paymentStatus} /></td>
                    <td data-label="Date">{fmtKarachi(o.createdAt)}</td>
                  </tr>))}
                </tbody>
              </table></div>
            )}
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Payment history</h3>
            {payments.length ? (
              <div className="table-wrap usr-table-wrap"><table className="tbl usr-tbl">
                <thead><tr><th>Order</th><th>Provider</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>{payments.map((p) => (
                  <tr key={p._id}>
                    <td data-label="Order">{p.orderNumber || '—'}</td>
                    <td data-label="Provider">{p.provider || '—'}</td>
                    <td data-label="Amount">{fmtPKR(p.amount)}</td>
                    <td data-label="Status"><Badge value={p.status} /></td>
                    <td data-label="Date">{fmtKarachi(p.createdAt)}</td>
                  </tr>))}
                </tbody>
              </table></div>
            ) : !orderPayments.length ? <Empty text="No payments yet." /> : (
              <>
                <p className="muted" style={{ fontSize: 13 }}>
                  No gateway transactions — payment state below is each order&apos;s real
                  method/status (e.g. cash on delivery).
                </p>
                <div className="table-wrap usr-table-wrap"><table className="tbl usr-tbl">
                  <thead><tr><th>Order</th><th>Method</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
                  <tbody>{orderPayments.map((p) => (
                    <tr key={p.orderId}>
                      <td data-label="Order">{p.orderNumber}</td>
                      <td data-label="Method">{String(p.method || '').toUpperCase()}</td>
                      <td data-label="Total">{fmtPKR(p.total)}</td>
                      <td data-label="Status"><Badge value={p.status} /></td>
                      <td data-label="Date">{fmtKarachi(p.createdAt)}</td>
                    </tr>))}
                  </tbody>
                </table></div>
              </>
            )}
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Saved addresses</h3>
            {!addresses.length ? <p className="muted">No saved addresses.</p> : addresses.map((a) => (
              <p key={a._id} style={{ margin: '8px 0', overflowWrap: 'anywhere' }}>
                <strong>{a.label}</strong>{a.isDefault ? ' (default)' : ''} — {[a.fullName, a.line1, a.line2, a.city, a.province, a.postalCode, a.country].filter(Boolean).join(', ')}
                {a.phone && <span className="muted"> · {a.phone}</span>}
              </p>
            ))}
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Wishlist</h3>
            {!wishlist.length ? <p className="muted">Wishlist is empty.</p> : (
              <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
                {wishlist.map((p) => (
                  <li key={p._id} style={{ margin: '6px 0' }}>
                    {p.name} <span className="muted">· {fmtPKR(p.salePrice && p.salePrice < p.price ? p.salePrice : p.price)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Login &amp; account activity</h3>
            <ActivityTimeline items={activity} />
          </section>
        </div>

        <div style={{ display: 'grid', gap: 18, minWidth: 0 }}>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Actions</h3>
            <div style={{ display: 'grid', gap: 10 }}>
              {caps.edit && !deleted && (
                <button type="button" className="btn btn-ghost" disabled={busy}
                  onClick={() => setModal('edit')}>Edit user</button>
              )}
              {!user.emailVerified && !deleted && caps.resendVerify && (
                <button type="button" className="btn btn-ghost" disabled={busy}
                  onClick={() => act(setBusy,
                    () => api(`/api/admin/customers/${userId}/resend-verify`, { method: 'POST', body: {} }),
                    (res) => res.message).then((r) => r && load())}>
                  {busy ? 'Sending…' : 'Resend verification code'}
                </button>
              )}
              {!user.emailVerified && !deleted && caps.markVerified && (
                <button type="button" className="btn btn-ghost" disabled={busy}
                  onClick={() => action({ action: 'mark_verified' })}>
                  {busy ? 'Working…' : 'Mark email verified'}
                </button>
              )}
              {user.status !== 'suspended' && !deleted && caps.suspend && (
                <button type="button" className="btn btn-ghost" disabled={busy}
                  onClick={() => setModal('suspend')}>Suspend user</button>
              )}
              {user.status === 'suspended' && caps.reactivate && (
                <button type="button" className="btn btn-gold" disabled={busy}
                  onClick={() => action({ action: 'reactivate' })}>
                  {busy ? 'Working…' : 'Reactivate user'}
                </button>
              )}
              {!deleted && caps.delete && (
                <button type="button" className="btn btn-danger" disabled={busy}
                  onClick={() => setModal('delete')}>Delete user</button>
              )}
              {deleted && <p className="muted">This account was deleted and anonymized. Orders remain preserved.</p>}
            </div>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Security</h3>
            <dl className="usr-kv" style={{ gridTemplateColumns: '1fr' }}>
              <div><dt>Session version (tokenVersion)</dt>
                <dd>{user.tokenVersion ?? 0} — sessions issued before the last
                  password reset/change, suspension or deletion are invalid</dd></div>
              <div><dt>Failed login attempts (current streak)</dt><dd>{user.loginAttempts ?? 0}</dd></div>
              <div><dt>Locked until</dt>
                <dd>{user.lockedUntil && new Date(user.lockedUntil) > new Date()
                  ? fmtKarachi(user.lockedUntil) : 'Not locked'}</dd></div>
              <div><dt>Online presence</dt>
                <dd>Not tracked — last login above is the honest signal</dd></div>
            </dl>
          </section>

          <section className="card">
            <h3 style={{ marginTop: 0 }}>Admin notes</h3>
            {user.notes && (
              <div className="usr-note"><p>{user.notes}</p><small>Legacy note</small></div>
            )}
            {(user.adminNotes || []).slice().reverse().map((n, i) => (
              <div key={n._id || i} className="usr-note">
                <p>{n.body}</p>
                <small>{n.authorEmail} ({String(n.authorRole || '').replace(/_/g, ' ')}) · {fmtKarachi(n.at)}</small>
              </div>
            ))}
            {!user.notes && !(user.adminNotes || []).length && (
              <p className="muted">No admin notes yet.</p>
            )}
            {caps.note && !deleted && (
              <>
                <Field label="Add note (staff only)">
                  <textarea className="textarea" rows={3} value={note} maxLength={2000}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Preferences, sizing, service history…" />
                </Field>
                <button type="button" className="btn btn-gold" disabled={busy || note.trim().length < 2}
                  onClick={() => action({ action: 'add_note', note }, () => setNote(''))}>
                  {busy ? 'Saving…' : 'Add note'}
                </button>
              </>
            )}
          </section>
        </div>
      </div>

      {modal === 'edit' && (
        <Modal title="Edit user" onClose={() => !busy && setModal(null)}>
          <Field label="Full name">
            <input className="input" value={form.name} maxLength={80}
              onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Phone">
            <input className="input" value={form.phone} maxLength={20}
              onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="First name">
            <input className="input" value={form.firstName} maxLength={40}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
          </Field>
          <Field label="Last name">
            <input className="input" value={form.lastName} maxLength={40}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
          </Field>
          <label className="check" style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '12px 0' }}>
            <input type="checkbox" checked={!!form.marketingConsent}
              onChange={(e) => setForm({ ...form, marketingConsent: e.target.checked })} />
            Marketing consent
          </label>
          <p className="muted" style={{ fontSize: 13 }}>
            Email is the account identity and cannot be changed here — the customer
            changes it from their account with verification.
          </p>
          <div className="flex gap" style={{ flexWrap: 'wrap', marginTop: 14 }}>
            <button type="button" className="btn btn-gold" disabled={busy} onClick={saveEdit}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy}
              onClick={() => setModal(null)}>Cancel</button>
          </div>
        </Modal>
      )}

      {modal === 'suspend' && (
        <Modal title={`Suspend ${user.name}?`} onClose={() => !busy && setModal(null)}>
          <p>Login will be blocked with a suspension message and every existing
            session revoked immediately. Orders and data are untouched; you can
            reactivate at any time.</p>
          <Field label="Reason (optional, staff only)">
            <input className="input" maxLength={500} value={form.reason || ''}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g. repeated fraudulent orders" />
          </Field>
          <div className="flex gap" style={{ flexWrap: 'wrap', marginTop: 14 }}>
            <button type="button" className="btn btn-gold" disabled={busy}
              onClick={() => action({ action: 'suspend', reason: form.reason })}>
              {busy ? 'Suspending…' : 'Suspend user'}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy}
              onClick={() => setModal(null)}>Cancel</button>
          </div>
        </Modal>
      )}

      {modal === 'delete' && (
        <Modal title={`Delete ${user.name}?`} onClose={() => !busy && setModal(null)}>
          <p>
            This <strong>deletes and anonymizes</strong> the account: name, email, phone,
            addresses, wishlist and notes are scrubbed, the password is replaced with a
            random one, login is blocked and all sessions are revoked.
          </p>
          <p>
            <strong>Orders and payment records are preserved</strong> ({stats.orderCount} order(s))
            for financial history. The freed email can register again as a new account.
            This cannot be undone.
          </p>
          <div className="flex gap" style={{ flexWrap: 'wrap', marginTop: 14 }}>
            <button type="button" className="btn btn-danger" disabled={busy}
              onClick={() => action({ action: 'delete', confirm: true })}>
              {busy ? 'Deleting…' : 'Delete & anonymize'}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy}
              onClick={() => setModal(null)}>Cancel</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
