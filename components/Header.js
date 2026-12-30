'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  Search, User, Heart, ShoppingBag, Menu, X, ChevronDown, Minus, Plus, Trash2,
  Home, Grid3X3, Watch, Truck, Gem, ShieldCheck, Headset, ArrowRight, Instagram, MessageCircle, Mail,
} from 'lucide-react';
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
  [Truck, 'Complimentary Shipping Across Pakistan'],
  [Gem, 'Authentic Luxury Timepieces'],
  [ShieldCheck, 'Secure Checkout'],
  [Headset, 'Dedicated Customer Support'],
];

function AnnouncementBar({ announcement }) {
  const adminText = announcement?.text ? announcement.text.trim() : null;
  const notices = adminText
    ? [[Gem, adminText], ...DEFAULT_NOTICES.filter(([, t]) => t.toLowerCase() !== adminText.toLowerCase())]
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
  const [Icon, text] = notices[i % notices.length];
  return (
    <div className="announce" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="announce-inner">
        <span className="announce-side" aria-hidden="true">EST. IN EMERALD</span>
        <p className="announce-msg" key={text}>
          <Icon size={14} aria-hidden="true" />
          <span>{text}</span>
        </p>
        <span className="announce-side announce-side-r" aria-hidden="true">
          {notices.map((_, n) => <i key={n} className={n === i % notices.length ? 'on' : ''} />)}
        </span>
      </div>
    </div>
  );
}

