export default function robots() {
  const base = (process.env.NEXT_PUBLIC_APP_URL || 'https://aureve-watches.vercel.app').replace(/\/$/, '');
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin', '/account', '/api', '/checkout', '/cart', '/wishlist',
        '/login', '/signup', '/forgot-password', '/reset-password',
        '/verify-email', '/order-success', '/track-order', '/search',
      ],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
