'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
/* Font Awesome (self-hosted via @fortawesome/fontawesome-free in layout) —
   one icon system across header/footer/account/auth. */
const Fa = ({ c, s = 16, className }) => (
  <i className={`${c}${className ? ` ${className}` : ''}`} aria-hidden="true"
    style={{ fontSize: s, lineHeight: 1, flex: 'none' }} />
);
import Logo from './Logo';
import gsap from 'gsap';
import { useStore, api } from './StoreProvider';
import { fmtPKR } from '@/lib/utils';

const SHOP_LINKS = [
  ['Shop All', '/shop'], ['New Arrivals', '/shop?new=1'], ['Best Sellers', '/shop?best=1'],
  ['Men’s Watches', '/categories/mens-watches'], ['Women’s Watches', '/categories/womens-watches'],
  ['Chronograph', '/categories/chronograph'], ['Minimalist', '/categories/minimalist'],
  ['Limited Edition', '/categories/limited-edition'], ['Gold Edition', '/categories/gold-edition'],
];
const COLLECTION_LINKS = [
  ['Emerald Royal', '/collections/emerald-royal', 'The signature of the house', '/images/hero-emerald.webp'],
  ['Chronograph Atelier', '/collections/chronograph-atelier', 'Measured in moments', '/images/chronoBlue.jpg'],
  ['Heritage Classics', '/collections/heritage', 'Classical forms, modern hearts', '/images/pocket.jpg'],
  ['Minimalist', '/collections/minimalist', 'Quietly composed', '/images/whiteMin.jpg'],
  ['Limited Editions', '/collections/limited-editions', 'Numbered. Finite. Yours.', '/images/skeleton.jpg'],
  ['All Collections', '/collections', 'Every composition', '/images/goldDate.jpg'],
];
const ATELIER_LINKS = [
  ['Build Your Watch', '/build-your-watch'], ['Craftsmanship', '/craftsmanship'],
  ['Our Story', '/our-story'], ['Size Guide', '/size-guide'],
];
const CARE_LINKS = [
  ['Track Order', '/track-order'], ['Warranty', '/warranty'],
  ['Shipping Information', '/shipping-policy'], ['Contact Us', '/contact'],
];
/* Blueprint announcement rotation. An admin-set announcement text (Admin →
   Content) is prepended to this rotation; clearing it restores these four. */
const DEFAULT_NOTICES = [
  /* Truthful harmonisation: standard shipping is complimentary on
     orders above PKR 300,000 (see shipping policy / product page). */
  [null, '✦ Complimentary Shipping Across Pakistan on Orders Above PKR 300,000'],
  ['fa-solid fa-gem', 'Authentic Luxury Timepieces'],
  ['fa-solid fa-shield-halved', 'Secure Checkout'],
  ['fa-solid fa-headset', 'Dedicated Customer Support'],
];

function AnnouncementBar({ announcement }) {
  const adminText = announcement?.text ? announcement.text.trim() : null;
  const notices = adminText
    ? [['fa-solid fa-gem', adminText], ...DEFAULT_NOTICES.filter(([, t]) => t.toLowerCase() !== adminText.toLowerCase())]
    : DEFAULT_NOTICES;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (notices.length < 2 || paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setI((v) => (v + 1) % notices.length), 4200);
    return () => clearInterval(t);
  }, [notices.length, paused]);
  if (announcement?.visible === false || announcement?.enabled === false) return null;
  const [iconClass, text] = notices[i % notices.length];
  return (
    <div className="announce" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="announce-inner">
        <span className="announce-side" aria-hidden="true">EST. IN EMERALD</span>
        <p className="announce-msg" key={text}>
          {iconClass && <Fa c={iconClass} s={13} />}
          <span>{text}</span>
        </p>
        <span className="announce-side announce-side-r">
          {notices.map(([, label], n) => (
            <button key={n} type="button" className={`announce-dot ${n === i % notices.length ? 'on' : ''}`}
              aria-label={`Announcement ${n + 1}: ${label}`} aria-current={n === i % notices.length || undefined}
              onClick={() => setI(n)}><i aria-hidden="true" /></button>
          ))}
        </span>
      </div>
    </div>
  );
}