export default function Header({ announcement }) {
  const { cart, setCart, cartOpen, setCartOpen, cartCount, wishCount, toast } = useStore();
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
        className={`nav-wrap ${solid ? 'solid' : 'over-hero'} ${isHome ? 'is-home' : ''}`}
        onMouseLeave={() => setMega(null)}
      >
        <div className="nav">
          <div className="nav-inner">
            <button className="icon-btn nav-burger" onClick={() => setMobile(true)} aria-label="Open menu" aria-expanded={mobile}><Menu size={21} /></button>
            <Link href="/" aria-label="AUREVÉ home" className="nav-logo"><Logo light /></Link>
            <nav className="nav-links" aria-label="Primary">
              {navLink('Home', '/')}
              <button
                className={mega === 'shop' || isActive('/shop') || isActive('/categories') ? 'active' : ''}
                onMouseEnter={() => setMega('shop')} onFocus={() => setMega('shop')}
                onClick={() => router.push('/shop')} aria-haspopup="true" aria-expanded={mega === 'shop'}
              >Shop <ChevronDown size={13} className="nav-chev" /></button>
              <button
                className={mega === 'collections' || isActive('/collections') ? 'active' : ''}
                onMouseEnter={() => setMega('collections')} onFocus={() => setMega('collections')}
                onClick={() => router.push('/collections')} aria-haspopup="true" aria-expanded={mega === 'collections'}
              >Collections <ChevronDown size={13} className="nav-chev" /></button>
              {navLink('Build Your Watch', '/build-your-watch')}
              {navLink('Journal', '/journal')}
              {navLink('About', '/about')}
            </nav>
            <div className="nav-actions">
              <button className="icon-btn" onClick={() => setSearchOpen(true)} aria-label="Search"><Search size={19} /></button>
              <Link className={`icon-btn ${isActive('/account') ? 'active' : ''}`} href="/account" aria-label="Account"><User size={19} /></Link>
              <Link className={`icon-btn ${isActive('/wishlist') ? 'active' : ''}`} href="/wishlist" aria-label="Wishlist">
                <Heart size={19} />
                {wishCount > 0 && <span className="count-badge" key={`w${wishCount}`}>{wishCount}</span>}
              </Link>
              <button className="icon-btn nav-bag" onClick={() => setCartOpen(true)} aria-label={`Open bag, ${cartCount} items`}>
                <ShoppingBag size={19} />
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
                        <img src={image} alt="" loading="lazy" aria-hidden="true" />
                        <span className="mega-collection-body">
                          <strong>{label}</strong><span>{tag}</span>
                        </span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                </div>
                <Link href="/collections/limited-editions" className="mega-feature" onClick={() => setMega(null)}>
                  <img src="/images/skeleton.jpg" alt="Skeleton Royale limited edition" loading="lazy" />
                  <span className="mega-feature-body">
                    <span className="eyebrow">Limited Editions</span>
                    <strong>Numbered. Finite. Yours.</strong>
                    <span className="mega-feature-cta">Discover <ArrowRight size={14} /></span>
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
                    <span className="mega-feature-cta">Explore the Collection <ArrowRight size={14} /></span>
                  </span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <div className={`mobile-drawer ${mobile ? 'open' : ''}`} aria-hidden={!mobile}>
        <div className="scrim" onClick={() => setMobile(false)} />
        <aside className="panel" aria-label="Menu">
          <div className="mobile-head">
            <Logo light />
            <button className="icon-btn" onClick={() => setMobile(false)} aria-label="Close menu"><X size={20} /></button>
          </div>
          <button className="mobile-search" onClick={() => { setMobile(false); setSearchOpen(true); }}>
            <Search size={17} /> Search watches, collections…
          </button>
          <nav className="mobile-nav" aria-label="Mobile">
            {[['Home', '/'], ['Shop', '/shop'], ['Collections', '/collections'], ['Build Your Watch', '/build-your-watch'], ['Journal', '/journal'], ['About', '/about']].map(([l, h], i) => (
              <Link key={h} href={h} onClick={() => setMobile(false)} className={isActive(h) ? 'active' : ''} style={{ transitionDelay: mobile ? `${0.05 + i * 0.045}s` : '0s' }}>
                <span>{l}</span><ArrowRight size={17} />
              </Link>
            ))}
          </nav>
          <div className="mobile-sub">
            {[['New Arrivals', '/shop?new=1'], ['Best Sellers', '/shop?best=1'], ['Limited Editions', '/collections/limited-editions'], ['Our Story', '/our-story'], ['Craftsmanship', '/craftsmanship'], ['My Account', '/account'], ['Wishlist', '/wishlist'], ['Track Order', '/track-order'], ['Contact Us', '/contact']].map(([l, h]) => (
              <Link key={h + l} href={h} onClick={() => setMobile(false)}>{l}</Link>
            ))}
          </div>
          <div className="mobile-foot">
            <a href="https://wa.me/923228742404" target="_blank" rel="noreferrer"><MessageCircle size={16} /> 03228742404</a>
            <a href="mailto:muhammadibsam63@gmail.com"><Mail size={16} /> muhammadibsam63@gmail.com</a>
            <a href="https://www.instagram.com/muhammad_ibsam_09/" target="_blank" rel="noreferrer"><Instagram size={16} /> @muhammad_ibsam_09</a>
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
            <button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Close bag"><X size={20} /></button>
          </div>
          <div className="drawer-body">
            {!cart?.items?.filter((i) => !i.savedForLater).length ? (
              <div className="empty drawer-empty">
                <ShoppingBag size={38} />
                <h3>Your bag is empty</h3>
                <p>Discover the Emerald Royal collection — composed to be kept for decades.</p>
                <Link className="btn btn-gold" href="/shop" onClick={() => setCartOpen(false)}>Explore Watches</Link>
              </div>
            ) : cart.items.filter((i) => !i.savedForLater).map((item) => (
              <div className="cart-line" key={item._id}>
                {item.image && <img src={item.image} alt={item.name} />}
                <div className="cart-line-body">
                  <strong>{item.name}</strong>
                  <div className="small muted">{item.variantLabel || (item.customConfig ? 'Custom configuration' : '')}</div>
                  <div className="cart-line-row">
                    <span className="qty-ctrl">
                      <button aria-label="Decrease quantity" onClick={() => cartAction({ action: 'update', itemId: item._id, qty: item.qty - 1 })}><Minus size={14} /></button>
                      <span>{item.qty}</span>
                      <button aria-label="Increase quantity" onClick={() => cartAction({ action: 'update', itemId: item._id, qty: item.qty + 1 })}><Plus size={14} /></button>
                    </span>
                    <span className="price">{fmtPKR(item.lineTotal ?? item.unitPrice * item.qty)}</span>
                  </div>
                  {item.available === false && <div className="field-error">Stock changed — please adjust quantity.</div>}
                </div>
                <button className="icon-btn cart-remove" aria-label={`Remove ${item.name}`} onClick={() => cartAction({ action: 'remove', itemId: item._id })}><Trash2 size={16} /></button>
              </div>
            ))}
          </div>
          {cart?.items?.some((i) => !i.savedForLater) && (
            <div className="drawer-foot">
              <div className="summary-row"><span>Subtotal</span><strong>{fmtPKR(cart.subtotal)}</strong></div>
              {cart.discount > 0 && <div className="summary-row"><span>Discount</span><strong className="gold">-{fmtPKR(cart.discount)}</strong></div>}
              <div className="summary-row"><span>Shipping</span><strong>{cart.shippingFee === 0 ? 'Complimentary' : fmtPKR(cart.shippingFee)}</strong></div>
              <div className="summary-row total"><span>Total</span><span>{fmtPKR(cart.total)}</span></div>
              <Link className="btn btn-gold btn-block" href="/checkout" onClick={() => setCartOpen(false)}>Proceed to Checkout <ArrowRight size={15} /></Link>
              <Link className="btn btn-ghost btn-block" href="/cart" onClick={() => setCartOpen(false)}>View Bag</Link>
              <p className="drawer-secure"><ShieldCheck size={14} /> Secure checkout · Cash on Delivery available</p>
            </div>
          )}
        </aside>
      </div>

      <nav className="bottom-nav" aria-label="Mobile">
        <Link href="/" className={isActive('/') ? 'active' : ''}><Home size={20} />Home</Link>
        <Link href="/shop" className={isActive('/shop') ? 'active' : ''}><Grid3X3 size={20} />Shop</Link>
        <Link href="/build-your-watch" className={isActive('/build-your-watch') ? 'active' : ''}><Watch size={20} />Build</Link>
        <Link href="/wishlist" className={isActive('/wishlist') ? 'active' : ''}><Heart size={20} />Wishlist{wishCount > 0 && <span className="count-badge">{wishCount}</span>}</Link>
        <Link href="/account" className={isActive('/account') ? 'active' : ''}><User size={20} />Account</Link>
      </nav>
    </>
  );
}

