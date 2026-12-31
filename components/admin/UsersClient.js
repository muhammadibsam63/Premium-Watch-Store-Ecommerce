'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, act, toast, Badge, Empty, PageHead, Pagination, Modal, downloadCSV } from './ui';
import { fmtPKR, fmtKarachi } from '@/lib/utils';

const initials = (name) => String(name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export function UserAvatar({ user }) {
  return (
    <span className="usr-avatar" aria-hidden="true">
      {user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials(user.name)}
    </span>
  );
}
export function StatusBadge({ status }) {
  if (status === 'deleted') return <span className="badge badge-deleted">Deleted (anonymized)</span>;
  if (status === 'pending') return <span className="badge badge-gold">Pending Verification</span>;
  if (status === 'suspended') return <span className="badge badge-red">Suspended</span>;
  return <span className="badge badge-green">Active</span>;
}
export function VerifiedBadgeCell({ user }) {
  if (user.emailVerified) return <span className="badge badge-verified">✓ Verified</span>;
  if (user.status === 'pending') return <span className="badge badge-gold">Pending</span>;
  return <span className="badge badge-red">Not verified</span>;
}

export default function UsersClient() {
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState(null);
  const [caps, setCaps] = useState({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [confirm, setConfirm] = useState(null); // {action, ids, label}
  const [results, setResults] = useState(null);
  const [f, setF] = useState({ q: '', status: '', verified: '', sort: 'newest', from: '', to: '' });

  const load = useCallback(async (p = 1, filters = f) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20, sort: filters.sort });
      for (const k of ['q', 'status', 'verified', 'from', 'to']) {
        if (filters[k]) qs.set(k, filters[k]);
      }
      const d = await api(`/api/admin/users?${qs}`);
      setRows(d.rows); setTotal(d.total); setPages(d.pages); setPage(d.page);
      setStats(d.stats); setCaps(d.capabilities || {});
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [f]);
  useEffect(() => { load(1); }, []); // eslint-disable-line

  const setFilter = (k, v, reload = true) => {
    const next = { ...f, [k]: v };
    setF(next);
    if (reload) { setSelected(new Set()); load(1, next); }
  };
  const toggle = (id) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r._id));

  async function runBulk(action, ids) {
    const r = await act(setBusy, () => api('/api/admin/users/bulk', {
      method: 'POST', body: { action, ids, confirm: action === 'delete' ? true : undefined },
    }), (res) => res.message);
    if (!r) return;
    if (action === 'export' && r.rows) {
      downloadCSV('aureve-users.csv', [
        ['Name', 'Email', 'Phone', 'Status', 'Email verified', 'Registered', 'Last login'],
        ...r.rows.map((u) => [u.name, u.email, u.phone || '', u.status,
          u.emailVerified ? 'yes' : 'no', u.createdAt || '', u.lastLoginAt || '']),
      ]);
    }
    if (r.results?.some((x) => !x.ok)) setResults(r.results);
    setSelected(new Set());
    setConfirm(null);
    load(page);
  }

  const statCards = stats ? [
    ['Total users', stats.total, `${stats.deleted} deleted (anonymized)`],
    ['Active', stats.active, `${stats.pending} pending verification`],
    ['Suspended', stats.suspended, 'login blocked, sessions revoked'],
    ['Verified', stats.verified, `${stats.unverified} unverified`],
    ['New (7 days)', stats.newRegistrations7d, 'registrations'],
    ['Recently active', stats.recentlyActive7d, 'logged in within 7 days'],
    ['Registered today', stats.registeredToday, 'Asia/Karachi day'],
    ['Unverified', stats.unverified, 'includes pending registrations'],
  ] : [];

  return (
    <div>
      <PageHead eyebrow="Customers" title="Users"
        sub={`${total} user(s) match — real account data, orders and spending aggregated server-side`}>
        <Link href="/admin/customer-activity" className="btn btn-ghost btn-sm">Customer Activity</Link>
      </PageHead>

      <div className="usr-stats">
        {loading && !stats
          ? Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 92 }} />)
          : statCards.map(([label, value, sub]) => (
            <div key={label} className="card usr-stat">
              <p>{label}</p><h2>{value}</h2><small>{sub}</small>
            </div>
          ))}
      </div>

      <div className="card">
        <form className="usr-toolbar" onSubmit={(e) => { e.preventDefault(); setSelected(new Set()); load(1); }}>
          <input className="input usr-search" placeholder="Search name, email, phone…"
            value={f.q} onChange={(e) => setFilter('q', e.target.value, false)}
            aria-label="Search users" />
          <select className="select" value={f.status} aria-label="Account status"
            onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="pending">Pending verification</option>
            <option value="suspended">Suspended</option>
            <option value="deleted">Deleted (anonymized)</option>
          </select>
          <select className="select" value={f.verified} aria-label="Email verification"
            onChange={(e) => setFilter('verified', e.target.value)}>
            <option value="">Verified + unverified</option>
            <option value="true">Verified only</option>
            <option value="false">Unverified only</option>
          </select>
          <select className="select" value={f.sort} aria-label="Sort users"
            onChange={(e) => setFilter('sort', e.target.value)}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="orders">Most orders</option>
            <option value="spending">Highest spending</option>
            <option value="last_login">Recent login</option>
          </select>
          <label className="usr-date">From
            <input type="date" className="input" value={f.from} aria-label="Registered from"
              onChange={(e) => setFilter('from', e.target.value)} />
          </label>
          <label className="usr-date">To
            <input type="date" className="input" value={f.to} aria-label="Registered to"
              onChange={(e) => setFilter('to', e.target.value)} />
          </label>
          <button className="btn btn-gold btn-sm" type="submit" disabled={loading}>
            {loading ? 'Searching…' : 'Search'}
          </button>
        </form>

        {selected.size > 0 && (
          <div className="usr-bulkbar" role="region" aria-label="Bulk actions">
            <strong>{selected.size} selected</strong>
            {caps.suspend && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                onClick={() => setConfirm({ action: 'suspend', ids: [...selected] })}>
                Suspend
              </button>
            )}
            {caps.suspend && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                onClick={() => runBulk('reactivate', [...selected])}>
                {busy ? 'Working…' : 'Reactivate'}
              </button>
            )}
            {caps.export && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                onClick={() => runBulk('export', [...selected])}>
                {busy ? 'Exporting…' : 'Export CSV'}
              </button>
            )}
            {caps.delete && (
              <button type="button" className="btn btn-danger btn-sm" disabled={busy}
                onClick={() => setConfirm({ action: 'delete', ids: [...selected] })}>
                Delete
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
              onClick={() => setSelected(new Set())}>Clear</button>
          </div>
        )}

        {loading ? <div className="skeleton" style={{ height: 240 }} />
          : !rows.length ? <Empty text="No users match these filters." />
          : (
            <div className="table-wrap usr-table-wrap">
              <table className="tbl usr-tbl">
                <thead>
                  <tr>
                    <th aria-label="Select">
                      <input type="checkbox" className="usr-check" checked={allOnPage}
                        aria-label="Select all users on this page"
                        onChange={(e) => setSelected(e.target.checked
                          ? new Set(rows.map((r) => r._id)) : new Set())} />
                    </th>
                    <th>User</th><th>Phone</th><th>Registered</th><th>Verification</th>
                    <th>Status</th><th>Last login</th><th>Orders</th><th>Total spending</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => (
                    <tr key={u._id} className={selected.has(u._id) ? 'is-selected' : ''}>
                      <td data-label="Select">
                        <input type="checkbox" className="usr-check" checked={selected.has(u._id)}
                          aria-label={`Select ${u.name}`} onChange={() => toggle(u._id)} />
                      </td>
                      <td data-label="" className="usr-cell-main">
                        <div className="usr-usercell">
                          <UserAvatar user={u} />
                          <div style={{ minWidth: 0 }}>
                            <Link href={`/admin/users/${u._id}`} className="gold usr-name">{u.name}</Link>
                            <div className="usr-sub">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Phone">{u.phone || '—'}</td>
                      <td data-label="Registered">{fmtKarachi(u.createdAt)}</td>
                      <td data-label="Verification"><VerifiedBadgeCell user={u} /></td>
                      <td data-label="Status"><StatusBadge status={u.status} /></td>
                      <td data-label="Last login">{u.lastLoginAt ? fmtKarachi(u.lastLoginAt) : 'Never'}</td>
                      <td data-label="Orders">{u.orderCount}</td>
                      <td data-label="Spending">{fmtPKR(u.totalSpent)}</td>
                      <td data-label="Actions">
                        <div className="usr-actions">
                          <Link href={`/admin/users/${u._id}`} className="btn btn-ghost btn-sm">View</Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>

      {confirm && (
        <Modal title={confirm.action === 'delete' ? 'Delete selected users?' : 'Suspend selected users?'}
          onClose={() => !busy && setConfirm(null)}>
          {confirm.action === 'delete' ? (
            <p>
              {confirm.ids.length} account(s) will be <strong>deleted and anonymized</strong>:
              name, email, phone, addresses and wishlist are scrubbed, login is blocked and
              sessions are revoked. <strong>Orders and payment records are preserved</strong> for
              financial history. Staff accounts and your own account are always skipped.
              This cannot be undone.
            </p>
          ) : (
            <p>
              {confirm.ids.length} account(s) will be suspended: login blocked and all
              existing sessions revoked immediately. Already-suspended, deleted or staff
              accounts are skipped and reported.
            </p>
          )}
          <div className="flex gap" style={{ flexWrap: 'wrap', marginTop: 16 }}>
            <button type="button" className={confirm.action === 'delete' ? 'btn btn-danger' : 'btn btn-gold'}
              disabled={busy} onClick={() => runBulk(confirm.action, confirm.ids)}>
              {busy ? 'Working…' : confirm.action === 'delete' ? 'Delete & anonymize' : 'Suspend users'}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy}
              onClick={() => setConfirm(null)}>Cancel</button>
          </div>
        </Modal>
      )}

      {results && (
        <Modal title="Bulk action results" onClose={() => setResults(null)}>
          <p className="muted">Some accounts were skipped — here is exactly why, per account:</p>
          <ul className="usr-results">
            {results.map((r) => (
              <li key={r.id}>{r.ok ? '✓' : '✗'} {r.message}</li>
            ))}
          </ul>
          <button type="button" className="btn btn-gold" onClick={() => setResults(null)}>Done</button>
        </Modal>
      )}
    </div>
  );
}
