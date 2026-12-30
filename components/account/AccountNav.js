'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { post, toast } from '@/components/checkout/ui.js';
import { VerifiedBadge } from '@/components/VerifyActions.js';

// Final merged dashboard sidebar (§12). Every item is a real account section.
const LINKS = [
  ['/account', 'Overview', 'fa-solid fa-gem'],
  ['/account/orders', 'My Orders', 'fa-solid fa-box-open'],
  ['/account/track-order', 'Order Tracking', 'fa-solid fa-truck-fast'],
  ['/account/wishlist', 'My Wishlist', 'fa-regular fa-heart', 'wishlist'],
  ['/account/cart', 'Shopping Bag', 'fa-solid fa-bag-shopping', 'cart'],
  ['/account/reviews', 'My Reviews', 'fa-regular fa-star'],
  ['/account/addresses', 'My Addresses', 'fa-solid fa-location-dot'],
  ['/account/profile', 'My Profile', 'fa-regular fa-user'],
  ['/account/payment-history', 'Payment History', 'fa-solid fa-receipt'],
  ['/account/recently-viewed', 'Recently Viewed', 'fa-regular fa-eye'],
  ['/account/watch-studio', 'My Watch Studio', 'fa-solid fa-screwdriver-wrench'],
  ['/account/security', 'Security Settings', 'fa-solid fa-shield-halved'],
  ['/account/notifications', 'Notifications', 'fa-regular fa-bell', 'notifications'],
  ['/account/support', 'Support Center', 'fa-regular fa-life-ring'],
  ['/account/settings', 'Settings', 'fa-solid fa-gear'],
];
export default function AccountNav({ user, unread = 0, cartCount = 0, wishlistCount = 0 }) {
  const pathname = usePathname(); const router = useRouter(); const [busy, setBusy] = useState(false);
  const navRef = useRef(null);
  const counts = { notifications: unread, cart: cartCount, wishlist: wishlistCount };

  // Gentle GSAP entrance for account content on each section change.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const els = document.querySelectorAll('.acct-main .acct-reveal');
    if (!els.length) return;
    const tween = gsap.fromTo(els,
      { y: 26, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.75, stagger: 0.08, ease: 'power3.out', clearProps: 'transform' });
    // Stat count-up to the real backend values (never past them).
    const counters = document.querySelectorAll('.acct-stat .sv[data-count]');
    const countTweens = [...counters].map((el) => {
      const target = Number(el.dataset.count) || 0;
      const obj = { v: 0 };
      return gsap.to(obj, {
        v: target, duration: Math.min(1.4, 0.5 + target * 0.08), ease: 'power2.out',
        delay: 0.25, onUpdate: () => { el.textContent = String(Math.round(obj.v)); },
        onComplete: () => { el.textContent = String(target); },
      });
    });
    return () => { tween.kill(); countTweens.forEach((t) => t.kill()); };
  }, [pathname]);

  // Sidebar entrance (once on mount).
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo('.acct-id', { y: -16, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out' });
      gsap.fromTo('.acct-nav a, .acct-nav button',
        { x: -18, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.55, stagger: 0.035, ease: 'power3.out', delay: 0.15, clearProps: 'transform' });
    }, navRef);
    return () => ctx.revert();
  }, []);

  // Keep the active item visible in the mobile chip rail.
  useEffect(() => {
    const active = navRef.current?.querySelector('a.active');
    if (active && window.innerWidth <= 940) {
      active.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }
  }, [pathname]);

  async function logout() {
    setBusy(true);
    try { await post('/api/auth/logout', {}); toast('You have been signed out.'); router.push('/login'); router.refresh(); }
    catch (e) { toast(e.message, 'error'); setBusy(false); }
  }
  const initial = (user?.name || 'A').trim().charAt(0).toUpperCase() || 'A';
  return (
    <aside className="acct-side">
      <div className="acct-id">
        {user?.avatarUrl
          ? <img className="acct-avatar" src={user.avatarUrl} alt="" />
          : <div className="acct-monogram" aria-hidden="true">{initial}</div>}
        <div>
          <p className="eyebrow">My Account</p>
          <h2>{user?.name}</h2>
          <p className="mail">{user?.email}</p>
          {user ? (user.emailVerified
            ? <VerifiedBadge verified />
            : <a href="/verify-email" aria-label="Verify your email"><VerifiedBadge verified={false} /></a>) : null}
        </div>
      </div>
      <nav className="acct-nav" aria-label="Account" ref={navRef}>
        {LINKS.map(([href, label, icon, badgeKey]) => {
          const active = href === '/account' ? pathname === href : pathname.startsWith(href);
          const count = badgeKey ? counts[badgeKey] : 0;
          return (
            <a key={href} href={href} aria-current={active ? 'page' : undefined} className={active ? 'active' : undefined}>
              <i className={icon} aria-hidden="true" /> {label}
              {count ? <span className="count" aria-label={`${count} items`}>{count}</span> : null}
            </a>
          );
        })}
        <span className="sep" aria-hidden="true" />
        <button type="button" className="logout" onClick={logout} disabled={busy} aria-busy={busy}>
          <i className="fa-solid fa-right-from-bracket" aria-hidden="true" />
          {busy ? 'Signing out…' : 'Logout'}
        </button>
      </nav>
    </aside>
  );
}
