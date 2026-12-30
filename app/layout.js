import './globals.css';
import '@/styles/luxury-home.css';
import '@/styles/luxury-shop.css';
import '@/styles/luxury-auth.css';
import '@/styles/luxury-admin.css';
import '@/styles/fonts.css';
import '@fortawesome/fontawesome-free/css/all.min.css';
import { headers } from 'next/headers';
import StoreProvider from '@/components/StoreProvider';
import Header from '@/components/Header';
import Footer from '@/components/Footer';
import { Preloader, ScrollProgress } from '@/components/Motion';
import { getSettings } from '@/lib/data';
import Logo from '@/components/Logo';
import VerifyBanner from '@/components/VerifyBanner';


const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://aureve-watches.vercel.app';
export const metadata = {
  metadataBase: new URL(APP_URL),
  title: { default: 'AUREVÉ — Timeless By Design | Luxury Watches', template: '%s | AUREVÉ' },
  description: 'AUREVÉ luxury watches in Emerald Royal. Automatic, chronograph, minimalist and limited edition timepieces with insured delivery across Pakistan.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon.svg', apple: '/icons/icon-192.png' },
  openGraph: { title: 'AUREVÉ — Timeless By Design', description: 'Luxury watches composed in Emerald Royal.', type: 'website', siteName: 'AUREVÉ WATCHES', images: ['/images/hero-emerald.webp'] },
  twitter: { card: 'summary_large_image', title: 'AUREVÉ — Timeless By Design', description: 'Luxury watches composed in Emerald Royal.' },
};

export const viewport = { themeColor: '#063D32' };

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
      <body>
        <StoreProvider>
          <Preloader />
          <ScrollProgress />
          {!bare && <Header announcement={settings.announcement} />}
          {!bare && <VerifyBanner />}
          <main>
            {maintenance ? (
              <section className="section center container-narrow">
                <Logo />
                <h1 style={{ margin: '2rem 0 1rem' }}>The Atelier Is Briefly Closed</h1>
                <p className="muted">{settings.maintenance.message || 'We are refining the boutique and will return shortly.'}</p>
                <p style={{ marginTop: '1.4rem' }}>For urgent enquiries, WhatsApp <a className="gold" href="https://wa.me/923228742404">03228742404</a>.</p>
              </section>
            ) : children}
          </main>
          {!bare && <Footer />}
        </StoreProvider>
        <script dangerouslySetInnerHTML={{ __html: `if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))}` }} />
      </body>
    </html>
  );
}
