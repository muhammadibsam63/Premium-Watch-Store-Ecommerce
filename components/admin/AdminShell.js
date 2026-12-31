'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import gsap from 'gsap';
import {
  LayoutDashboard, BarChart3, Receipt, Package, Layers, FolderTree, SlidersHorizontal,
  Warehouse, Image as ImageIcon, ShoppingBag, CreditCard, Truck, TicketPercent,
  Users, Heart, Megaphone, Home, Sparkles, BookOpen, FileText, Star, Mail,
  MessageSquare, UserCog, KeyRound, Bell, ScrollText, Settings, ShieldCheck,
  Search, Menu, X, LogOut, Activity, PlusCircle, RotateCcw, Images, Quote,
} from 'lucide-react';
import { Toasts, toast } from './ui';
import { ROLE_LABELS } from '@/lib/utils';

/* Sidebar — final structure (Worker A admin modules):
     CONTROL CENTER  Dashboard / Analytics / Reports
     CATALOGUE       Products / Add Product / Categories / Collections /
                     Inventory / Build Your Watch
     CUSTOMERS       Users / Customer Activity / Reviews / Wishlists
     COMMERCE        Orders / Payments / Refunds / Shipping /
                     Discounts & Coupons
     CONTENT         Homepage Sections / Hero Slides / Banners / Journal /
                     Testimonials / Newsletter
     SYSTEM          Admin Users / Roles & Permissions / Notifications /
                     Audit Logs / Settings
   Pre-existing modules not in that list stay reachable after the named
   items in their group (Support, Marketing, Media, Pages, Admin
   Management, Security) so nothing is orphaned. Legacy aliases:
   /admin/customers → Users, /admin/coupons → Discounts & Coupons,
   /admin/content → Homepage Sections, /admin/wishlist-analytics →
   Wishlists. Items hide when the role lacks the permission; target
   APIs/pages enforce the same permission server-side. */
const NAV = [
  ['CONTROL CENTER', [
    ['Dashboard', '/admin', 'dashboard', LayoutDashboard],
    ['Analytics', '/admin/analytics', 'analytics', BarChart3],
    ['Reports', '/admin/reports', 'reports', Receipt],
  ]],
  ['CATALOGUE', [
    ['Products', '/admin/products', 'products', Package],
    ['Add Product', '/admin/products/new', 'products', PlusCircle],
    ['Categories', '/admin/categories', 'categories', FolderTree],
    ['Collections', '/admin/collections', 'collections', Layers],
    ['Inventory', '/admin/inventory', 'inventory', Warehouse],
    ['Build Your Watch', '/admin/customizer', 'customizer', SlidersHorizontal],
  ]],
  ['CUSTOMERS', [
    ['Users', '/admin/users', 'users', Users],
    ['Customer Activity', '/admin/customer-activity', 'customer_activity', Activity],
    ['Reviews', '/admin/reviews', 'reviews', Star],
    ['Wishlists', '/admin/wishlists', 'wishlists', Heart],
    ['Support Messages', '/admin/support', 'support', MessageSquare],
  ]],
  ['COMMERCE', [
    ['Orders', '/admin/orders', 'orders', ShoppingBag],
    ['Payments', '/admin/payments', 'orders', CreditCard],
    ['Refunds', '/admin/refunds', 'refunds', RotateCcw],
    ['Shipping', '/admin/shipping', 'shipping', Truck],
    ['Discounts & Coupons', '/admin/discounts', 'discounts', TicketPercent],
    ['Marketing Campaigns', '/admin/marketing', 'marketing', Megaphone],
  ]],
  ['CONTENT', [
    ['Homepage Sections', '/admin/homepage-studio', 'content', Home],
    ['Hero Slides', '/admin/hero-slides', 'content', Images],
    ['Banners', '/admin/banners', 'content', Sparkles],
    ['Journal', '/admin/journal', 'content', BookOpen],
    ['Testimonials', '/admin/testimonials', 'reviews', Quote],
    ['Newsletter', '/admin/newsletter', 'newsletter', Mail],
    ['Media Library', '/admin/media', 'media', ImageIcon],
    ['Pages', '/admin/pages', 'content', FileText],
  ]],
  ['SYSTEM', [
    ['Admin Users', '/admin/staff', 'staff', UserCog],
    ['Roles & Permissions', '/admin/roles', 'staff', KeyRound],
    ['Notifications', '/admin/notifications', 'notifications', Bell],
    ['Audit Logs', '/admin/logs', 'logs', ScrollText],
    ['Settings', '/admin/settings', 'settings', Settings],
    ['Admin Management', '/admin/admin-management', 'staff', ShieldCheck],
    ['Admin Profile & Security', '/admin/security', 'security', ShieldCheck],
  ]],
];

