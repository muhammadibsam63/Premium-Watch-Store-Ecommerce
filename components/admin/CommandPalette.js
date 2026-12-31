'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search, Package, Users, ShoppingBag, Layers, Receipt, PlusCircle,
  BarChart3, Warehouse, CornerDownLeft, LoaderCircle,
} from 'lucide-react';
import { api } from './ui';
import { fmtPKR } from '@/lib/utils';

/* AUREVÉ Command Palette (Ctrl/Cmd+K).
   Searches live admin APIs — products, users, orders, collections —
   only for modules the signed-in role may open (the APIs re-enforce the
   same permission server-side). Reports are destinations on the existing
   Reports module. Quick actions are permission-filtered the same way.
   Keyboard: ↑/↓ move, Enter open, Escape close. */

const ACTIONS = [
  { id: 'act-add-product', group: 'Actions', label: 'Add Product', meta: 'Create a new timepiece', href: '/admin/products/new', perm: 'products', Icon: PlusCircle, keywords: 'add create new product watch' },
  { id: 'act-create-collection', group: 'Actions', label: 'Create Collection', meta: 'Open collections to add one', href: '/admin/collections', perm: 'collections', Icon: Layers, keywords: 'create new collection' },
  { id: 'act-view-orders', group: 'Actions', label: 'View Orders', meta: 'Fulfilment queue', href: '/admin/orders', perm: 'orders', Icon: ShoppingBag, keywords: 'view orders fulfilment' },
  { id: 'act-analytics', group: 'Actions', label: 'Open Analytics', meta: 'Store performance', href: '/admin/analytics', perm: 'analytics', Icon: BarChart3, keywords: 'open analytics performance' },
  { id: 'act-inventory', group: 'Actions', label: 'Manage Inventory', meta: 'Stock levels & thresholds', href: '/admin/inventory', perm: 'inventory', Icon: Warehouse, keywords: 'manage inventory stock' },
];

const REPORTS = [
  { id: 'rep-sales', group: 'Reports', label: 'Sales report', meta: 'Daily revenue · Reports', href: '/admin/reports', perm: 'reports', Icon: Receipt, keywords: 'sales revenue report' },
  { id: 'rep-orders', group: 'Reports', label: 'Orders report', meta: 'Order export · Reports', href: '/admin/reports', perm: 'reports', Icon: Receipt, keywords: 'orders report export' },
  { id: 'rep-customers', group: 'Reports', label: 'Customers report', meta: 'Customer export · Reports', href: '/admin/reports', perm: 'reports', Icon: Receipt, keywords: 'customers report export' },
  { id: 'rep-inventory', group: 'Reports', label: 'Inventory report', meta: 'Stock export · Reports', href: '/admin/reports', perm: 'reports', Icon: Receipt, keywords: 'inventory stock report' },
];

const matches = (item, q) => !q
  || `${item.label} ${item.meta || ''} ${item.keywords || ''}`.toLowerCase().includes(q);

