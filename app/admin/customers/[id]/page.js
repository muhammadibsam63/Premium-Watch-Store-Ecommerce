import { redirect } from 'next/navigation';
export const dynamic = 'force-dynamic';
/* Legacy alias: customer detail is now the user detail page. */
export default async function Page({ params }) {
  const { id } = await params;
  redirect(`/admin/users/${id}`);
}
