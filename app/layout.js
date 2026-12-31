import './globals.css';
import '@/styles/fonts.css';
import '@/styles/luxury-home.css';
import '@/styles/luxury-shop.css';
import '@/styles/luxury-auth.css';
import '@/styles/luxury-admin.css';
import '@fortawesome/fontawesome-free/css/all.min.css';
import '@/styles/v11-fixes.css';
import '@/styles/v12-fixes.css';
import '@/styles/v13-filter.css';
import { headers } from 'next/headers';
import StoreProvider from '@/components/StoreProvider';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import ChromeGate from '@/components/ChromeGate';
import Preloader from '@/components/Preloader';
import { MotionProvider, ScrollProgress } from '@/components/Motion';
import { getSettings } from '@/lib/data';
import Logo from '@/components/Logo';
import VerifyBanner from '@/components/VerifyBanner';

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://aureve-watches.vercel.app').replace(/\/$/, '');
const DESCRIPTION =
  'AUREVÉ luxury watches in deep emerald and champagne gold. Automatic, chronograph, minimalist and limited edition timepieces with insured delivery across Pakistan.';

export const metadata = {
  metadataBase: new URL(APP_URL),
  title: { default: 'AUREVÉ WATCHES — Timeless By Design | Luxury Watches', template: '%s | AUREVÉ WATCHES' },
  description: DESCRIPTION,
  applicationName: 'AUREVÉ WATCHES',
  keywords: [
    'AUREVÉ', 'luxury watches Pakistan', 'automatic watches', 'chronograph watches',
    'minimalist watches', 'limited edition watches', 'emerald gold watch',
  ],
  authors: [{ name: 'AUREVÉ WATCHES' }],
  creator: 'AUREVÉ WATCHES',
  publisher: 'AUREVÉ WATCHES',
  category: 'shopping',
  alternates: { canonical: '/' },
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon.svg', apple: '/icons/icon-192.png' },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
  openGraph: {
    title: 'AUREVÉ WATCHES — Timeless By Design',
    description: DESCRIPTION,
    url: APP_URL,
    type: 'website',
    siteName: 'AUREVÉ WATCHES',
    locale: 'en_PK',
    images: [{ url: '/images/hero-emerald.webp', width: 1000, height: 1250, alt: 'AUREVÉ luxury watch in deep emerald and champagne gold' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'AUREVÉ WATCHES — Timeless By Design',
    description: DESCRIPTION,
    images: ['/images/hero-emerald.webp'],
  },
  formatDetection: { telephone: false },
};

export const viewport = {
  themeColor: '#05291F',
  colorScheme: 'light',
  width: 'device-width',
  initialScale: 1,
};

/* Organization + WebSite structured data. Contact details mirror the
   public footer exactly; no ratings/reviews are claimed here. */
const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${APP_URL}/#organization`,
      name: 'AUREVÉ WATCHES',
      alternateName: 'AUREVÉ',
      url: APP_URL,
      logo: `${APP_URL}/icons/icon-512.png`,
      email: 'muhammadibsam63@gmail.com',
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: 'muhammadibsam63@gmail.com',
        telephone: '+92-322-8742404',
        areaServed: 'PK',
        availableLanguage: ['en', 'ur'],
      },
      sameAs: ['https://www.instagram.com/muhammad_ibsam_09/'],
    },
    {
      '@type': 'WebSite',
      '@id': `${APP_URL}/#website`,
      name: 'AUREVÉ WATCHES',
      url: APP_URL,
      publisher: { '@id': `${APP_URL}/#organization` },
      inLanguage: 'en-PK',
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${APP_URL}/search?q={search_term_string}` },
        'query-input': 'required name=search_term_string',
      },
    },
  ],
};

const BARE = ['/admin', '/login', '/signup', '/forgot-password', '/reset-password', '/verify-email'];

export default async function RootLayout({ children }) {
  const h = await headers();
  const path = h.get('x-pathname') || '/';
  const bare = BARE.some((p) => path === p || path.startsWith(p + '/'));
  let settings = {};
  try { settings = await getSettings(); } catch {}
  const maintenance = settings.maintenance?.enabled && !path.startsWith('/admin') && !bare;

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Self-hosted fonts: preload only the faces used above the fold. */}
        <link rel="preload" href="/fonts/CormorantGaramond-600.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/PlayfairDisplay-600.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/Inter-400.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/Inter-600.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
        />
      </head>
      <body>
        {/* Mark the preloader active before first paint so reveal motion
            waits for the curtain; noscript + CSS failsafes guarantee the
            overlay can never trap content. */}
        <script dangerouslySetInnerHTML={{ __html: `document.documentElement.dataset.preloader='active'` }} />
        <noscript>
          <style>{`.aureve-preloader{display:none!important}`}</style>
        </noscript>
        <a className="skip-link" href="#main-content">Skip to main content</a>
        <StoreProvider>
          <MotionProvider>
            <Preloader />
            <ChromeGate><ScrollProgress /></ChromeGate>
            <ChromeGate><Header announcement={settings.announcement} /></ChromeGate>
            <ChromeGate><VerifyBanner /></ChromeGate>
            <main id="main-content" tabIndex={-1}>
              {maintenance ? (
                <section className="section center container-narrow">
                  <Logo />
                  <h1 style={{ margin: '2rem 0 1rem' }}>The Atelier Is Briefly Closed</h1>
                  <p className="muted">{settings.maintenance.message || 'We are refining the boutique and will return shortly.'}</p>
                  <p style={{ marginTop: '1.4rem' }}>For urgent enquiries, WhatsApp <a className="gold" href="https://wa.me/923228742404">03228742404</a>.</p>
                </section>
              ) : children}
            </main>
            <ChromeGate><Footer /></ChromeGate>
          </MotionProvider>
        </StoreProvider>
        <script dangerouslySetInnerHTML={{ __html: `if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))}` }} />
      </body>
    </html>
  );
}
