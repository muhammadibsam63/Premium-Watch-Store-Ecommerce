'use client';
import { usePathname } from 'next/navigation';

/* Public chrome (header/footer/banner) must never appear on auth or
   admin routes. The root layout is server-rendered with the initial
   pathname, but it persists across client-side navigation — so the
   gate also checks the live pathname on the client. */
const BARE = ['/admin', '/login', '/signup', '/forgot-password', '/reset-password', '/verify-email'];

export default function ChromeGate({ children }) {
  const path = usePathname() || '/';
  if (BARE.some((p) => path === p || path.startsWith(p + '/'))) return null;
  return children;
}
