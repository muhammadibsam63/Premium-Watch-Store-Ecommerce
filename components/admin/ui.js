'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, TriangleAlert, X, ShieldCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiUrl, guestHeaders } from '@/lib/api.js';

/* ---------- Toast system (global event based) ---------- */
export function toast(message, type = 'success') {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('aureve-toast', { detail: { message: String(message), type, id: Date.now() + Math.random() } }));
}
export function Toasts() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const on = (e) => {
      const t = e.detail;
      setItems((s) => [...s.slice(-4), t]);
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== t.id)), 5200);
    };
    window.addEventListener('aureve-toast', on);
    return () => window.removeEventListener('aureve-toast', on);
  }, []);
  return (
    <div className="admin-toasts" aria-live="polite" aria-atomic="false">
      {items.map((t) => (
        <div key={t.id} className={`toast${t.type === 'error' ? ' is-error' : ''}`} role={t.type === 'error' ? 'alert' : 'status'}>
          {t.type === 'error' ? <TriangleAlert size={17} /> : <Check size={17} />}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- API helper: throws Error with server reason ---------- */
export async function api(url, opts = {}) {
  const res = await fetch(apiUrl(url), {
    method: opts.method || 'GET',
    credentials: 'include',
    headers: {
      ...guestHeaders(),
      ...(opts.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(opts.headers || {}),
    },
    body: opts.body == null ? undefined : (opts.body instanceof FormData ? opts.body : JSON.stringify(opts.body)),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-json */ }
  if (!res.ok) throw new Error(json?.error || `Request failed (${res.status})`);
  return json?.data ?? json;
}

/* Run an async action with busy state + toast. Returns result or null. */
export async function act(setBusy, fn, successMsg) {
  setBusy?.(true);
  try {
    const r = await fn();
    if (successMsg) toast(typeof successMsg === 'function' ? successMsg(r) : successMsg);
    return r;
  } catch (e) {
    toast(e.message || 'Something went wrong', 'error');
    return null;
  } finally { setBusy?.(false); }
}

export const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
export const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

export function downloadCSV(filename, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = rows.map((r) => r.map(esc).join(',')).join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  URL.revokeObjectURL(a.href);
  toast(`Exported ${filename}`);
}

export function CsvButton({ filename, rows, label = 'Export CSV', className = 'btn btn-ghost btn-sm' }) {
  return <button type="button" className={className} onClick={() => downloadCSV(filename, rows)}>{label}</button>;
}

const BADGE = {
  published: 'badge-green', approved: 'badge-green', delivered: 'badge-green', active: 'badge-green', paid: 'badge-green',
  subscribed: 'badge-green', resolved: 'badge-green', answered: 'badge-green', sent: 'badge-green', cod_collected: 'badge-green',
  cancelled: 'badge-red', rejected: 'badge-red', suspended: 'badge-red', failed: 'badge-red', archived: 'badge-red',
  hidden: 'badge-red', refunded: 'badge-red', returned: 'badge-red', unsubscribed: 'badge-red',
  pending: 'badge-gold', draft: 'badge-gold', new: 'badge-gold', low: 'badge-gold', cod_pending: 'badge-gold',
  requested: 'badge-gold', read: 'badge-green', featured: 'badge-green',
};
export function Badge({ value }) {
  const v = String(value ?? '—');
  return <span className={`badge ${BADGE[v] || ''}`}>{v.replace(/_/g, ' ')}</span>;
}

export function PageHead({ eyebrow, title, sub, children }) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {children && <div className="flex gap" style={{ flexWrap: 'wrap' }}>{children}</div>}
    </div>
  );
}

export function Empty({ text = 'Nothing here yet.' }) {
  return <div className="empty">{text}</div>;
}

export function Field({ label, children, hint }) {
  return (
    <div className="field">
      <label className="label">{label}</label>
      {children}
      {hint && <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>{hint}</p>}
    </div>
  );
}

/* Portal modal: Escape to close, focus trapped, focus restored, scroll locked. */
export function Modal({ title, onClose, children, wide }) {
  const boxRef = useRef(null);
  useEffect(() => {
    const prevFocus = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const box = boxRef.current;
    const focusables = () => [...(box?.querySelectorAll(
      'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])') || [])]
      .filter((el) => el.offsetParent !== null);
    (focusables().find((el) => el.tagName !== 'BUTTON') || focusables()[0])?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
      if (e.key === 'Tab') {
        const f = focusables();
        if (!f.length) return;
        const first = f[0]; const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [onClose]);
  return createPortal(
    <div className="admin-modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={boxRef} className={`admin-modal${wide ? ' is-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="adm-modal-head">
          <div>
            <p className="eyebrow" style={{ marginBottom: 4 }}>AUREVÉ Admin</p>
            <h2>{title}</h2>
          </div>
          <button type="button" className="adm-modal-x" onClick={onClose} aria-label="Close dialog"><X size={17} /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function Pagination({ page, pages, onPage }) {
  if (pages <= 1) return null;
  const nums = [];
  for (let n = 1; n <= pages; n++) {
    if (n === 1 || n === pages || Math.abs(n - page) <= 1) nums.push(n);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  }
  return (
    <nav className="pagination" aria-label="Pagination">
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
        <ChevronLeft size={16} /> Prev
      </button>
      {nums.map((n, i) => (n === '…'
        ? <span key={`gap-${i}`} className="muted" aria-hidden="true">…</span>
        : (
          <button key={n} type="button" className={n === page ? 'active' : ''}
            aria-current={n === page ? 'page' : undefined} onClick={() => onPage(n)}>{n}</button>
        )))}
      <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
        Next <ChevronRight size={16} />
      </button>
    </nav>
  );
}

export function DeniedPanel({ perm, role }) {
  return (
    <div className="card" style={{ maxWidth: 640, margin: '48px auto', textAlign: 'center', padding: 40 }}>
      <ShieldCheck size={34} style={{ color: 'var(--gold)', margin: '0 auto 10px' }} />
      <p className="eyebrow">Access restricted</p>
      <h1 style={{ margin: '10px 0' }}>Your role cannot access {perm}</h1>
      <p className="muted">You are signed in as <strong className="gold">{String(role || '').replace(/_/g, ' ')}</strong>. Ask a super admin to grant the “{perm}” permission if you need this section.</p>
      <a className="btn btn-gold" href="/admin" style={{ marginTop: 18 }}>Back to dashboard</a>
    </div>
  );
}

export function PrintButton({ label = 'Print', className = 'btn btn-ghost btn-sm' }) {
  return <button type="button" className={className} onClick={() => window.print()}>{label}</button>;
}
export function RangeTabs({ range, base }) {
  const opts = [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['all', 'All time']];
  return (
    <div className="tabs">
      {opts.map(([v, l]) => (
        <a key={v} href={`${base}?range=${v}`} className={`tab ${String(range) === v ? 'active' : ''}`}>{l}</a>
      ))}
    </div>
  );
}
