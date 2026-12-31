'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { api, act, toast, Badge, Empty, Field, PageHead, Pagination, Modal, fmtDate } from './ui';
import { fmtPKR } from '@/lib/utils';

const METHODS = [
  ['bank_transfer', 'Bank transfer (manual)'],
  ['cash', 'Cash (manual)'],
  ['store_credit', 'Store credit'],
  ['cod_manual', 'COD cash returned (manual)'],
];
const STATUS_LABELS = {
  requested: 'requested', approved: 'approved · payout pending', rejected: 'rejected',
  refunded: 'refunded (manual)', cancelled: 'cancelled',
};
const FILTERS = [['all', 'All'], ['requested', 'Requested'], ['approved', 'Approved'],
  ['refunded', 'Refunded'], ['rejected', 'Rejected'], ['cancelled', 'Cancelled']];

export default function RefundsClient() {
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [actionFor, setActionFor] = useState(null); // { refund, action }

  const load = useCallback(async (p = 1, f = filter, query = q) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: p, limit: 20, status: f });
      if (query) qs.set('q', query);
      const d = await api(`/api/admin/refunds?${qs}`);
      setRows(d.rows); setStats(d.stats || {}); setTotal(d.total);
      setPages(d.pages); setPage(d.page);
    } catch (e) { toast(e.message, 'error'); }
    setLoading(false);
  }, [filter, q]);
  useEffect(() => { load(1, 'all', ''); }, []); // eslint-disable-line

  async function doAction(refund, action, extra = {}) {
    const r = await act(setBusy,
      () => api(`/api/admin/refunds/${refund._id}`, { method: 'PATCH', body: { action, ...extra } }),
      (res) => res.message);
    if (r) { setActionFor(null); load(page); }
  }

  const statCards = [
    ['Awaiting review', stats.requested?.count || 0, fmtPKR(stats.requested?.amount || 0)],
    ['Approved · payout pending', stats.approved?.count || 0, fmtPKR(stats.approved?.amount || 0)],
    ['Refunded (manual payouts)', stats.refunded?.count || 0, fmtPKR(stats.refunded?.amount || 0)],
    ['Rejected', stats.rejected?.count || 0, fmtPKR(stats.rejected?.amount || 0)],
  ];

  return (
    <div>
      <PageHead eyebrow="Commerce" title="Refunds"
        sub="Manual refund queue — AUREVÉ has no payment gateway, so approved refunds are paid out by bank transfer or cash and recorded here.">
        <button type="button" className="btn btn-gold" onClick={() => setShowCreate(true)}>+ New refund</button>
      </PageHead>

      <div className="stat-grid" style={{ marginBottom: 18 }}>
        {statCards.map(([label, count, amount]) => (
          <div key={label} className="stat-card">
            <p className="muted">{label}</p><h2>{count}</h2>
            <p className="muted" style={{ fontSize: 12 }}>{amount} total</p>
          </div>
        ))}
      </div>

      <div className="card">
        <form className="adm-toolbar" onSubmit={(e) => { e.preventDefault(); load(1); }}>
          <input className="input" placeholder="Search order number, customer, reason…"
            value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260 }} />
          <button className="btn btn-ghost btn-sm" type="submit">Search</button>
          <span className="muted" style={{ fontSize: 13 }}>{total} refund(s)</span>
        </form>
        <div className="tabs" style={{ marginBottom: 14 }}>
          {FILTERS.map(([v, l]) => (
            <button key={v} type="button" className={`tab ${filter === v ? 'active' : ''}`}
              onClick={() => { setFilter(v); load(1, v, q); }}>{l}</button>
          ))}
        </div>

        {loading ? <div className="skeleton" style={{ height: 220 }} />
          : !rows.length ? <Empty text="No refunds here yet. Customer refund requests and admin-created refunds will appear in this queue." />
          : (
            <div className="table-wrap"><table className="tbl">
              <thead><tr>
                <th>Order</th><th>Customer</th><th>Amount</th><th>Method</th>
                <th>Status</th><th>Requested</th><th>Actions</th>
              </tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <Link href={`/admin/orders/${r.orderId}`} className="gold">{r.orderNumber}</Link>
                      <div className="muted" style={{ fontSize: 12 }}>{r.reason}</div>
                      {r.reference && <div className="muted" style={{ fontSize: 12 }}>Ref: {r.reference}</div>}
                    </td>
                    <td>{r.customer?.name || '—'}<div className="muted" style={{ fontSize: 12 }}>{r.customer?.email}</div></td>
                    <td><strong>{fmtPKR(r.amount)}</strong></td>
                    <td>{METHODS.find(([v]) => v === r.method)?.[1] || r.method}</td>
                    <td>
                      <Badge value={r.status} />
                      <div className="muted" style={{ fontSize: 12 }}>{STATUS_LABELS[r.status]}</div>
                      {r.adminNote && <div className="muted" style={{ fontSize: 12 }}>{r.adminNote}</div>}
                    </td>
                    <td>{fmtDate(r.createdAt)}<div className="muted" style={{ fontSize: 12 }}>by {r.requestedBy}</div></td>
                    <td><div className="flex gap" style={{ flexWrap: 'wrap' }}>
                      {r.status === 'requested' && (<>
                        <button type="button" className="btn btn-gold btn-sm" disabled={busy}
                          onClick={() => doAction(r, 'approve')}>{busy ? '…' : 'Approve'}</button>
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                          onClick={() => setActionFor({ refund: r, action: 'reject' })}>Reject</button>
                      </>)}
                      {r.status === 'approved' && (
                        <button type="button" className="btn btn-gold btn-sm" disabled={busy}
                          onClick={() => setActionFor({ refund: r, action: 'mark_refunded' })}>
                          Mark refunded (paid out)
                        </button>
                      )}
                      {(r.status === 'requested' || r.status === 'approved') && (
                        <button type="button" className="btn btn-ghost btn-sm" disabled={busy}
                          onClick={() => setActionFor({ refund: r, action: 'cancel' })}>Cancel</button>
                      )}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        <Pagination page={page} pages={pages} onPage={(p) => load(p)} />
      </div>

      {showCreate && (
        <CreateRefundModal busy={busy} setBusy={setBusy}
          onClose={() => setShowCreate(false)}
          onCreated={() => { setShowCreate(false); load(1, 'all', ''); setFilter('all'); }} />
      )}
      {actionFor && (
        <RefundActionModal {...actionFor} busy={busy}
          onClose={() => setActionFor(null)}
          onConfirm={(extra) => doAction(actionFor.refund, actionFor.action, extra)} />
      )}
    </div>
  );
}