export default function AdminShell({ user, perms, bellCount, children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [hash, setHash] = useState('');
  const [q, setQ] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const mainRef = useRef(null);

  useEffect(() => { setOpen(false); setHash(window.location.hash || ''); }, [pathname]);
  useEffect(() => {
    const onHash = () => setHash(window.location.hash || '');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', onKey); };
  }, [open ]);

  /* GSAP widget entrance on every admin route (reduced-motion safe). */
  useEffect(() => {
    if (!mainRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo('.page-head', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out', clearProps: 'all' });
      gsap.fromTo('.stat-card', { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.65, stagger: 0.07, ease: 'power3.out', clearProps: 'transform,opacity' });
      gsap.fromTo('section.card, form.card, div.card', { opacity: 0, y: 22 },
        { opacity: 1, y: 0, duration: 0.6, stagger: 0.06, delay: 0.08, ease: 'power3.out', clearProps: 'transform,opacity' });
    }, mainRef);
    return () => ctx.revert();
  }, [pathname]);

  const can = (p) => perms.includes('*') || perms.includes(p);
  const ALIASES = {
    '/admin/coupons': '/admin/discounts', '/admin/content': '/admin/homepage-studio',
    '/admin/customers': '/admin/users', '/admin/wishlist-analytics': '/admin/wishlists',
  };
  const isActive = (href) => {
    const [path, frag] = href.split('#');
    if (ALIASES[pathname] === path) return true;
    if (pathname.startsWith('/admin/customers/') && path === '/admin/users') return true;
    if (frag) return pathname === path && hash === `#${frag}`;
    if (path === '/admin') return pathname === '/admin';
    /* Plain item yields to its hash sibling when a hash is present. */
    if (pathname === path && hash) return false;
    if (pathname === path) return true;
    /* Nested route highlights its parent, unless a sibling nav item is
       the exact page (e.g. /admin/products/new → Add Product, not Products). */
    if (pathname.startsWith(path + '/')) {
      return !NAV.some(([, items]) => items.some(([, h]) => h.split('#')[0] === pathname));
    }
    return false;
  };
  const current = NAV.flatMap(([group, items]) => items.map((i) => [...i, group])).find(([, href]) => isActive(href));
  const title = current?.[0] || 'Admin';
  const group = current?.[4] || 'AUREVÉ Admin';
  const roleLabel = ROLE_LABELS[user.role] || String(user.role).replace(/_/g, ' ');
  const initials = String(user.name || 'A').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  async function logout() {
    setLoggingOut(true);
    try {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      if (!res.ok) throw new Error('Logout failed');
      toast('Signed out');
      router.push('/admin/login'); router.refresh();
    } catch (e) { toast(e.message, 'error'); setLoggingOut(false); }
  }

  return (
    <div className={`admin-shell${collapsed ? ' is-collapsed' : ''}`}>
      <Toasts />
      <aside className={`admin-side${open ? ' open' : ''}`} aria-label="Admin navigation">
        <div className="adm-brand">
          <p className="adm-word">AUREVÉ</p>
          <p className="adm-sub">Timeless by Design</p>
          <span className="adm-console"><i />House Console</span>
        </div>
        <nav className="admin-nav">
          {NAV.map(([g, items]) => {
            const visible = items.filter(([, , perm]) => can(perm));
            if (!visible.length) return null;
            return (
              <div key={g} className="adm-nav-group">
                <h5>{g}</h5>
                {visible.map(([label, href, , Icon]) => {
                  const active = isActive(href);
                  return (
                    <Link key={href} href={href} className={active ? 'active' : ''}
                      aria-current={active ? 'page' : undefined} title={collapsed ? label : undefined}
                      onClick={() => setHash(href.includes('#') ? `#${href.split('#')[1]}` : '')}>
                      <span className="adm-ico"><Icon size={17} strokeWidth={1.9} /></span>
                      <span className="adm-nav-label">{label}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="adm-user">
          <div className="adm-user-row">
            <span className="adm-avatar" aria-hidden="true">{initials}</span>
            <div style={{ minWidth: 0 }}>
              <p className="adm-user-name">{user.name}</p>
              <p className="adm-user-meta" title={user.email}>{roleLabel}</p>
            </div>
          </div>
          <button type="button" className="adm-signout" onClick={logout} disabled={loggingOut} title="Sign out">
            {loggingOut ? <span className="adm-spin" /> : <LogOut size={15} />}
            <span>{loggingOut ? 'Signing out…' : 'Sign out'}</span>
          </button>
        </div>
      </aside>
      {open && <div className="adm-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}

      <div className="admin-main">
        <header className="adm-topbar">
          <div className="adm-topbar-left">
            <button type="button" className="adm-burger" aria-label={open ? 'Close sidebar' : 'Toggle sidebar'}
              aria-expanded={open || !collapsed}
              onClick={() => (window.innerWidth <= 1024 ? setOpen(!open) : setCollapsed(!collapsed))}>
              {open ? <X size={19} /> : <Menu size={19} />}
            </button>
            <div>
              <p className="adm-crumb">{group}</p>
              <p className="adm-title">{title}</p>
            </div>
          </div>
          <div className="adm-topbar-right">
            <form className="adm-search" role="search"
              onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/admin/products?q=${encodeURIComponent(q.trim())}`); }}>
              <Search size={16} />
              <input className="input" placeholder="Search products…" value={q}
                onChange={(e) => setQ(e.target.value)} aria-label="Search products" />
            </form>
            {can('notifications') && (
            <Link href="/admin/notifications" className="adm-bell" aria-label={`Notifications${bellCount ? `, ${bellCount} unread` : ''}`}>
              <Bell size={18} />
              {bellCount > 0 && <span className="adm-bell-count">{bellCount > 99 ? '99+' : bellCount}</span>}
            </Link>
            )}
            <span className="adm-role-pill"><i />{roleLabel}</span>
          </div>
        </header>
        <main ref={mainRef}>{children}</main>
      </div>
    </div>
  );
}
