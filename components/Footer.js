'use client';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
/* Font Awesome (self-hosted via @fortawesome/fontawesome-free in layout) —
   one icon system across header/footer/account/auth. */
const Fa = ({ c, s = 16, className }) => (
  <i className={`${c}${className ? ` ${className}` : ''}`} aria-hidden="true"
    style={{ fontSize: s, lineHeight: 1, flex: 'none' }} />
);
import Logo from './Logo';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { api, useStore } from './StoreProvider';
import { SIGNATURE_DATA_URI } from '@/lib/signature';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function NewsletterForm({ compact = false }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const errorId = useId();
  const { toast } = useStore();

  const submit = async (e) => {
    e.preventDefault();
    const value = email.trim();
    if (!EMAIL_RE.test(value)) {
      setError('Please enter a valid email address.');
      return;
    }
    setError(''); setBusy(true);
    try {
      await api('/api/newsletter', { method: 'POST', body: JSON.stringify({ email: value }) });
      setDone(true);
      toast('Welcome to the AUREVÉ list');
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
      toast(err.message, 'error');
    }
    setBusy(false);
  };

  if (done) {
    return (
      <p className="news-done" role="status">
        <Fa c="fa-solid fa-circle-check" s={19} />
        <span>You are on the list. First access to limited editions, soon.</span>
      </p>
    );
  }
  return (
    <form className={`news-form ${compact ? 'news-form-compact' : ''}`} onSubmit={submit} noValidate>
      <div className="news-field">
        <Fa c="fa-regular fa-envelope" s={16} />
        <input
          className="input" type="email" inputMode="email" autoComplete="email"
          value={email} onChange={(e) => { setEmail(e.target.value); if (error) setError(''); }}
          placeholder="Your email address" aria-label="Email for newsletter"
          aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
        />
      </div>
      <button className="btn btn-gold" disabled={busy} type="submit">
        {busy ? 'Joining…' : <>Subscribe <Fa c="fa-solid fa-arrow-right" s={13} /></>}
      </button>
      {error && <p className="news-error" id={errorId} role="alert">{error}</p>}
    </form>
  );
}

/* Editorial columns. Social is real-links-only: Instagram, WhatsApp
   and email — the house's actual channels, nothing else. */
const COLUMNS = [
  ['The House', [
    ['Our Story', '/our-story'], ['Craftsmanship', '/craftsmanship'],
    ['Collections', '/collections'], ['Journal', '/journal'],
    ['Build Your Watch', '/build-your-watch'], ['Watch Care', '/watch-care'],
  ]],
  ['Shop', [
    ['Shop All', '/shop'], ['New Arrivals', '/shop?new=1'], ['Best Sellers', '/shop?best=1'],
    ['Collections', '/collections'], ['Build Your Watch', '/build-your-watch'],
    ['Wishlist', '/wishlist'],
  ]],
  ['Customer Care', [
    ['Contact', '/contact'], ['FAQs', '/faq'], ['Shipping', '/shipping-policy'],
    ['Returns', '/return-policy'], ['Warranty', '/warranty'], ['Track Order', '/track-order'],
  ]],
  ['Legal', [
    ['Privacy Policy', '/privacy-policy'], ['Terms', '/terms'],
    ['Shipping Policy', '/shipping-policy'], ['Return Policy', '/return-policy'],
  ]],
];