export default function Header({ announcement }) {
  const { cart, setCart, cartOpen, setCartOpen, cartCount, wishCount, toast, lastAdded, clearLastAdded } = useStore();
  const [scrolled, setScrolled] = useState(false);
  const [mega, setMega] = useState(null);
  const [mobile, setMobile] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname() || '/';
  const isHome = pathname === '/';
  const solid = scrolled || !isHome || !!mega;
  const isActive = (href) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 32);
    window.addEventListener('scroll', on, { passive: true }); on();
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => { setMega(null); setMobile(false); }, [pathname]);
  useEffect(() => {
    if (!mega || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tween = gsap.fromTo('.mega.open .mega-grid > *, .mega.open .mega-collection, .mega.open .mega-grid a:not(.mega-collection):not(.mega-feature)',
      { opacity: 0, y: 16 },
      { opacity: 1, y: 0, duration: 0.55, stagger: 0.045, ease: 'power3.out', clearProps: 'transform' });
    return () => tween.kill();
  }, [mega]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { setMega(null); setMobile(false); setSearchOpen(false); setCartOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setCartOpen]);
  useEffect(() => {
    document.body.style.overflow = mobile || cartOpen || searchOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobile, cartOpen, searchOpen]);

  const cartAction = async (payload) => {
    try { const d = await api('/api/cart', { method: 'POST', body: JSON.stringify(payload) }); setCart(d.cart); }
    catch (e) { toast(e.message, 'error'); }
  };
  const navLink = (label, href) => (
    <Link key={href} href={href} className={isActive(href) ? 'active' : ''} aria-current={isActive(href) ? 'page' : undefined} onMouseEnter={() => setMega(null)}>{label}</Link>
  );

  return (
    <>
      <AnnouncementBar announcement={announcement} />
      <header
        className={`nav-wrap ${solid ? 'solid' : 'over-hero'} ${scrolled ? 'scrolled' : ''} ${isHome ? 'is-home' : ''}`}
        onMouseLeave={() => setMega(null)}
      >
        <div className="nav">
          <div className="nav-inner">
            <button className="icon-btn nav-burger" onClick={() => setMobile(true)} aria-label="Open menu" aria-expanded={mobile}><Fa c="fa-solid fa-bars" s={19} /></button>
            <Link href="/" aria-label="AUREVÉ home" className="nav-logo"><Logo light /></Link>
            <nav className="nav-links" aria-label="Primary">
              {navLink('Home', '/')}
              <button
                className={mega === 'shop' || isActive('/shop') || isActive('/categories') ? 'active' : ''}
                onMouseEnter={() => setMega('shop')} onFocus={() => setMega('shop')}
                onClick={() => router.push('/shop')} aria-haspopup="true" aria-expanded={mega === 'shop'}
              >Shop <Fa c="fa-solid fa-chevron-down" s={10} className="nav-chev" /></button>
              <button
                className={mega === 'collections' || isActive('/collections') ? 'active' : ''}
                onMouseEnter={() => setMega('collections')} onFocus={() => setMega('collections')}
                onClick={() => router.push('/collections')} aria-haspopup="true" aria-expanded={mega === 'collections'}
              >Collections <Fa c="fa-solid fa-chevron-down" s={10} className="nav-chev" /></button>
              {navLink('Build Your Watch', '/build-your-watch')}
              {navLink('Journal', '/journal')}
              {navLink('About', '/about')}
            </nav>
            <div className="nav-actions">
              <button className="icon-btn" onClick={() => setSearchOpen(true)} aria-label="Search"><Fa c="fa-solid fa-magnifying-glass" s={17} /></button>
              <Link className={`icon-btn ${isActive('/account') ? 'active' : ''}`} href="/account" aria-label="Account"><Fa c="fa-regular fa-user" s={17} /></Link>
              <Link className={`icon-btn ${isActive('/wishlist') ? 'active' : ''}`} href="/wishlist" aria-label="Wishlist">
                <Fa c="fa-regular fa-heart" s={17} />
                {wishCount > 0 && <span className="count-badge" key={`w${wishCount}`}>{wishCount}</span>}
              </Link>
              <button className="icon-btn nav-bag" onClick={() => setCartOpen(true)} aria-label={`Open bag, ${cartCount} items`}>
                <Fa c="fa-solid fa-bag-shopping" s={17} />
                {cartCount > 0 && <span className="count-badge" key={`c${cartCount}`}>{cartCount}</span>}
              </button>
            </div>
          </div>
        </div>

        <div className={`mega ${mega ? 'open' : ''}`} aria-hidden={!mega}>
          <div className="container-wide mega-grid">
            {mega === 'collections' ? (
              <>
                <div className="mega-main">
                  <h4>Collections</h4>
                  <div className="mega-collections">
                    {COLLECTION_LINKS.map(([label, href, tag, image]) => (
                      <Link key={href} href={href} onClick={() => setMega(null)} className="mega-collection">
                        <img src={image} alt="" loading="lazy" decoding="async" aria-hidden="true" />
                        <span className="mega-collection-body">
                          <strong>{label}</strong><span>{tag}</span>
                        </span>
                        <Fa c="fa-solid fa-arrow-right" s={13} />
                      </Link>
                    ))}
                  </div>
                </div>
                <Link href="/collections/limited-editions" className="mega-feature" onClick={() => setMega(null)}>
                  <img src="/images/skeleton.jpg" alt="Skeleton Royale limited edition" loading="lazy" />
                  <span className="mega-feature-body">
                    <span className="eyebrow">Limited Editions</span>
                    <strong>Numbered. Finite. Yours.</strong>
                    <span className="mega-feature-cta">Discover <Fa c="fa-solid fa-arrow-right" s={11} /></span>
                  </span>
                </Link>
              </>
            ) : (
              <>
                <div>
                  <h4>Shop by Category</h4>
                  {SHOP_LINKS.map(([label, href]) => (
                    <Link key={href} href={href} onClick={() => setMega(null)}>{label}</Link>
                  ))}
                </div>
                <div>
                  <h4>The Atelier</h4>
                  {ATELIER_LINKS.map(([label, href]) => (
                    <Link key={href} href={href} onClick={() => setMega(null)}>{label}</Link>
                  ))}
                  <h4 className="mega-h4-gap">Client Care</h4>
                  {CARE_LINKS.map(([label, href]) => (
                    <Link key={href} href={href} onClick={() => setMega(null)}>{label}</Link>
                  ))}
                </div>
                <Link href="/collections/emerald-royal" className="mega-feature" onClick={() => setMega(null)}>
                  <img src="/images/hero-emerald.webp" alt="Emerald Royal automatic watch" loading="lazy" />
                  <span className="mega-feature-body">
                    <span className="eyebrow">Signature</span>
                    <strong>Emerald Royal</strong>
                    <span className="mega-feature-cta">Explore the Collection <Fa c="fa-solid fa-arrow-right" s={11} /></span>
                  </span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <div className={`mobile-drawer fc-mobile-full ${mobile ? 'open' : ''}`} aria-hidden={!mobile}>
        <div className="scrim" onClick={() => setMobile(false)} />
        <aside className="panel" aria-label="Menu">
          <div className="mobile-head">
            <Logo light />
            <button className="icon-btn" onClick={() => setMobile(false)} aria-label="Close menu"><Fa c="fa-solid fa-xmark" s={19} /></button>
          </div>
          <button className="mobile-search" onClick={() => { setMobile(false); setSearchOpen(true); }}>
            <Fa c="fa-solid fa-magnifying-glass" s={15} /> Search watches, collections…
          </button>
          <nav className="mobile-nav" aria-label="Mobile">
            {[['Home', '/'], ['Shop', '/shop'], ['Collections', '/collections'], ['Build Your Watch', '/build-your-watch'], ['Journal', '/journal'], ['About', '/about']].map(([l, h], i) => (
              <Link key={h} href={h} onClick={() => setMobile(false)} className={isActive(h) ? 'active' : ''} style={{ transitionDelay: mobile ? `${0.05 + i * 0.045}s` : '0s' }}>
                <span>{l}</span><Fa c="fa-solid fa-arrow-right" s={15} />
              </Link>
            ))}
          </nav>
          <div className="mobile-sub">
            {[['New Arrivals', '/shop?new=1'], ['Best Sellers', '/shop?best=1'], ['Limited Editions', '/collections/limited-editions'], ['Our Story', '/our-story'], ['Craftsmanship', '/craftsmanship'], ['My Account', '/account'], ['Wishlist', '/wishlist'], ['Track Order', '/track-order'], ['Contact Us', '/contact']].map(([l, h]) => (
              <Link key={h + l} href={h} onClick={() => setMobile(false)}>{l}</Link>
            ))}
          </div>
          <div className="fc-mobile-actions">
            <Link href="/account" onClick={() => setMobile(false)}><Fa c="fa-regular fa-user" s={17} /><span>Account</span></Link>
            <Link href="/wishlist" onClick={() => setMobile(false)}><Fa c="fa-regular fa-heart" s={17} /><span>Wishlist{wishCount > 0 ? ` (${wishCount})` : ''}</span></Link>
            <button type="button" onClick={() => { setMobile(false); setCartOpen(true); }}>
              <Fa c="fa-solid fa-bag-shopping" s={17} /><span>Bag{cartCount > 0 ? ` (${cartCount})` : ''}</span>
            </button>
          </div>
          <div className="mobile-foot">
            <a href="https://wa.me/923228742404" target="_blank" rel="noreferrer"><Fa c="fa-brands fa-whatsapp" s={17} /> 03228742404</a>
            <a href="mailto:muhammadibsam63@gmail.com"><Fa c="fa-regular fa-envelope" s={15} /> muhammadibsam63@gmail.com</a>
            <a href="https://www.instagram.com/muhammad_ibsam_09/" target="_blank" rel="noreferrer"><Fa c="fa-brands fa-instagram" s={16} /> @muhammad_ibsam_09</a>
          </div>
        </aside>
      </div>

      {searchOpen && <SearchOverlay close={() => setSearchOpen(false)} />}

      <div className={`drawer ${cartOpen ? 'open' : ''}`} aria-hidden={!cartOpen}>
        <div className="scrim" onClick={() => setCartOpen(false)} />
        <aside className="panel" aria-label="Shopping bag">
          <div className="drawer-head">
            <div>
              <span className="eyebrow">AUREVÉ®</span>
              <h3>Your Bag {cartCount > 0 && <span className="gold">({cartCount})</span>}</h3>
            </div>
            <button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Close bag"><Fa c="fa-solid fa-xmark" s={19} /></button>
          </div>
          {lastAdded && cartOpen && (
            <div className="fc-added" role="status">
              {lastAdded.image && <img src={lastAdded.image} alt="" loading="lazy" decoding="async" />}
              <span className="fc-added-body">
                <span className="fc-added-title"><Fa c="fa-solid fa-circle-check" s={14} /> Added to Bag</span>
                {lastAdded.name && <span className="fc-added-name">{lastAdded.name}</span>}
              </span>
              <button type="button" className="icon-btn" aria-label="Dismiss confirmation" onClick={clearLastAdded}><Fa c="fa-solid fa-xmark" s={14} /></button>
            </div>
          )}
          <div className="drawer-body">
            {!cart?.items?.filter((i) => !i.savedForLater).length ? (
              <div className="empty drawer-empty">
                <Fa c="fa-solid fa-bag-shopping" s={34} />
                <h3>Your bag is empty</h3>
                <p>Discover the Emerald Royal collection — composed to be kept for decades.</p>
                <Link className="btn btn-gold" href="/shop" onClick={() => setCartOpen(false)}>Explore Watches</Link>
              </div>
            ) : cart.items.filter((i) => !i.savedForLater).map((item) => (
              <div className="cart-line" key={item._id}>
                {item.image && <img src={item.image} alt={item.name} loading="lazy" decoding="async" />}
                <div className="cart-line-body">
                  <strong>{item.name}</strong>
                  <div className="small muted">{item.variantLabel || (item.customConfig ? 'Custom configuration' : '')}</div>
                  <div className="cart-line-row">
                    <span className="qty-ctrl">
                      <button aria-label="Decrease quantity" onClick={() => cartAction({ action: 'update', itemId: item._id, qty: item.qty - 1 })}><Fa c="fa-solid fa-minus" s={12} /></button>
                      <span>{item.qty}</span>
                      <button aria-label="Increase quantity" onClick={() => cartAction({ action: 'update', itemId: item._id, qty: item.qty + 1 })}><Fa c="fa-solid fa-plus" s={12} /></button>
                    </span>
                    <span className="price">{fmtPKR(item.lineTotal ?? item.unitPrice * item.qty)}</span>
                  </div>
                  {item.available === false && <div className="field-error">Stock changed — please adjust quantity.</div>}
                </div>
                <button className="icon-btn cart-remove" aria-label={`Remove ${item.name}`} onClick={() => cartAction({ action: 'remove', itemId: item._id })}><Fa c="fa-regular fa-trash-can" s={15} /></button>
              </div>
            ))}
          </div>
          {cart?.items?.some((i) => !i.savedForLater) && (
            <div className="drawer-foot">
              {(() => {
                const THRESHOLD = 300000;
                const subtotal = cart.subtotal || 0;
                const pct = Math.min(100, Math.round((subtotal / THRESHOLD) * 100));
                return (
                  <div className="fc-concierge">
                    <p>{subtotal >= THRESHOLD
                      ? <><Fa c="fa-solid fa-gem" s={13} /> Complimentary shipping unlocked — with our compliments.</>
                      : <><Fa c="fa-solid fa-truck-fast" s={13} /> {fmtPKR(THRESHOLD - subtotal)} away from complimentary shipping across Pakistan.</>}</p>
                    <span className="fc-concierge-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to complimentary shipping">
                      <span style={{ width: `${pct}%` }} />
                    </span>
                  </div>
                );
              })()}
              <div className="summary-row"><span>Subtotal</span><strong>{fmtPKR(cart.subtotal)}</strong></div>
              {cart.discount > 0 && <div className="summary-row"><span>Discount</span><strong className="gold">-{fmtPKR(cart.discount)}</strong></div>}
              <div className="summary-row"><span>Shipping</span><strong>{cart.shippingFee === 0 ? 'Complimentary' : fmtPKR(cart.shippingFee)}</strong></div>
              <div className="summary-row total"><span>Total</span><span>{fmtPKR(cart.total)}</span></div>
              <Link className="btn btn-gold btn-block" href="/checkout" onClick={() => setCartOpen(false)}>Proceed to Checkout <Fa c="fa-solid fa-arrow-right" s={13} /></Link>
              <Link className="btn btn-ghost btn-block" href="/cart" onClick={() => setCartOpen(false)}>View Bag</Link>
              <p className="drawer-secure"><Fa c="fa-solid fa-shield-halved" s={13} /> Secure checkout · Cash on Delivery available</p>
            </div>
          )}
        </aside>
      </div>

      <nav className="bottom-nav" aria-label="Mobile">
        <Link href="/" className={isActive('/') ? 'active' : ''}><Fa c="fa-solid fa-house" s={18} />Home</Link>
        <Link href="/shop" className={isActive('/shop') ? 'active' : ''}><Fa c="fa-solid fa-border-all" s={18} />Shop</Link>
        <Link href="/build-your-watch" className={isActive('/build-your-watch') ? 'active' : ''}><Fa c="fa-regular fa-clock" s={18} />Build</Link>
        <Link href="/wishlist" className={isActive('/wishlist') ? 'active' : ''}><Fa c="fa-regular fa-heart" s={18} />Wishlist{wishCount > 0 && <span className="count-badge">{wishCount}</span>}</Link>
        <Link href="/account" className={isActive('/account') ? 'active' : ''}><Fa c="fa-regular fa-user" s={18} />Account</Link>
      </nav>
    </>
  );
}

function SearchOverlay({ close }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [suggested, setSuggested] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const router = useRouter();
  const timer = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    try { setHistory(JSON.parse(localStorage.getItem('aureve_search_history') || '[]')); } catch {}
    /* Suggested pieces: real catalogue results, never invented. */
    api('/api/search?q=Emerald').then((d) => setSuggested((d.products || []).slice(0, 4))).catch(() => {});
  }, []);
  const onChange = (v) => {
    setQ(v); setActive(-1);
    clearTimeout(timer.current);
    if (v.trim().length < 2) { setResults([]); setLoading(false); return; }
    setLoading(true);
    timer.current = setTimeout(async () => {
      try { const d = await api(`/api/search?q=${encodeURIComponent(v)}`); setResults(d.products || []); } catch {}
      setLoading(false);
    }, 260);
  };
  const go = (term) => {
    const h = [term, ...history.filter((x) => x !== term)].slice(0, 6);
    try { localStorage.setItem('aureve_search_history', JSON.stringify(h)); } catch {}
    close(); router.push(`/search?q=${encodeURIComponent(term)}`);
  };
  const openHref = (href) => { close(); router.push(href); };

  /* Flat keyboard-navigable command list. */
  const searching = q.trim().length >= 2;
  const items = searching
    ? results.map((p) => ({ kind: 'product', key: `p-${p.slug}`, href: `/product/${p.slug}`, product: p }))
    : [
        ...suggested.map((p) => ({ kind: 'product', key: `s-${p.slug}`, href: `/product/${p.slug}`, product: p, suggested: true })),
        ...COLLECTION_LINKS.slice(0, 4).map(([label, href, tag, image]) => ({ kind: 'collection', key: `c-${href}`, href, label, tag, image })),
      ];
  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!items.length) return;
      e.preventDefault();
      setActive((v) => {
        const next = e.key === 'ArrowDown' ? v + 1 : v - 1;
        return next < 0 ? items.length - 1 : next >= items.length ? 0 : next;
      });
      return;
    }
    if (e.key === 'Enter' && active >= 0 && items[active]) {
      e.preventDefault();
      openHref(items[active].href);
    }
  };
  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  const submit = (e) => { e.preventDefault(); if (active >= 0 && items[active]) openHref(items[active].href); else if (q.trim()) go(q.trim()); };

  const renderItem = (item, idx) => {
    const p = item.product;
    return (
      <Link key={item.key} href={item.href} onClick={close} data-idx={idx}
        id={`fc-search-opt-${idx}`} role="option" aria-selected={idx === active}
        className={`search-result fc-search-item ${idx === active ? 'fc-active' : ''}`}
        onMouseEnter={() => setActive(idx)}>
        {(p?.images?.[0]?.url || item.image) && (
          <img src={p?.images?.[0]?.url || item.image} alt="" loading="lazy" decoding="async" />
        )}
        <span className="search-result-body">
          <strong>{p ? p.name : item.label}</strong>
          <span className="small muted">{p ? [p.movement, p.caseSize].filter(Boolean).join(' · ') : item.tag}</span>
        </span>
        <span className="fc-search-meta">
          {p
            ? <span className="price">{fmtPKR(p.salePrice && p.salePrice < p.price ? p.salePrice : p.price)}</span>
            : <span className="fc-search-kind">Collection</span>}
          <Fa c="fa-solid fa-arrow-right" s={12} />
        </span>
      </Link>
    );
  };

  return (
    <div className="overlay search-overlay search-curtain" role="dialog" aria-modal="true" aria-label="Search" onClick={close}>
      <div className="search-box fc-search-box" onClick={(e) => e.stopPropagation()}>
        <div className="search-head">
          <span className="eyebrow">Search the Atelier</span>
          <button className="icon-btn" type="button" onClick={close} aria-label="Close search"><Fa c="fa-solid fa-xmark" s={19} /></button>
        </div>
        <form onSubmit={submit} className="search-form">
          <Fa c="fa-solid fa-magnifying-glass" s={18} className="search-form-icon" />
          <input autoFocus value={q} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown}
            placeholder="Search watches, collections, movements…" aria-label="Search products"
            role="combobox" aria-expanded={items.length > 0} aria-controls="fc-search-list"
            aria-activedescendant={active >= 0 ? `fc-search-opt-${active}` : undefined} />
          <kbd className="fc-kbd" aria-hidden="true">↑↓</kbd>
          <button className="btn btn-gold" type="submit">Search</button>
        </form>
        {!q && history.length > 0 && (
          <div className="search-history">
            <span className="eyebrow">Recent Searches</span>
            <div className="flex gap-sm wrap">
              {history.map((h) => <button key={h} className="variant-chip" onClick={() => go(h)}><Fa c="fa-solid fa-clock-rotate-left" s={11} /> {h}</button>)}
            </div>
          </div>
        )}
        {!q && (
          <div className="search-popular">
            <span className="eyebrow">Popular Right Now</span>
            <div className="flex gap-sm wrap">
              {['Emerald Royal', 'Chronograph', 'Skeleton', 'Minimalist', 'Limited'].map((h) => (
                <button key={h} className="variant-chip" onClick={() => go(h)}>{h}</button>
              ))}
            </div>
          </div>
        )}
        <div className="search-results" ref={listRef} id="fc-search-list" role="listbox" aria-label="Search suggestions">
          {!searching && suggested.length > 0 && <p className="fc-search-group">Suggested Pieces</p>}
          {!searching && items.filter((i) => i.suggested).map((item) => renderItem(item, items.indexOf(item)))}
          {!searching && <p className="fc-search-group">Collections</p>}
          {!searching && items.filter((i) => i.kind === 'collection').map((item) => renderItem(item, items.indexOf(item)))}
          {searching && loading && <p className="muted search-note">Searching the atelier…</p>}
          {searching && items.map((item, idx) => renderItem(item, idx))}
          {!loading && searching && results.length === 0 && (
            <div className="search-empty">
              <p className="search-note">No timepieces match “{q.trim()}”.</p>
              <p className="muted small">Try a collection name — Emerald Royal, Chronograph, Minimalist — or browse the full boutique.</p>
              <div className="flex gap-sm wrap">
                <button type="button" className="variant-chip" onClick={() => go('Emerald Royal')}>Emerald Royal</button>
                <Link className="variant-chip" href="/shop" onClick={close}>Shop All</Link>
              </div>
            </div>
          )}
        </div>
        <p className="fc-search-hint" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> navigate · <kbd>↵</kbd> open · <kbd>esc</kbd> close</p>
      </div>
    </div>
  );
}
