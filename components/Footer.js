'use client';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import {
  Instagram, Mail, MessageCircle, ArrowUp, ArrowRight, ShieldCheck, Truck,
  RotateCcw, Award, CheckCircle2,
} from 'lucide-react';
import Logo from './Logo';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { api, useStore } from './StoreProvider';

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
        <CheckCircle2 size={19} aria-hidden="true" />
        <span>You are on the list. First access to limited editions, soon.</span>
      </p>
    );
  }
  return (
    <form className={`news-form ${compact ? 'news-form-compact' : ''}`} onSubmit={submit} noValidate>
      <div className="news-field">
        <Mail size={16} aria-hidden="true" />
        <input
          className="input" type="email" inputMode="email" autoComplete="email"
          value={email} onChange={(e) => { setEmail(e.target.value); if (error) setError(''); }}
          placeholder="Your email address" aria-label="Email for newsletter"
          aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
        />
      </div>
      <button className="btn btn-gold" disabled={busy} type="submit">
        {busy ? 'Joining…' : <>Subscribe <ArrowRight size={15} /></>}
      </button>
      {error && <p className="news-error" id={errorId} role="alert">{error}</p>}
    </form>
  );
}

const COLUMNS = [
  ['Shopping', [
    ['Shop All', '/shop'], ['New Arrivals', '/shop?new=1'], ['Best Sellers', '/shop?best=1'],
    ['Collections', '/collections'], ['Build Your Watch', '/build-your-watch'],
  ]],
  ['Customer Care', [
    ['Contact', '/contact'], ['FAQs', '/faq'], ['Shipping', '/shipping-policy'],
    ['Returns', '/return-policy'], ['Warranty', '/warranty'], ['Track Order', '/track-order'],
  ]],
  ['The Maison', [
    ['Our Story', '/our-story'], ['Craftsmanship', '/craftsmanship'], ['Journal', '/journal'],
    ['Watch Care', '/watch-care'], ['Privacy', '/privacy-policy'], ['Terms', '/terms'],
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
    <footer className="footer">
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
            <div className="social-row">
              <a href="https://www.instagram.com/muhammad_ibsam_09/" target="_blank" rel="noreferrer" aria-label="AUREVÉ on Instagram — @muhammad_ibsam_09"><Instagram size={18} /></a>
              <a href="https://wa.me/923228742404" target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp — 03228742404"><MessageCircle size={18} /></a>
              <a href="mailto:muhammadibsam63@gmail.com" aria-label="Email AUREVÉ — muhammadibsam63@gmail.com"><Mail size={18} /></a>
            </div>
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
            <h4>A Letter From the Atelier</h4>
            <p className="footer-news-note">Receive exclusive collection announcements, private previews and selected notes from our atelier.</p>
            <NewsletterForm compact />
            <div className="footer-direct">
              <a href="mailto:muhammadibsam63@gmail.com"><Mail size={15} /> muhammadibsam63@gmail.com</a>
              <a href="https://wa.me/923228742404" target="_blank" rel="noreferrer"><MessageCircle size={15} /> WhatsApp · 03228742404</a>
              <a href="https://www.instagram.com/muhammad_ibsam_09/" target="_blank" rel="noreferrer"><Instagram size={15} /> Instagram · @muhammad_ibsam_09</a>
            </div>
          </div>
        </div>

        {/* Trust strip — every claim verified against the policy pages
            (shipping / return / warranty). Payment is COD only; no card
            marks are shown because cards are not accepted online. */}
        <div className="footer-assurances">
          <span><ShieldCheck size={17} /> Secure Checkout</span>
          <span><Truck size={17} /> Insured Delivery Across Pakistan</span>
          <span><RotateCcw size={17} /> 14-Day Returns</span>
          <span><Award size={17} /> 2-Year Warranty</span>
          <span className="footer-pay"><i aria-hidden="true" /> Cash on Delivery</span>
        </div>

        <div className="footer-bottom">
          <span>Copyright {new Date().getFullYear()} AUREVÉ WATCHES. All rights reserved.</span>
          <span className="footer-legal">
            <Link href="/privacy-policy">Privacy</Link>
            <i aria-hidden="true" />
            <Link href="/terms">Terms</Link>
          </span>
        </div>
      </div>

      <div className="footer-giant" aria-hidden="true">AUREVÉ<sup>®</sup></div>
      {showTop && (
        <button className="back-top" aria-label="Back to top" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <ArrowUp size={19} />
        </button>
      )}
    </footer>
  );
}
