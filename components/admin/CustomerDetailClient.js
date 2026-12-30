'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, act, Badge, Empty, Field, PageHead, fmtDate, fmtDay } from './ui';
import { VerifiedBadge } from '@/components/VerifyActions.js';
import { fmtPKR } from '@/lib/utils';

export default function CustomerDetailClient({ user: initial, orders, addresses, totalSpent }) {
  const router = useRouter();
  const [user, setUser] = useState(initial);
  const [notes, setNotes] = useState(initial.notes || '');
  const [busy, setBusy] = useState(false);

  async function patch(payload) {
    const r = await act(setBusy, () => api(`/api/admin/customers/${user._id}`, { method: 'PATCH', body: payload }), (res) => res.message);
    if (r?.user) { setUser(r.user); router.refresh(); }
  }

  return (
    <div>
      <PageHead eyebrow="Sales · Customer" title={user.name} sub={`${user.email} · joined ${fmtDay(user.createdAt)}`}>
        <Badge value={user.status} />
        <Link href="/admin/customers" className="btn btn-ghost btn-sm">← Customers</Link>
      </PageHead>
      <div className="stat-grid" style={{ marginBottom: 18 }}>
        <div className="stat-card"><p className="muted">Orders</p><h2>{orders.length}</h2></div>
        <div className="stat-card"><p className="muted">Lifetime value</p><h2>{fmtPKR(totalSpent)}</h2></div>
        <div className="stat-card"><p className="muted">Average order</p><h2>{orders.length ? fmtPKR(Math.round(totalSpent / orders.length)) : '—'}</h2></div>
        <div className="stat-card"><p className="muted">Last login</p><h2 style={{ fontSize: 18 }}>{fmtDate(user.lastLoginAt)}</h2></div>
      </div>
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 18 }}>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Orders</h3>
            {!orders.length ? <Empty text="This customer has not ordered yet." /> : (
              <div className="table-wrap"><table className="tbl">
                <thead><tr><th>Order</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>{orders.map((o) => (
                  <tr key={o._id}>
                    <td><Link href={`/admin/orders/${o._id}`} className="gold">{o.orderNumber}</Link></td>
                    <td>{fmtPKR(o.total)}</td><td><Badge value={o.status} /></td><td>{fmtDay(o.createdAt)}</td>
                  </tr>))}
                </tbody>
              </table></div>
            )}
          </section>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Saved addresses</h3>
            {!addresses.length ? <p className="muted">No saved addresses.</p> : addresses.map((a) => (
              <p key={a._id} style={{ margin: '8px 0' }}>
                <strong>{a.label}</strong>{a.isDefault ? ' (default)' : ''} — {[a.fullName, a.line1, a.line2, a.city, a.province, a.postalCode, a.country].filter(Boolean).join(', ')}
                {a.phone && <span className="muted"> · {a.phone}</span>}
              </p>
            ))}
          </section>
        </div>
        <div style={{ display: 'grid', gap: 18 }}>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Profile</h3>
            <p style={{ margin: '6px 0' }}>Phone: {user.phone || '—'}<br />
              Marketing consent: {user.marketingConsent ? 'opted in' : 'not opted in'}</p>
            <p style={{ margin: '10px 0' }}><VerifiedBadge verified={!!user.emailVerified} />
              {user.emailVerified && user.emailVerifiedAt
                ? <span className="muted" style={{ marginLeft: 8, fontSize: 13 }}>since {fmtDay(user.emailVerifiedAt)}</span> : null}
            </p>
            {!user.emailVerified ? (
              <button type="button" className="btn btn-gold" disabled={busy} style={{ marginBottom: 12 }}
                onClick={() => act(setBusy, () => api(`/api/admin/customers/${user._id}/resend-verify`, { method: 'POST', body: {} }), (res) => res.message)}>
                {busy ? 'Sending…' : 'Resend Verification Code'}
              </button>
            ) : null}
            <label className="check" style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '12px 0' }}>
              <input type="checkbox" checked={!!user.marketingConsent} disabled={busy}
                onChange={(e) => patch({ marketingConsent: e.target.checked })} /> Marketing consent
            </label>
            {user.status === 'active'
              ? <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => window.confirm(`Suspend ${user.name}? They will be signed out and unable to log in.`) && patch({ status: 'suspended' })}>{busy ? 'Working…' : 'Suspend customer'}</button>
              : <button type="button" className="btn btn-gold" disabled={busy} onClick={() => patch({ status: 'active' })}>{busy ? 'Working…' : 'Reactivate customer'}</button>}
          </section>
          <section className="card">
            <h3 style={{ marginTop: 0 }}>Internal notes</h3>
            <Field label="Notes (staff only)">
              <textarea className="textarea" rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Preferences, sizing, service history…" />
            </Field>
            <button type="button" className="btn btn-gold" disabled={busy} onClick={() => patch({ notes })}>{busy ? 'Saving…' : 'Save notes'}</button>
          </section>
        </div>
      </div>
    </div>
  );
}
