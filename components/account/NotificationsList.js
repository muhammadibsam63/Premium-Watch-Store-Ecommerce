'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { post, toast, fmtDate } from '@/components/checkout/ui.js';

/* Notifications with honest category filters derived from each alert's own
   title/body/link (order, shipping, payment, account). */
const FILTERS = [
  ['all', 'All'],
  ['orders', 'Orders'],
  ['shipping', 'Shipping'],
  ['payments', 'Payments'],
  ['account', 'Account'],
];
function categoryOf(n) {
  const text = `${n.title || ''} ${n.body || ''} ${n.href || ''}`.toLowerCase();
  if (/payment|paid|refund|cash on delivery|cod/.test(text)) return 'payments';
  if (/shipped|shipping|delivered|delivery|tracking|courier|dispatch|on its way/.test(text)) return 'shipping';
  if (/order|aur-/.test(text)) return 'orders';
  return 'account';
}
const ICONS = {
  orders: 'fa-solid fa-box-open', shipping: 'fa-solid fa-truck-fast',
  payments: 'fa-solid fa-receipt', account: 'fa-solid fa-shield-halved',
};

export default function NotificationsList({ initial = [] }) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const unread = list.filter((n) => !n.read).length;
  const visible = filter === 'all' ? list : list.filter((n) => categoryOf(n) === filter);

  async function mark(id) {
    setBusy(true);
    try {
      await post('/api/account/notifications', id ? { id } : {});
      setList((s) => s.map((n) => (!id || n._id === id ? { ...n, read: true } : n)));
      toast(id ? 'Marked as read.' : 'All notifications marked as read.');
      router.refresh();
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }

  if (!list.length) return (
    <div className="empty acct-reveal">
      <i className="fa-regular fa-bell" aria-hidden="true" />
      <p>No notifications yet. Order, payment, shipping and account alerts will appear here.</p>
      <a className="btn btn-gold" href="/shop">Explore the Collection</a>
    </div>
  );
  return (
    <div>
      <div className="acct-filter acct-reveal" role="tablist" aria-label="Filter notifications">
        {FILTERS.map(([key, label]) => {
          const count = key === 'all' ? list.length : list.filter((n) => categoryOf(n) === key).length;
          return (
            <button key={key} type="button" role="tab" aria-selected={filter === key}
              className={filter === key ? 'active' : undefined} onClick={() => setFilter(key)}>
              {label} ({count})
            </button>
          );
        })}
      </div>
      {unread ? (
        <button type="button" className="btn btn-ghost" disabled={busy} aria-busy={busy}
          onClick={() => mark(null)} style={{ marginBottom: 16 }}>
          <i className="fa-solid fa-check-double" aria-hidden="true" />
          {busy ? 'Working…' : `Mark all as read (${unread})`}
        </button>
      ) : null}
      {!visible.length ? (
        <div className="empty acct-reveal">
          <i className="fa-regular fa-bell" aria-hidden="true" />
          <p>No {filter} notifications yet.</p>
        </div>
      ) : (
        <div className="acct-notifs">
          {visible.map((n) => (
            <article key={n._id} className={`card acct-notif-card acct-reveal ${n.read ? 'read' : 'unread'}`}>
              <div className="top">
                <strong>
                  <i className={ICONS[categoryOf(n)]} aria-hidden="true" style={{ color: 'var(--gold-muted)', marginRight: 9 }} />
                  {n.title || 'Notification'}
                  {!n.read ? <span className="badge badge-gold" style={{ marginLeft: 8 }}>New</span> : null}
                </strong>
                <span className="when">{fmtDate(n.createdAt)}</span>
              </div>
              {n.body ? <p className="body">{n.body}</p> : null}
              {(n.href || !n.read) ? (
                <div className="acts">
                  {n.href ? <a className="btn btn-ghost" href={n.href}>View</a> : null}
                  {!n.read ? (
                    <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => mark(n._id)}>
                      Mark as read
                    </button>
                  ) : null}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
