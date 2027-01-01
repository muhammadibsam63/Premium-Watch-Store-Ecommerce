import AdminLayoutClient from './_layoutClient';
import '@/styles/luxury-users.css';
import '@/styles/luxury-command.css';
import '@/styles/flagship-admin.css';

export const metadata = { title: 'House Console — AUREVÉ', robots: { index: false, follow: false } };

/* Server shell only (metadata + styles). The staff guard runs client-side
 * in _layoutClient.js: the session cookie is issued by the API domain,
 * so the Next server cannot read it. */
export default function AdminLayout({ children }) {
  return <AdminLayoutClient>{children}</AdminLayoutClient>;
}
