import { redirect } from 'next/navigation';
export const dynamic = 'force-dynamic';
/* Legacy alias: Homepage CMS is now Homepage Studio. */
export default function Page() { redirect('/admin/homepage-studio'); }