export default function Footer() {
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo('.footer-rule', { scaleX: 0 }, {
        scaleX: 1, duration: 1.2, ease: 'power3.out', stagger: 0.15,
        scrollTrigger: { trigger: '.footer', start: 'top 92%', once: true },
      });
      gsap.fromTo('.footer-grid > *', { opacity: 0, y: 28 }, {
        opacity: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.09, clearProps: 'transform',
        scrollTrigger: { trigger: '.footer-grid', start: 'top 94%', once: true },
      });
    });
    return () => ctx.revert();
  }, []);
  useEffect(() => {
    const on = () => setShowTop(window.scrollY > 700);
    window.addEventListener('scroll', on, { passive: true }); on();
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <footer className="footer fc-footer">
      <div className="footer-crown" aria-hidden="true">
        <span className="footer-rule" />
        <svg width="34" height="34" viewBox="0 0 48 48" fill="none">
          <path d="M13.5 30.5 L17.2 17.5 L21.8 25 L24 14.5 L26.2 25 L30.8 17.5 L34.5 30.5 Z" fill="none" stroke="#D6B36A" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx="24" cy="11.2" r="1.7" fill="#E8CE91" />
          <path d="M15.5 34.6 H32.5" stroke="#D6B36A" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
        <span className="footer-rule" />
      </div>

      <div className="container-wide">
        <div className="footer-grid">
          <div className="footer-brand">
            <Logo light />
            <p className="footer-brand-name">AUREVÉ WATCHES<sup>®</sup></p>
            <p className="footer-tagline">TIMELESS BY DESIGN</p>
            <p className="footer-brand-line">
              Discover timeless craftsmanship, refined design and exceptional watches created for those who appreciate every moment.
            </p>
          </div>

          {COLUMNS.map(([title, links]) => (
            <nav key={title} aria-label={title} className="footer-col">
              <h4>{title}</h4>
              {links.map(([label, href]) => (
                <Link key={href + label} href={href}><span>{label}</span></Link>
              ))}
            </nav>
          ))}

          <div className="footer-contact">
            <p className="fc-news-eyebrow">The Private List</p>
            <h4 className="fc-news-heading">Enter the World of AUREVÉ</h4>
            <p className="footer-news-note">A letter from the atelier — exclusive collection announcements, private previews and selected notes.</p>
            <NewsletterForm compact />
            <h4 className="fc-social-head">Social</h4>
            <div className="social-row">
              <a href="https://www.instagram.com/muhammad_ibsam_09/" target="_blank" rel="noreferrer" aria-label="AUREVÉ on Instagram — @muhammad_ibsam_09"><Fa c="fa-brands fa-instagram" s={18} /></a>
              <a href="https://wa.me/923228742404" target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp — 03228742404"><Fa c="fa-brands fa-whatsapp" s={19} /></a>
              <a href="mailto:muhammadibsam63@gmail.com" aria-label="Email AUREVÉ — muhammadibsam63@gmail.com"><Fa c="fa-regular fa-envelope" s={17} /></a>
            </div>
            <div className="footer-direct">
              <a href="mailto:muhammadibsam63@gmail.com"><Fa c="fa-regular fa-envelope" s={14} /> muhammadibsam63@gmail.com</a>
              <a href="https://wa.me/923228742404" target="_blank" rel="noreferrer"><Fa c="fa-brands fa-whatsapp" s={16} /> WhatsApp · 03228742404</a>
              <a href="https://www.instagram.com/muhammad_ibsam_09/" target="_blank" rel="noreferrer"><Fa c="fa-brands fa-instagram" s={15} /> Instagram · @muhammad_ibsam_09</a>
            </div>
          </div>
        </div>

        {/* Trust strip — every claim verified against the policy pages
            (shipping / return / warranty). Payment is COD only; no card
            marks are shown because cards are not accepted online. */}
        <div className="footer-assurances">
          <span><Fa c="fa-solid fa-shield-halved" s={16} /> Secure Checkout</span>
          <span><Fa c="fa-solid fa-truck-fast" s={15} /> Insured Delivery Across Pakistan</span>
          <span><Fa c="fa-solid fa-rotate-left" s={15} /> 14-Day Returns</span>
          <span><Fa c="fa-solid fa-award" s={16} /> 2-Year Warranty</span>
          <span className="footer-pay"><Fa c="fa-solid fa-money-bill-wave" s={15} /> Cash on Delivery — pay when your watch arrives</span>
        </div>

        <div className="footer-bottom">
          <span>© 2026 AUREVÉ® WATCHES. All rights reserved.</span>
          <span className="fc-signature">
            <span className="fc-signature-label">Designed &amp; Engineered by Md. Ibsam</span>
            <img className="fc-signature-img" src={SIGNATURE_DATA_URI}
              alt="Md. Ibsam signature" width="477" height="201" loading="lazy" decoding="async" />
          </span>
          <span className="footer-legal">
            <Link href="/privacy-policy">Privacy</Link>
            <i aria-hidden="true" />
            <Link href="/terms">Terms</Link>
          </span>
        </div>
      </div>

      {showTop && (
        <button className="back-top" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <Fa c="fa-solid fa-arrow-up" s={17} />
        </button>
      )}
    </footer>
  );
}