export default function CommandPalette({ open, onClose, perms = [] }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [partialError, setPartialError] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const seq = useRef(0);

  const can = useCallback(
    (p) => perms.includes('*') || perms.includes(p),
    [perms],
  );

  const q = query.trim().toLowerCase();
  const staticItems = useMemo(
    () => [...ACTIONS, ...(q ? REPORTS : [])]
      .filter((i) => can(i.perm) && matches(i, q)),
    [can, q],
  );
  const items = useMemo(
    () => (q ? [...results, ...staticItems] : staticItems),
    [q, results, staticItems],
  );

  /* Open: reset, focus, lock scroll, restore focus on close. */
  useEffect(() => {
    if (!open) return undefined;
    const prevFocus = document.activeElement;
    setQuery(''); setResults([]); setActive(0); setPartialError(false);
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      clearTimeout(t);
      document.body.style.overflow = prevOverflow;
      if (prevFocus?.focus) prevFocus.focus();
    };
  }, [open ]);

  useEffect(() => { setActive(0); }, [query, results.length]);

  /* Debounced live search across permission-allowed modules. */
  useEffect(() => {
    if (!open) return undefined;
    const term = query.trim();
    if (term.length < 2) { setResults([]); setLoading(false); return undefined; }
    const mine = ++seq.current;
    setLoading(true);
    const timer = setTimeout(async () => {
      const enc = encodeURIComponent(term);
      const jobs = [];
      if (can('products')) {
        jobs.push(api(`/api/admin/products?q=${enc}&limit=5`).then((d) => (d.rows || []).map((p) => ({
          id: `product-${p._id}`, group: 'Products', label: p.name,
          meta: `${p.sku || p.slug} · ${fmtPKR(p.salePrice && p.salePrice < p.price ? p.salePrice : p.price)} · ${p.stock ?? 0} in stock · ${p.status}`,
          href: `/admin/products/${p._id}`, Icon: Package,
          image: p.images?.[0]?.url || '',
        }))));
      }
      if (can('users')) {
        jobs.push(api(`/api/admin/users?q=${enc}&limit=5`).then((d) => (d.rows || []).map((u) => ({
          id: `user-${u._id}`, group: 'Users', label: u.name,
          meta: `${u.email} · ${String(u.status || 'active').replace(/_/g, ' ')}`,
          href: `/admin/users/${u._id}`, Icon: Users,
        }))));
      }
      if (can('orders')) {
        jobs.push(api(`/api/admin/orders?q=${enc}&limit=5`).then((d) => (d.rows || []).map((o) => ({
          id: `order-${o._id}`, group: 'Orders', label: o.orderNumber || 'Order',
          meta: `${o.customer?.name || 'Customer'} · ${fmtPKR(o.total)} · ${String(o.status || '').replace(/_/g, ' ')}`,
          href: `/admin/orders/${o._id}`, Icon: ShoppingBag,
        }))));
      }
      if (can('collections')) {
        jobs.push(api(`/api/admin/collections?q=${enc}&limit=5`).then((d) => (d.rows || []).map((c) => ({
          id: `collection-${c._id}`, group: 'Collections', label: c.name,
          meta: c.tagline || c.slug, href: '/admin/collections', Icon: Layers,
          image: c.image || '',
        }))));
      }
      const settled = await Promise.allSettled(jobs);
      if (seq.current !== mine) return;
      setPartialError(settled.some((s) => s.status === 'rejected'));
      setResults(settled.flatMap((s) => (s.status === 'fulfilled' ? s.value : [])));
      setLoading(false);
    }, 220);
    return () => clearTimeout(timer);
  }, [open, query, can]);

  const choose = useCallback((item) => {
    if (!item) return;
    onClose();
    router.push(item.href);
  }, [onClose, router]);

  function onKeyDown(e) {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    if (!items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => (a + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (a - 1 + items.length) % items.length);
    } else if (e.key === 'Home') {
      e.preventDefault(); setActive(0);
    } else if (e.key === 'End') {
      e.preventDefault(); setActive(items.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault(); choose(items[active]);
    }
  }

  /* Keep the highlighted row in view while arrowing. */
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-cmd-index="${active}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  let lastGroup = null;
  return (
    <div className="cmd-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cmd-palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="cmd-input-row">
          {loading
            ? <LoaderCircle size={18} className="cmd-spin" aria-hidden="true" />
            : <Search size={18} aria-hidden="true" />}
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search products, users, orders, collections…"
            aria-label="Search the admin"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmd-listbox"
            aria-activedescendant={items[active] ? `cmd-opt-${items[active].id}` : undefined}
            autoComplete="off"
          />
          <kbd className="cmd-kbd">ESC</kbd>
        </div>

        <div className="cmd-list" id="cmd-listbox" role="listbox" aria-label="Results" ref={listRef}>
          {items.length === 0 && (
            <p className="cmd-empty" role="status">
              {loading
                ? 'Searching the house…'
                : q.length < 2
                  ? 'Type at least two characters to search, or pick an action.'
                  : `Nothing matches “${query.trim()}”. Try a product name, SKU, order number or email.`}
            </p>
          )}
          {items.map((item, i) => {
            const head = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            const Icon = item.Icon;
            return (
              <div key={item.id}>
                {head && <p className="cmd-group" aria-hidden="true">{head}</p>}
                <div
                  id={`cmd-opt-${item.id}`}
                  data-cmd-index={i}
                  role="option"
                  aria-selected={i === active}
                  className={`cmd-item${i === active ? ' is-active' : ''}`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(item)}
                >
                  {item.image
                    ? <img className="cmd-thumb" src={item.image} alt="" />
                    : <span className="cmd-ico"><Icon size={16} strokeWidth={1.9} /></span>}
                  <span className="cmd-item-main">
                    <strong>{item.label}</strong>
                    <span>{item.meta}</span>
                  </span>
                  {i === active && <CornerDownLeft size={15} className="cmd-enter" aria-hidden="true" />}
                </div>
              </div>
            );
          })}
          {partialError && (
            <p className="cmd-note" role="status">Some sources could not be searched just now.</p>
          )}
        </div>

        <div className="cmd-foot" aria-hidden="true">
          <span><kbd className="cmd-kbd">↑↓</kbd> Navigate</span>
          <span><kbd className="cmd-kbd">↵</kbd> Open</span>
          <span><kbd className="cmd-kbd">ESC</kbd> Close</span>
          <span className="cmd-foot-brand">AUREVÉ COMMAND</span>
        </div>
      </div>
    </div>
  );
}