function SearchOverlay({ close }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const timer = useRef(null);

  useEffect(() => { try { setHistory(JSON.parse(localStorage.getItem('aureve_search_history') || '[]')); } catch {} }, []);
  const onChange = (v) => {
    setQ(v);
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
  const submit = (e) => { e.preventDefault(); if (q.trim()) go(q.trim()); };
  return (
    <div className="overlay search-overlay search-curtain" role="dialog" aria-modal="true" aria-label="Search" onClick={close}>
      <div className="search-box" onClick={(e) => e.stopPropagation()}>
        <div className="search-head">
          <span className="eyebrow">Search the Atelier</span>
          <button className="icon-btn" type="button" onClick={close} aria-label="Close search"><X size={20} /></button>
        </div>
        <form onSubmit={submit} className="search-form">
          <Search size={20} className="search-form-icon" aria-hidden="true" />
          <input autoFocus value={q} onChange={(e) => onChange(e.target.value)} placeholder="Search watches, collections, movements…" aria-label="Search products" />
          <button className="btn btn-gold" type="submit">Search</button>
        </form>
        {history.length > 0 && !q && (
          <div className="search-history">
            <span className="eyebrow">Recent Searches</span>
            <div className="flex gap-sm wrap">
              {history.map((h) => <button key={h} className="variant-chip" onClick={() => go(h)}>{h}</button>)}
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
        <div className="search-results">
          {loading && <p className="muted search-note">Searching the atelier…</p>}
          {results.map((p) => (
            <Link key={p.slug} href={`/product/${p.slug}`} className="search-result" onClick={close}>
              {p.images?.[0]?.url && <img src={p.images[0].url} alt={p.name} />}
              <span className="search-result-body">
                <strong>{p.name}</strong>
                <span className="small muted">{[p.movement, p.caseSize].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="price">{fmtPKR(p.salePrice && p.salePrice < p.price ? p.salePrice : p.price)}</span>
            </Link>
          ))}
          {!loading && q.trim().length >= 2 && results.length === 0 && (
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
      </div>
    </div>
  );
}
