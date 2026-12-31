import { redirect } from 'next/navigation';
export const dynamic = 'force-dynamic';
/* Legacy route — Wishlists (Customers) now carries records + analytics. */
export default function Page() { redirect('/admin/wishlists'); }
