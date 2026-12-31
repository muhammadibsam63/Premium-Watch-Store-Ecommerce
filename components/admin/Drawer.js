'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, MoreHorizontal } from 'lucide-react';

/* ── AUREVÉ admin drawer system (stream B) ─────────────────────────────
   Reusable right-hand drawer: dim backdrop, Escape to close, focus
   trapped inside, focus restored to the opener, body scroll locked,
   400ms entrance, content sections fade in sequentially (.drw-sec).
   Native cursor only. Styles: styles/luxury-admin.css (.drw-*). */

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function Drawer({ open, onClose, eyebrow, title, subtitle, children, footer, wide = false, label }) {
  const panelRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const prevFocus = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const panel = panelRef.current;
    const focusables = () => [...(panel?.querySelectorAll(FOCUSABLE) || [])]
      .filter((el) => el.getClientRects().length > 0);
    // Land on the close button so keyboard users have an obvious exit.
    const t = setTimeout(() => {
      panel?.querySelector('.drw-close')?.focus({ preventScroll: true });
    }, 60);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        // An open overflow menu handles its own Escape first (it stops
        // propagation); anything reaching here closes the drawer.
        e.stopPropagation();
        closeRef.current?.();
        return;
      }
      if (e.key === 'Tab') {
        const f = focusables();
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      if (prevFocus && document.contains(prevFocus)) prevFocus.focus?.({ preventScroll: true });
    };
  }, [open ]);

  if (!open) return null;
  return createPortal(
    <div className="drw-root">
      <div className="drw-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }} aria-hidden="true" />
      <aside
        ref={panelRef}
        className={`drw-panel${wide ? ' is-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label || title || 'Details'}
      >
        <header className="drw-head">
          <div className="drw-head-text">
            {eyebrow && <p className="drw-eyebrow">{eyebrow}</p>}
            {title && <h2 className="drw-title">{title}</h2>}
            {subtitle && <div className="drw-subtitle">{subtitle}</div>}
          </div>
          <button type="button" className="drw-close" onClick={onClose} aria-label="Close panel">
            <X size={17} />
          </button>
        </header>
        <div className="drw-body">{children}</div>
        {footer && <footer className="drw-foot">{footer}</footer>}
      </aside>
    </div>,
    document.body,
  );
}

/* A drawer content block; sections fade up in sequence via CSS delays. */
export function DrawerSection({ title, children, className = '' }) {
  return (
    <section className={`drw-sec ${className}`}>
      {title && <h3 className="drw-sec-title">{title}</h3>}
      {children}
    </section>
  );
}

/* ── Overflow (⋯) menu ─────────────────────────────────────────────────
   Fixed-position portal menu so it is never clipped by table wrappers.
   items: [{ label, icon, onClick, danger, disabled, separatorBefore }]
   Escape / outside click / scroll / resize closes and restores focus. */
export function OverflowMenu({ items, label = 'More actions', disabled = false }) {
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const open = !!pos;

  function toggle() {
    if (open) { setPos(null); return; }
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const menuW = 228;
    const estH = items.length * 42 + 16;
    const below = window.innerHeight - r.bottom;
    setPos({
      left: Math.max(8, Math.min(r.right - menuW, window.innerWidth - menuW - 8)),
      top: below < estH && r.top > estH ? r.top - estH - 6 : r.bottom + 6,
    });
  }

  useEffect(() => {
    if (!open) return undefined;
    menuRef.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true });
    const close = (restore = true) => {
      setPos(null);
      if (restore) btnRef.current?.focus({ preventScroll: true });
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); }
      if (e.key === 'Tab') close(false);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const els = [...(menuRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [])];
        if (!els.length) return;
        const i = els.indexOf(document.activeElement);
        const next = e.key === 'ArrowDown'
          ? els[(i + 1) % els.length]
          : els[(i - 1 + els.length) % els.length];
        next?.focus();
      }
    };
    const onDown = (e) => {
      if (!menuRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) close(false);
    };
    const onScrollResize = () => close(false);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('mousedown', onDown, true);
    window.addEventListener('resize', onScrollResize);
    window.addEventListener('scroll', onScrollResize, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('resize', onScrollResize);
      window.removeEventListener('scroll', onScrollResize, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="admB-iconbtn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        disabled={disabled}
        onClick={(e) => { e.stopPropagation(); toggle(); }}
      >
        <MoreHorizontal size={17} />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          className="admB-menu"
          role="menu"
          aria-label={label}
          style={{ left: pos.left, top: pos.top }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {items.map((item, i) => (
            <span key={`${item.label}-${i}`} className="admB-menu-slot">
              {item.separatorBefore && <span className="admB-menu-sep" role="separator" />}
              <button
                type="button"
                role="menuitem"
                className={`admB-menu-item${item.danger ? ' is-danger' : ''}`}
                disabled={item.disabled}
                onClick={() => { setPos(null); item.onClick?.(); }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            </span>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
