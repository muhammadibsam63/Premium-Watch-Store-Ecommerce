import FaqAccordion from '@/components/FaqAccordion';
import Link from 'next/link';
import { Reveal } from '@/components/Motion';
const Fa = ({ c, s = 16 }) => <i className={c} aria-hidden="true" style={{ fontSize: s, lineHeight: 1, flex: 'none' }} />;
export const metadata = { title: 'FAQs' };
export default function FaqPage() {
  return (
    <>
      <section className="lx-hero">
        <span className="lx-hero-index" aria-hidden="true">?</span>
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span><span aria-current="page">FAQs</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">Customer Care</span></div>
          <h1>Questions, <em>answered plainly</em></h1>
          <p className="lx-lead">Delivery, warranty, returns and sizing — everything owners ask the atelier most.</p>
        </div>
      </section>
      <section className="lx-section">
        <div className="container-narrow">
          <Reveal><FaqAccordion /></Reveal>
          <Reveal>
            <div className="lx-dark" style={{ borderRadius: 'var(--radius-lg)', padding: 'clamp(1.8rem,4vw,2.8rem)', marginTop: '3rem', textAlign: 'center' }}>
              <span className="lx-eyebrow on-dark center">Still Curious?</span>
              <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 550, fontSize: 'clamp(1.7rem,3.4vw,2.4rem)', margin: '.9rem 0 .6rem' }}>
                Ask a <em style={{ color: 'var(--champagne)' }}>human</em> at the atelier
              </h2>
              <p style={{ color: 'rgba(234,226,211,.8)', lineHeight: 1.8, maxWidth: 520, margin: '0 auto 1.6rem' }}>
                A reply lands within one working day — usually much sooner on WhatsApp.
              </p>
              <div style={{ display: 'flex', gap: '.7rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                <a className="lx-btn gold" href="https://wa.me/923228742404" target="_blank" rel="noreferrer">
                  <Fa c="fa-brands fa-whatsapp" s={17} /> WhatsApp 03228742404
                </a>
                <Link className="lx-btn light" href="/contact"><Fa c="fa-regular fa-envelope" s={15} /> Contact Form</Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