function CreateRefundModal({ busy, setBusy, onClose, onCreated }) {
  const [orderQ, setOrderQ] = useState('');
  const [orders, setOrders] = useState([]);
  const [order, setOrder] = useState(null); // refundable snapshot
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('bank_transfer');
  const [searching, setSearching] = useState(false);

  async function searchOrders(e) {
    e.preventDefault();
    if (!orderQ.trim()) return;
    setSearching(true);
    try {
      const d = await api(`/api/admin/orders?q=${encodeURIComponent(orderQ.trim())}&limit=8`);
      setOrders(d.rows);
      if (!d.rows.length) toast('No orders match that search', 'error');
    } catch (err) { toast(err.message, 'error'); }
    setSearching(false);
  }
  async function pick(o) {
    try {
      const d = await api(`/api/admin/refunds?orderId=${o._id}`);
      setOrder(d); setOrders([]);
      setAmount(String(d.refundable || ''));
    } catch (err) { toast(err.message, 'error'); }
  }
  async function submit(e) {
    e.preventDefault();
    const r = await act(setBusy, () => api('/api/admin/refunds', {
      method: 'POST',
      body: { orderId: order.order.id, amount: Number(amount), reason, method },
    }), (res) => res.message);
    if (r) onCreated();
  }

  return (
    <Modal title="New refund" onClose={onClose} wide>
      <p className="muted" style={{ marginTop: 0 }}>
        Tie the refund to a real order. It starts as <strong>requested</strong> — approve it,
        pay the customer manually (bank/cash), then mark it refunded with the reference.
      </p>
      {!order ? (
        <form onSubmit={searchOrders}>
          <Field label="Find the order (number, customer name, email or phone)">
            <div className="flex gap">
              <input className="input" value={orderQ} onChange={(e) => setOrderQ(e.target.value)}
                placeholder="e.g. AUR-…" style={{ flex: 1 }} />
              <button type="submit" className="btn btn-gold" disabled={searching}>
                {searching ? 'Searching…' : 'Search'}
              </button>
            </div>
          </Field>
          <div style={{ display: 'grid', gap: 8 }}>
            {orders.map((o) => (
              <button key={o._id} type="button" className="btn btn-ghost" style={{ justifyContent: 'space-between' }}
                onClick={() => pick(o)}>
                <span>{o.orderNumber} · {o.customer?.name} · {o.status}</span>
                <strong>{fmtPKR(o.total)}</strong>
              </button>
            ))}
          </div>
        </form>
      ) : (
        <form onSubmit={submit}>
          <p>
            <strong>{order.order.orderNumber}</strong> · {order.order.customer?.name} ·{' '}
            total {fmtPKR(order.orderTotal)} · refundable <strong>{fmtPKR(order.refundable)}</strong>
            {order.committed > 0 && <> ({fmtPKR(order.committed)} already approved/refunded)</>}
            <br />
            <span className="muted" style={{ fontSize: 13 }}>
              {order.paidState === 'paid' ? 'Payment was collected for this order.'
                : order.paidState === 'cod_delivered' ? 'COD order delivered — cash should have been collected on delivery.'
                : 'No payment is recorded as collected for this order yet — only refund money actually taken, and say so in the reason.'}
            </span>
          </p>
          <div className="grid-2">
            <Field label={`Refund amount (PKR, max ${fmtPKR(order.refundable)})`}>
              <input className="input" type="number" min="1" max={order.refundable} required
                value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="Payout method (manual)">
              <select className="select" value={method} onChange={(e) => setMethod(e.target.value)}>
                {METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Reason *">
            <textarea className="textarea" rows={3} required value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Watch returned within 14 days, unworn" />
          </Field>
          <div className="flex gap" style={{ flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-gold" disabled={busy || !order.refundable}>
              {busy ? 'Creating…' : 'Create refund request'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setOrder(null)}>Choose another order</button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function RefundActionModal({ refund, action, busy, onClose, onConfirm }) {
  const [note, setNote] = useState('');
  const [reference, setReference] = useState('');
  const titles = {
    reject: 'Reject this refund request?',
    cancel: 'Cancel this refund?',
    mark_refunded: 'Mark as refunded (manual payout)',
  };
  return (
    <Modal title={titles[action]} onClose={onClose}>
      <p style={{ marginTop: 0 }}>
        <strong>{fmtPKR(refund.amount)}</strong> for order <strong>{refund.orderNumber}</strong>{' '}
        ({refund.customer?.name}). The customer is notified of the new status in their account.
      </p>
      {action === 'mark_refunded' && (
        <p className="muted">
          Only confirm once the money has actually been handed back
          ({METHODS.find(([v]) => v === refund.method)?.[1] || refund.method}).
          This records a manual payout — no gateway is involved.
        </p>
      )}
      {action === 'mark_refunded' && (
        <Field label="Payout reference (bank transaction id / receipt no.)">
          <input className="input" value={reference} onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. FT-2026-12345" />
        </Field>
      )}
      <Field label={action === 'reject' ? 'Reason shown to the customer' : 'Note (optional, shown to the customer)'}>
        <textarea className="textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="flex gap" style={{ flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-gold" disabled={busy}
          onClick={() => onConfirm({ note, reference })}>
          {busy ? 'Working…' : action === 'mark_refunded' ? 'Confirm payout' : 'Confirm'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Back</button>
      </div>
    </Modal>
  );
}
