import { ORDER_FLOW } from '@/lib/utils.js';

const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/* Horizontal delivery timeline for an order (overview widget + tracking).
   Cancelled/returned/refunded orders show their honest end state instead. */
export default function OrderSteps({ order }) {
  const status = order?.status || 'pending';
  if (['cancelled', 'returned', 'refunded'].includes(status)) {
    return (
      <p className="acct-muted" style={{ margin: '0.8rem 0 0' }}>
        <span className="badge acct-badge-bad">{titleCase(status)}</span>{' '}
        This order is {titleCase(status).toLowerCase()}. Contact the atelier if you need help.
      </p>
    );
  }
  const idx = Math.max(0, ORDER_FLOW.indexOf(status === 'return_requested' ? 'delivered' : status));
  return (
    <ol className="acct-steps" aria-label={`Order status: ${titleCase(status)}`}>
      {ORDER_FLOW.map((s, i) => (
        <li key={s} className={i < idx ? 'done' : i === idx ? 'current' : ''}
          aria-current={i === idx ? 'step' : undefined}>
          {titleCase(s)}
        </li>
      ))}
    </ol>
  );
}
