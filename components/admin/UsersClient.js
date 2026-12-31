'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Search, X, SlidersHorizontal, Eye, UserRound, ShieldCheck, ShieldOff,
  RotateCcw, Trash2, BadgeCheck, Mail, Phone, Users, TriangleAlert,
} from 'lucide-react';
import { api, act, toast, Badge, Pagination, Modal, downloadCSV, fmtDay } from './ui';
import { Drawer, DrawerSection, OverflowMenu } from './Drawer';
import { fmtPKR, fmtKarachi } from '@/lib/utils';

/* CUSTOMER INTELLIGENCE (stream B).
   Same users API / bulk actions / RBAC capabilities / toasts as before —
   presentation re-architected: compact fixed-layout table that fits
   without horizontal scroll, CRM drawer on row click, mobile cards. */

const initials = (name) => String(name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export function UserAvatar({ user, large = false }) {
  return (
    <span className={`ci-avatar${large ? ' is-lg' : ''}`} aria-hidden="true">
      {user.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials(user.name)}
    </span>
  );
}
export function StatusBadge({ status }) {
  if (status === 'deleted') return <span className="admB-badge is-grey">Deleted</span>;
  if (status === 'pending') return <span className="admB-badge is-gold">Pending</span>;
  if (status === 'suspended') return <span className="admB-badge is-red">Suspended</span>;
  return <span className="admB-badge is-green">Active</span>;
}
export function VerifiedBadgeCell({ user }) {
  if (user.emailVerified) return <span className="admB-badge is-green">✓ Verified</span>;
  if (user.status === 'pending') return <span className="admB-badge is-gold">Pending</span>;
  return <span className="admB-badge is-red">Not verified</span>;
}

function relativeDay(d) {
  if (!d) return 'Never';
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days} days ago`;
  if (days < 365) return `${Math.floor(days / 30)} mo ago`;
  return `${Math.floor(days / 365)} yr ago`;
}

const EMPTY = { q: '', status: '', verified: '', sort: 'newest', from: '', to: '' };

export default function UsersClient() {
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState(null);
  const [caps, setCaps] = useState({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [confirm, setConfirm] = useState(null);
  const [results, setResults] = useState(null);
  const [f, setF] = useState(EMPTY);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [drawerRow, setDrawerRow] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [note, setNote] = useState('');
  const firstLoad = useRef(true);
  const detailSeq = useRef(0);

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
      setLoadError('');
    } catch (e) {
      setLoadError(e.message);
      toast(e.message, 'error');
    }
    setLoading(false);
  }, [f]);
  useEffect(() => { if (firstLoad.current) { firstLoad.current = false; load(1, EMPTY); } }, []); // eslint-disable-line

  const searchTimer = useRef(null);
  const setFilter = (k, v) => {
    const next = { ...f, [k]: v };
    setF(next);
    setSelected(new Set());
    if (k === 'q') {
      clearTimeout(searchTimer.current);
      searchTimer.current = setTimeout(() => load(1, next), 420);
    } else load(1, next);
  };
  const patchFilters = (patch) => {
    const next = { ...f, ...patch };
    setF(next); setSelected(new Set()); load(1, next);
  };
  const clearFilters = () => { setF(EMPTY); setSelected(new Set()); load(1, EMPTY); };

  const chips = [];
  if (f.q) chips.push(['q', `Search “${f.q}”`]);
  if (f.status) chips.push(['status', f.status[0].toUpperCase() + f.status.slice(1)]);
  if (f.verified) chips.push(['verified', f.verified === 'true' ? 'Verified only' : 'Unverified only']);
  if (f.from) chips.push(['from', `From ${f.from}`]);
  if (f.to) chips.push(['to', `To ${f.to}`]);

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

  /* ── CRM drawer ── */
  const fetchDetail = useCallback(async (id) => {
    const mine = ++detailSeq.current;
    setDetailLoading(true);
    setDetailError('');
    try {
      const d = await api(`/api/admin/users/${id}`);
      if (detailSeq.current !== mine) return;
      setDetail(d);
    } catch (e) {
      if (detailSeq.current === mine) setDetailError(e.message);
    } finally {
      if (detailSeq.current === mine) setDetailLoading(false);
    }
  }, []);

  function openUser(row) {
    setDrawerRow(row);
    setDetail(null);
    setNote('');
    fetchDetail(row._id);
  }
  function closeDrawer() {
    detailSeq.current += 1;
    setDrawerRow(null);
    setDetail(null);
  }

  async function runSingle(action, payload = {}) {
    if (!drawerRow) return null;
    const r = await act(setBusy,
      () => api(`/api/admin/users/${drawerRow._id}/actions`, { method: 'POST', body: { action, ...payload } }),
      (res) => res.message);
    if (r) {
      setConfirm(null);
      if (action === 'delete') closeDrawer();
      else fetchDetail(drawerRow._id);
      load(page);
    }
    return r;
  }

  const dUser = detail?.user;
  const dCaps = detail?.capabilities || {};
  const deleted = dUser?.status === 'deleted';

  function menuItems(u) {
    const items = [
      { label: 'Open CRM panel', icon: <Eye size={15} />, onClick: () => openUser(u) },
      { label: 'Full profile', icon: <UserRound size={15} />, onClick: () => { window.location.href = `/admin/users/${u._id}`; } },
    ];
    if (!u.emailVerified && u.status !== 'deleted' && caps.markVerified) {
      items.push({
        label: 'Mark email verified', icon: <BadgeCheck size={15} />,
        onClick: () => { openUser(u); setConfirm({ kind: 'mark_verified', user: u }); },
      });
    }
    if (u.status !== 'suspended' && u.status !== 'deleted' && caps.suspend) {
      items.push({
        label: 'Suspend customer', icon: <ShieldOff size={15} />,
        onClick: () => { openUser(u); setConfirm({ kind: 'suspend', user: u, reason: '' }); },
      });
    }
    if (u.status === 'suspended' && caps.suspend) {
      items.push({
        label: 'Reactivate customer', icon: <RotateCcw size={15} />,
        onClick: () => { openUser(u); setConfirm({ kind: 'reactivate', user: u }); },
      });
    }
    if (u.status !== 'deleted' && caps.delete) {
      items.push({
        label: 'Delete & anonymize', icon: <Trash2 size={15} />, danger: true, separatorBefore: true,
        onClick: () => { openUser(u); setConfirm({ kind: 'delete', user: u }); },
      });
    }
    return items;
  }

  const rowClick = (u) => (e) => {
    if (e.target.closest('a,button,input,select,textarea,label,[data-no-drawer]')) return;
    openUser(u);
  };

  const statCards = stats ? [
    { label: 'Total customers', value: stats.total, hint: `${stats.deleted} deleted (anonymized)`, dark: true,
      active: !f.status && !f.verified, onClick: () => patchFilters({ status: '', verified: '' }) },
    { label: 'Active', value: stats.active, hint: `${stats.pending} pending verification`,
      active: f.status === 'active', onClick: () => patchFilters({ status: f.status === 'active' ? '' : 'active' }) },
    { label: 'Verified', value: stats.verified, hint: `${stats.unverified} unverified`,
      active: f.verified === 'true', onClick: () => patchFilters({ verified: f.verified === 'true' ? '' : 'true' }) },
    { label: 'Suspended', value: stats.suspended, hint: 'login blocked, sessions revoked',
      active: f.status === 'suspended', onClick: () => patchFilters({ status: f.status === 'suspended' ? '' : 'suspended' }) },
    { label: 'New · 7 days', value: stats.newRegistrations7d, hint: `${stats.registeredToday} registered today (PKT)` },
    { label: 'Recently active', value: stats.recentlyActive7d, hint: 'logged in within 7 days' },
  ] : [];

  const confirmCopy = confirm && {
    'bulk-delete': {
      title: 'Delete selected users?', danger: true, cta: 'Delete & anonymize',
      body: `${confirm.ids?.length} account(s) will be deleted and anonymized: name, email, phone, addresses and wishlist are scrubbed, login is blocked and sessions are revoked. Orders and payment records are preserved for financial history. Staff accounts and your own account are always skipped. This cannot be undone.`,
      run: () => runBulk('delete', confirm.ids),
    },
    'bulk-suspend': {
      title: 'Suspend selected users?', cta: 'Suspend users',
      body: `${confirm.ids?.length} account(s) will be suspended: login blocked and all existing sessions revoked immediately. Already-suspended, deleted or staff accounts are skipped and reported.`,
      run: () => runBulk('suspend', confirm.ids),
    },
    suspend: {
      title: `Suspend ${confirm.user?.name}?`, cta: 'Suspend customer',
      body: 'Login will be blocked with a suspension message and every existing session revoked immediately. Orders and data are untouched; you can reactivate at any time.',
      run: () => runSingle('suspend', { reason: confirm.reason || undefined }),
    },
    reactivate: {
      title: `Reactivate ${confirm.user?.name}?`, cta: 'Reactivate customer',
      body: 'The customer will be able to sign in again immediately with their existing credentials.',
      run: () => runSingle('reactivate'),
    },
    delete: {
      title: `Delete ${confirm.user?.name}?`, danger: true, cta: 'Delete & anonymize',
      body: 'This deletes and anonymizes the account: name, email, phone, addresses, wishlist and notes are scrubbed, the password is replaced, login is blocked and all sessions are revoked. Orders and payment records are preserved for financial history. The freed email can register again. This cannot be undone.',
      run: () => runSingle('delete', { confirm: true }),
    },
    mark_verified: {
      title: `Mark ${confirm.user?.name} verified?`, cta: 'Mark email verified',
      body: 'The email address will be treated as verified without the customer entering a code. Use this only when you have confirmed the address belongs to them.',
      run: () => runSingle('mark_verified'),
    },
  }[confirm.kind];

  return (
    <div className="admB">
      <div className="admB-head">
        <div>
          <p className="admB-eyebrow">AUREVÉ · Customer Intelligence</p>
          <h1 className="admB-title">Users</h1>
          <p className="admB-sub">
            {total} customer(s) match — real account data, orders and lifetime value aggregated server-side.
          </p>
        </div>
        <div className="admB-head-actions">
          <Link href="/admin/customer-activity" className="admB-btn">Customer Activity</Link>
        </div>
      </div>

      <div className="admB-stats">
        {loading && !stats
          ? Array.from({ length: 6 }, (_, i) => <div key={i} className="admB-skel" style={{ minHeight: 96 }} />)
          : statCards.map((s) => (s.onClick ? (
            <button key={s.label} type="button" onClick={s.onClick} aria-pressed={!!s.active}
              className={`admB-stat${s.dark ? ' is-dark' : ''}${s.active ? ' is-active' : ''}`}>
              <p className="admB-stat-label">{s.label}</p>
              <p className="admB-stat-value">{s.value}</p>
              <p className="admB-stat-hint">{s.hint}</p>
            </button>
          ) : (
            <div key={s.label} className="admB-stat">
              <p className="admB-stat-label">{s.label}</p>
              <p className="admB-stat-value">{s.value}</p>
              <p className="admB-stat-hint">{s.hint}</p>
            </div>
          )))}
      </div>

      <section className="admB-panel">
        <div className="admB-toolbar">
          <div className="admB-toolbar-row">
            <div className="admB-search">
              <Search size={16} />
              <input className="admB-input" placeholder="Search name, email, phone…" value={f.q}
                aria-label="Search users" onChange={(e) => setFilter('q', e.target.value)} />
            </div>
            <button type="button" className="admB-btn admB-filterbtn" onClick={() => setSheetOpen(true)}>
              <SlidersHorizontal size={15} /> Filters{chips.length ? ` (${chips.length})` : ''}
            </button>
          </div>

          {sheetOpen && <div className="admB-sheet-backdrop" onClick={() => setSheetOpen(false)} aria-hidden="true" />}
          <div className={`admB-filters${sheetOpen ? ' is-open' : ''}`}
            role={sheetOpen ? 'dialog' : undefined} aria-label={sheetOpen ? 'User filters' : undefined}>
            <div className="admB-sheet-head">
              <strong>Filters</strong>
              <button type="button" className="admB-iconbtn" aria-label="Close filters" onClick={() => setSheetOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <select className="admB-select" value={f.status} aria-label="Account status"
              onChange={(e) => setFilter('status', e.target.value)}>
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="pending">Pending verification</option>
              <option value="suspended">Suspended</option>
              <option value="deleted">Deleted (anonymized)</option>
            </select>
            <select className="admB-select" value={f.verified} aria-label="Email verification"
              onChange={(e) => setFilter('verified', e.target.value)}>
              <option value="">Verified + unverified</option>
              <option value="true">Verified only</option>
              <option value="false">Unverified only</option>
            </select>
            <select className="admB-select" value={f.sort} aria-label="Sort users"
              onChange={(e) => setFilter('sort', e.target.value)}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="orders">Most orders</option>
              <option value="spending">Highest spending</option>
              <option value="last_login">Recent login</option>
            </select>
            <button type="button" className={`admB-btn${advancedOpen ? ' is-emerald' : ''}`}
              aria-expanded={advancedOpen} onClick={() => setAdvancedOpen((v) => !v)}>
              <SlidersHorizontal size={15} /> Registered dates
            </button>
            {advancedOpen && (
              <div className="admB-advanced" style={{ flexBasis: '100%' }}>
                <span className="admB-adv-label">Registered</span>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '.85rem' }}>
                  From
                  <input type="date" className="admB-input" style={{ width: 'auto' }} value={f.from}
                    aria-label="Registered from" onChange={(e) => setFilter('from', e.target.value)} />
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '.85rem' }}>
                  To
                  <input type="date" className="admB-input" style={{ width: 'auto' }} value={f.to}
                    aria-label="Registered to" onChange={(e) => setFilter('to', e.target.value)} />
                </label>
              </div>
            )}
            <div className="admB-sheet-head">
              <button type="button" className="admB-chip-clear" onClick={clearFilters}>Clear all</button>
              <button type="button" className="admB-btn is-emerald" onClick={() => setSheetOpen(false)}>
                Show {total} customer(s)
              </button>
            </div>
          </div>

          {chips.length > 0 && (
            <div className="admB-chips" aria-label="Active filters">
              {chips.map(([key, label]) => (
                <span key={key} className="admB-chip">
                  {label}
                  <button type="button" aria-label={`Remove filter ${label}`}
                    onClick={() => setFilter(key, '')}>
                    <X size={12} />
                  </button>
                </span>
              ))}
              <button type="button" className="admB-chip-clear" onClick={clearFilters}>Clear all</button>
            </div>
          )}
          <p className="admB-countline">
            {loading ? 'Loading customers…' : <><strong>{total}</strong> customer(s) match · page {page} of {pages} · click a row for the CRM panel</>}
          </p>
        </div>

        {selected.size > 0 && (
          <div className="admB-bulkbar" role="group" aria-label="Bulk actions">
            <strong>{selected.size} selected</strong>
            {caps.suspend && (
              <button type="button" className="admB-btn is-sm" disabled={busy}
                onClick={() => setConfirm({ kind: 'bulk-suspend', ids: [...selected] })}>
                Suspend
              </button>
            )}
            {caps.suspend && (
              <button type="button" className="admB-btn is-sm" disabled={busy}
                onClick={() => runBulk('reactivate', [...selected])}>
                {busy ? 'Working…' : 'Reactivate'}
              </button>
            )}
            {caps.export && (
              <button type="button" className="admB-btn is-sm" disabled={busy}
                onClick={() => runBulk('export', [...selected])}>
                {busy ? 'Exporting…' : 'Export CSV'}
              </button>
            )}
            {caps.delete && (
              <button type="button" className="admB-btn is-sm is-danger" disabled={busy}
                onClick={() => setConfirm({ kind: 'bulk-delete', ids: [...selected] })}>
                Delete
              </button>
            )}
            <button type="button" className="admB-btn is-sm" disabled={busy}
              onClick={() => setSelected(new Set())}>Clear</button>
          </div>
        )}

        {loadError && !loading && (
          <div className="admB-error" role="alert" style={{ marginBottom: 14 }}>
            <div>
              <strong>Customers could not be loaded</strong>
              <p>{loadError}</p>
            </div>
            <button type="button" className="admB-btn" onClick={() => load(page)}>Retry</button>
          </div>
        )}

        {loading && !rows.length ? (
          <div className="admB-skel-rows" aria-busy="true" aria-label="Loading customers">
            {Array.from({ length: 6 }, (_, i) => <div key={i} className="admB-skel" />)}
          </div>
        ) : !rows.length && !loadError ? (
          <div className="admB-empty">
            <Users size={34} />
            <h3>No customers match</h3>
            <p>{chips.length
              ? 'No account matches these filters. Loosen one or clear them all.'
              : 'No customer accounts yet — registrations will appear here.'}</p>
            {chips.length > 0 && (
              <button type="button" className="admB-btn" onClick={clearFilters}>Clear all filters</button>
            )}
          </div>
        ) : (
          <>
            <div className="admB-tablewrap is-desktop">
              <table className="admB-table">
                <colgroup>
                  <col style={{ width: '3.5%' }} /><col style={{ width: '21%' }} />
                  <col style={{ width: '12%' }} /><col style={{ width: '12.5%' }} />
                  <col style={{ width: '10.5%' }} /><col style={{ width: '12.5%' }} />
                  <col style={{ width: '7.5%' }} /><col style={{ width: '11%' }} />
                  <col style={{ width: '9.5%' }} />
                </colgroup>
                <thead><tr>
                  <th>
                    <input type="checkbox" className="admB-check" checked={allOnPage}
                      aria-label="Select all users on this page"
                      onChange={(e) => setSelected(e.target.checked
                        ? new Set(rows.map((r) => r._id)) : new Set())} />
                  </th>
                  <th>Customer</th><th>Contact</th><th>Verification</th><th>Status</th>
                  <th>Last active</th><th>Orders</th><th>Value</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr></thead>
                <tbody>
                  {rows.map((u) => (
                    <tr key={u._id} className={`is-clickable${selected.has(u._id) ? ' is-selected' : ''}`}
                      onClick={rowClick(u)}>
                      <td data-no-drawer>
                        <input type="checkbox" className="admB-check" checked={selected.has(u._id)}
                          aria-label={`Select ${u.name}`} onChange={() => toggle(u._id)} />
                      </td>
                      <td>
                        <div className="ci-customer">
                          <UserAvatar user={u} />
                          <div className="ci-customer-text">
                            <button type="button" className="admB-namebtn" onClick={() => openUser(u)}
                              aria-label={`Open CRM panel for ${u.name}`}>{u.name}</button>
                            <span className="admB-cell-sub" title={u.email}>{u.email}</span>
                          </div>
                        </div>
                      </td>
                      <td><span className="admB-ellipsis" title={u.phone || ''}>{u.phone || '—'}</span></td>
                      <td><VerifiedBadgeCell user={u} /></td>
                      <td><StatusBadge status={u.status} /></td>
                      <td>
                        <span className="admB-ellipsis">{relativeDay(u.lastLoginAt)}</span>
                        {u.lastLoginAt && <span className="admB-cell-sub">{fmtDay(u.lastLoginAt)}</span>}
                      </td>
                      <td><span className="ci-orders">{u.orderCount ?? 0}</span></td>
                      <td><span className="ci-value">{fmtPKR(u.totalSpent)}</span></td>
                      <td>
                        <div className="admB-actions" data-no-drawer>
                          <button type="button" className="admB-iconbtn" onClick={() => openUser(u)}
                            aria-label={`View ${u.name}`} title="Open CRM panel">
                            <Eye size={15} />
                          </button>
                          <OverflowMenu items={menuItems(u)} label={`More actions for ${u.name}`} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="admB-mcards">
              {rows.map((u) => (
                <article key={u._id} className={`admB-mcard${selected.has(u._id) ? ' is-selected' : ''}`}
                  onClick={rowClick(u)}>
                  <UserAvatar user={u} />
                  <div className="admB-mcard-main">
                    <button type="button" className="admB-namebtn" onClick={() => openUser(u)}>{u.name}</button>
                    <span className="admB-card-meta">{u.email}{u.phone ? ` · ${u.phone}` : ''}</span>
                    <span className="admB-card-meta">
                      {u.orderCount ?? 0} order(s) · {fmtPKR(u.totalSpent)} · active {relativeDay(u.lastLoginAt).toLowerCase()}
                    </span>
                    <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <VerifiedBadgeCell user={u} />
                      <StatusBadge status={u.status} />
                    </span>
                  </div>
                  <div className="admB-mcard-side">
                    <div className="admB-actions" data-no-drawer>
                      <input type="checkbox" className="admB-check" checked={selected.has(u._id)}
                        aria-label={`Select ${u.name}`} onChange={() => toggle(u._id)} />
                      <button type="button" className="admB-iconbtn" onClick={() => openUser(u)}
                        aria-label={`View ${u.name}`}>
                        <Eye size={15} />
                      </button>
                      <OverflowMenu items={menuItems(u)} label={`More actions for ${u.name}`} />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </section>

      {/* ── CRM drawer ── */}
      <Drawer
        open={!!drawerRow}
        onClose={closeDrawer}
        wide
        eyebrow="Customer Intelligence · CRM"
        label={drawerRow ? `CRM panel for ${drawerRow.name}` : 'Customer CRM panel'}
        title={dUser?.name || drawerRow?.name}
        subtitle={drawerRow && (
          <>
            <StatusBadge status={dUser?.status || drawerRow.status} />
            <VerifiedBadgeCell user={dUser || drawerRow} />
            <span>{dUser?.email || drawerRow.email}</span>
          </>
        )}
        footer={drawerRow && (
          <>
            <Link href={`/admin/users/${drawerRow._id}`} className="admB-btn is-gold">
              <UserRound size={15} /> Open full profile
            </Link>
            <button type="button" className="admB-btn" onClick={closeDrawer}>Close</button>
          </>
        )}
      >
        {detailLoading && !detail ? (
          <div className="admB-skel-rows" aria-busy="true" aria-label="Loading customer">
            <div className="admB-skel" style={{ minHeight: 110 }} />
            <div className="admB-skel" />
            <div className="admB-skel" />
          </div>
        ) : detailError && !detail ? (
          <div className="admB-error" role="alert">
            <div>
              <strong>Customer could not be loaded</strong>
              <p>{detailError}</p>
            </div>
            <button type="button" className="admB-btn" onClick={() => fetchDetail(drawerRow._id)}>Retry</button>
          </div>
        ) : detail && dUser ? (
          <>
            <DrawerSection>
              <div className="ci-drawer-head">
                <UserAvatar user={dUser} large />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '1.05rem', overflowWrap: 'anywhere' }}>{dUser.name}</div>
                  <div className="admB-card-meta">{dUser.email}</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 7 }}>
                    <VerifiedBadgeCell user={dUser} />
                    <StatusBadge status={dUser.status} />
                  </div>
                </div>
              </div>
            </DrawerSection>

            <DrawerSection title="Customer value">
              <div className="drw-value-grid">
                <div className="drw-value"><p>Orders</p><strong>{detail.stats.orderCount}</strong></div>
                <div className="drw-value"><p>Lifetime value</p><strong>{fmtPKR(detail.stats.totalSpent)}</strong></div>
                <div className="drw-value">
                  <p>Average order</p>
                  <strong>{detail.stats.averageOrder ? fmtPKR(detail.stats.averageOrder) : '—'}</strong>
                </div>
                <div className="drw-value"><p>Wishlist</p><strong>{detail.wishlist?.length ?? 0} item(s)</strong></div>
              </div>
            </DrawerSection>

            <DrawerSection title="Contact">
              <dl className="drw-kv">
                <div>
                  <dt><Mail size={11} style={{ verticalAlign: -1 }} /> Email</dt>
                  <dd><a className="ci-contact-link" href={`mailto:${dUser.email}`}>{dUser.email}</a></dd>
                </div>
                <div>
                  <dt><Phone size={11} style={{ verticalAlign: -1 }} /> Phone</dt>
                  <dd>{dUser.phone
                    ? <a className="ci-contact-link" href={`tel:${dUser.phone}`}>{dUser.phone}</a>
                    : '—'}</dd>
                </div>
                <div><dt>Marketing consent</dt><dd>{dUser.marketingConsent ? 'Opted in' : 'Not opted in'}</dd></div>
                <div><dt>Saved addresses</dt><dd>{detail.addresses?.length ?? 0}</dd></div>
              </dl>
            </DrawerSection>

            <DrawerSection title="Account">
              <dl className="drw-kv">
                <div><dt>Registered</dt><dd>{fmtKarachi(dUser.createdAt)}</dd></div>
                <div><dt>Last login</dt><dd>{dUser.lastLoginAt ? fmtKarachi(dUser.lastLoginAt) : 'Never'}</dd></div>
                <div>
                  <dt>Email verification</dt>
                  <dd>{dUser.emailVerified
                    ? `Verified${dUser.emailVerifiedAt ? ` · ${fmtDay(dUser.emailVerifiedAt)}` : ''}${dUser.emailVerifiedBy ? ` · by ${dUser.emailVerifiedBy}` : ''}`
                    : 'Not verified'}</dd>
                </div>
                <div><dt>Account status</dt><dd>{String(dUser.status || 'active').replace(/_/g, ' ')}</dd></div>
                {dUser.suspendedAt && (
                  <div>
                    <dt>Suspended</dt>
                    <dd>{fmtKarachi(dUser.suspendedAt)} by {dUser.suspendedBy || 'admin'}
                      {dUser.suspensionReason ? ` — ${dUser.suspensionReason}` : ''}</dd>
                  </div>
                )}
                {dUser.deletedAt && (
                  <div><dt>Deleted</dt><dd>{fmtKarachi(dUser.deletedAt)} by {dUser.deletedBy || 'admin'} (anonymized)</dd></div>
                )}
              </dl>
            </DrawerSection>

            <DrawerSection title="Recent orders">
              {!detail.orders?.length ? (
                <p className="drw-text">No orders yet — this customer has not purchased.</p>
              ) : (
                <ul className="drw-timeline">
                  {detail.orders.slice(0, 6).map((o) => (
                    <li key={o._id}>
                      <div className="drw-ev">
                        <Link href={`/admin/orders/${o._id}`} className="ci-contact-link">{o.orderNumber}</Link>
                        {' · '}{fmtPKR(o.total)}
                      </div>
                      <div className="drw-ev-meta" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 4 }}>
                        <Badge value={o.status} />
                        <Badge value={o.paymentStatus} />
                        <span>{fmtKarachi(o.createdAt)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {detail.orders?.length > 6 && (
                <p className="admB-note">Showing the 6 most recent of {detail.orders.length} orders — full history is on the profile.</p>
              )}
            </DrawerSection>

            <DrawerSection title="Admin notes">
              {dUser.notes && (
                <div className="ci-note"><p>{dUser.notes}</p><small>Legacy note</small></div>
              )}
              {(dUser.adminNotes || []).slice().reverse().map((n, i) => (
                <div key={n._id || i} className="ci-note">
                  <p>{n.body}</p>
                  <small>{n.authorEmail} ({String(n.authorRole || '').replace(/_/g, ' ')}) · {fmtKarachi(n.at)}</small>
                </div>
              ))}
              {!dUser.notes && !(dUser.adminNotes || []).length && (
                <p className="drw-text">No admin notes yet.</p>
              )}
              {dCaps.note && !deleted && (
                <div style={{ marginTop: 12 }}>
                  <label className="admB-label" htmlFor="ci-note-input">Add note (staff only)</label>
                  <textarea id="ci-note-input" className="admB-textarea" rows={3} value={note} maxLength={2000}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Preferences, sizing, service history…" />
                  <button type="button" className="admB-btn is-emerald" style={{ marginTop: 10 }}
                    disabled={busy || note.trim().length < 2}
                    onClick={async () => { const r = await runSingle('add_note', { note }); if (r) setNote(''); }}>
                    {busy ? 'Saving…' : 'Add note'}
                  </button>
                </div>
              )}
            </DrawerSection>

            <DrawerSection title="Actions">
              <div className="drw-actions">
                {!dUser.emailVerified && !deleted && dCaps.markVerified && (
                  <button type="button" className="admB-btn" disabled={busy}
                    onClick={() => setConfirm({ kind: 'mark_verified', user: dUser })}>
                    <BadgeCheck size={15} /> Mark email verified
                  </button>
                )}
                {!dUser.emailVerified && !deleted && dCaps.resendVerify && (
                  <button type="button" className="admB-btn" disabled={busy}
                    onClick={() => act(setBusy,
                      () => api(`/api/admin/customers/${drawerRow._id}/resend-verify`, { method: 'POST', body: {} }),
                      (res) => res.message).then((r) => r && fetchDetail(drawerRow._id))}>
                    <Mail size={15} /> {busy ? 'Sending…' : 'Resend verification code'}
                  </button>
                )}
                {dUser.status !== 'suspended' && !deleted && dCaps.suspend && (
                  <button type="button" className="admB-btn" disabled={busy}
                    onClick={() => setConfirm({ kind: 'suspend', user: dUser, reason: '' })}>
                    <ShieldOff size={15} /> Suspend customer
                  </button>
                )}
                {dUser.status === 'suspended' && dCaps.reactivate && (
                  <button type="button" className="admB-btn is-emerald" disabled={busy}
                    onClick={() => setConfirm({ kind: 'reactivate', user: dUser })}>
                    <RotateCcw size={15} /> Reactivate customer
                  </button>
                )}
              </div>
              {!deleted && dCaps.delete && (
                <div className="drw-danger-zone" style={{ marginTop: 14 }}>
                  <p>
                    <TriangleAlert size={14} style={{ verticalAlign: -2 }} /> Deleting anonymizes personal
                    data and blocks login. Orders and payment records are preserved.
                  </p>
                  <button type="button" className="admB-btn is-danger" disabled={busy}
                    onClick={() => setConfirm({ kind: 'delete', user: dUser })}>
                    <Trash2 size={15} /> Delete &amp; anonymize
                  </button>
                </div>
              )}
              {deleted && (
                <p className="drw-text" style={{ marginTop: 10 }}>
                  <ShieldCheck size={14} style={{ verticalAlign: -2 }} /> This account was deleted and
                  anonymized. Orders remain preserved.
                </p>
              )}
            </DrawerSection>
          </>
        ) : null}
      </Drawer>

      {confirm && confirmCopy && (
        <Modal title={confirmCopy.title} onClose={() => !busy && setConfirm(null)}>
          <p style={{ lineHeight: 1.65 }}>{confirmCopy.body}</p>
          {confirm.kind === 'suspend' && (
            <div>
              <label className="admB-label" htmlFor="ci-suspend-reason">Reason (optional, staff only)</label>
              <input id="ci-suspend-reason" className="admB-input" maxLength={500} value={confirm.reason || ''}
                onChange={(e) => setConfirm({ ...confirm, reason: e.target.value })}
                placeholder="e.g. repeated fraudulent orders" />
            </div>
          )}
          <div className="flex gap" style={{ flexWrap: 'wrap', marginTop: 18 }}>
            <button type="button" className={confirmCopy.danger ? 'btn btn-danger' : 'btn btn-gold'}
              disabled={busy} onClick={confirmCopy.run}>
              {busy ? 'Working…' : confirmCopy.cta}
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
