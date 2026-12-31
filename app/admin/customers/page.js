import { redirect } from 'next/navigation';
export const dynamic = 'force-dynamic';
/* Legacy alias: Customers is now Users (Workstream A). The legacy
   /api/admin/customers API remains available for existing clients. */
export default function Page() { redirect('/admin/users'); }
