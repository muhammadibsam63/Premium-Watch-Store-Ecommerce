'use client';
import { useEffect, useRef } from 'react';
import gsap from 'gsap';

const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const fmtDate = (d) => d
  ? new Date(d).toLocaleDateString('en-PK', { day: 'numeric', month: 'short' })
  : '';

/* Delivery timeline — honest mapping from real backend order states:
     pending    -> ORDER PLACED
     confirmed  -> CONFIRMED
     processing -> PROCESSING   (packed also sits here: still at the atelier,
                                 shown as "Packed — awaiting dispatch")
     shipped    -> DISPATCHED
     out_for_delivery -> OUT FOR DELIVERY (admin-set backend state)
     delivered  -> DELIVERED
   Cancelled / returned / refunded / return-requested show their real end
   state instead of a fabricated journey. Dates under reached stages come
   from the order's own statusHistory. */
const STAGES = [
  { key: 'placed', label: 'Order placed', states: ['pending'] },
  { key: 'confirmed', label: 'Confirmed', states: ['confirmed'] },
  { key: 'processing', label: 'Processing', states: ['processing', 'packed'] },
  { key: 'dispatched', label: 'Dispatched', states: ['shipped'] },
  { key: 'out', label: 'Out for delivery', states: ['out_for_delivery'] },
  { key: 'delivered', label: 'Delivered', states: ['delivered'] },
];

export function stageIndex(status) {
  if (status === 'delivered') return STAGES.length - 1;
  const i = STAGES.findIndex((s) => s.states.includes(status));
  return i < 0 ? 0 : i;
}

export default function OrderSteps({ order }) {
  const ref = useRef(null);
  const status = order?.status || 'pending';

  useEffect(() => {
    if (!ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo('.acct-steps-fill', { scaleX: 0 },
        { scaleX: 1, duration: 1.1, ease: 'power3.out', delay: 0.15 });
      gsap.fromTo('.acct-steps li.done, .acct-steps li.current',
        { scale: 0.92, opacity: 0.4 },
        { scale: 1, opacity: 1, duration: 0.6, stagger: 0.12, ease: 'back.out(1.6)', clearProps: 'transform,opacity' });
    }, ref);
    return () => ctx.revert();
  }, [status]);

  if (['cancelled', 'returned', 'refunded'].includes(status)) {
    return (
      <p className="acct-muted" style={{ margin: '0.8rem 0 0' }}>
        <span className="badge acct-badge-bad">{titleCase(status)}</span>{' '}
        This order is {titleCase(status).toLowerCase()}. Contact the atelier if you need help.
      </p>
    );
  }
  const idx = stageIndex(status === 'return_requested' ? 'delivered' : status);
  const history = order?.statusHistory || [];
  const dateFor = (stage) => {
    if (stage.key === 'placed') return order?.createdAt;
    const hit = [...history].reverse().find((h) => stage.states.includes(h.status));
    return hit?.at;
  };
  const fillPct = idx <= 0 ? 0 : (idx / (STAGES.length - 1)) * 100;
  return (
    <div ref={ref}>
      <ol className="acct-steps" aria-label={`Order status: ${titleCase(status)}`}>
        <span className="acct-steps-track" aria-hidden="true">
          <span className="acct-steps-fill" style={{ width: `${fillPct}%` }} />
        </span>
        {STAGES.map((s, i) => {
          const done = i < idx || status === 'delivered';
          const current = i === idx && status !== 'delivered';
          const at = done || current ? dateFor(s) : null;
          return (
            <li key={s.key} className={done ? 'done' : current ? 'current' : ''}
              aria-current={current ? 'step' : undefined}>
              <span className="st-label">{s.label}</span>
              {s.key === 'processing' && status === 'packed' && current
                ? <span className="st-sub">Packed</span>
                : at ? <span className="st-sub">{fmtDate(at)}</span> : null}
            </li>
          );
        })}
      </ol>
      {status === 'return_requested' ? (
        <p className="acct-muted acct-small" style={{ margin: '.5rem 0 0' }}>
          <span className="badge acct-badge-due">Return requested</span>{' '}
          Your return request is with the atelier.
        </p>
      ) : null}
    </div>
  );
}
