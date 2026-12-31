import Link from 'next/link';
import ContactForm from '@/components/ContactForm';
import { Reveal } from '@/components/Motion';
const Fa = ({ c, s = 16 }) => <i className={c} aria-hidden="true" style={{ fontSize: s, lineHeight: 1, flex: 'none' }} />;
export const metadata = { title: 'Contact', description: 'Contact AUREVÉ WATCHES by email, WhatsApp or Instagram.' };
export default function ContactPage() {
  return (
    <>
      <section className="lx-hero">
        <span className="lx-hero-index" aria-hidden="true">✉</span>
        <div className="container-wide lx-hero-inner">
          <nav className="lx-crumbs on-dark" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span className="sep">/</span><span aria-current="page">Contact</span>
          </nav>
          <div style={{ marginTop: '1.6rem' }}><span className="lx-eyebrow on-dark">Contact</span></div>
          <h1>Speak with <em>the atelier</em></h1>
          <p className="lx-lead">Sizing advice, order support, warranty — a human replies within one working day.</p>
        </div>
      </section>
      <section className="lx-section">
        <div className="container-wide">
          <div className="lx-contact-grid">
            <Reveal>
              <div>
                <span className="lx-eyebrow">Official Contact</span>
                <h2 style={{ fontFamily: 'var(--font-display)', fontWeight: 550, fontSize: 'clamp(1.9rem,3.6vw,2.6rem)', color: 'var(--forest)', margin: '.8rem 0 1.6rem', lineHeight: 1.15 }}>
                  Three doors, <em className="lx-serif-i">one house</em>
                </h2>
                <a className="lx-contact-card" href="https://wa.me/923228742404" target="_blank" rel="noreferrer">
                  <span className="fi"><Fa c="fa-brands fa-whatsapp" s={24} /></span>
                  <span><strong>WhatsApp</strong>
                    <p><b>03228742404</b> — fastest response, sizing photos welcome.</p></span>
                </a>
                <a className="lx-contact-card" href="mailto:muhammadibsam63@gmail.com">
                  <span className="fi"><Fa c="fa-regular fa-envelope" s={21} /></span>
                  <span><strong>Email</strong>
                    <p><b>muhammadibsam63@gmail.com</b> — for orders, warranty and press.</p></span>
                </a>
                <a className="lx-contact-card" href="https://www.instagram.com/muhammad_ibsam_09/" target="_blank" rel="noreferrer">
                  <span className="fi"><Fa c="fa-brands fa-instagram" s={22} /></span>
                  <span><strong>Instagram</strong>
                    <p><b>@muhammad_ibsam_09</b> — new references and atelier notes.</p></span>
                </a>
                <div className="lx-contact-card">
                  <span className="fi"><Fa c="fa-regular fa-clock" s={21} /></span>
                  <span><strong>Response Time</strong>
                    <p>Within one working day, every day the atelier bench is lit.</p></span>
                </div>
              </div>
            </Reveal>
            <Reveal delay={0.1}><ContactForm /></Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
