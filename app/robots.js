export default function robots() {
  const base = process.env.NEXT_PUBLIC_APP_URL || 'https://aureve-watches.vercel.app';
  return { rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/account', '/api', '/checkout', '/cart'] }, sitemap: `${base}/sitemap.xml` };
}
