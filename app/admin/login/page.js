import { redirect } from 'next/navigation';
import { Gem, ShieldCheck, ScrollText } from 'lucide-react';
import { getSessionUser } from '@/lib/auth';
import { isStaff } from '@/lib/utils';
import LoginForm from '@/components/admin/LoginForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'House Console Sign In — AUREVÉ', robots: { index: false, follow: false } };

export default async function AdminLoginPage() {
  const user = await getSessionUser();
  if (user && isStaff(user.role)) redirect('/admin');
  return (
    <div className="admin-login">
      <section className="adm-login-brand">
        <p className="eyebrow">Private Atelier · House Console</p>
        <h1 className="adm-word">AUREVÉ</h1>
        <p className="adm-sub adm-house">HOUSE CONSOLE</p>
        <div className="adm-login-rule" />
        <p className="lede">
          The house console — catalogue, orders, clients and craft,
          administered behind emerald and gold.
        </p>
        <div className="adm-login-points">
          <span><Gem size={17} /> Catalogue, collections and Build Your Watch</span>
          <span><ScrollText size={17} /> Orders, payments and every action logged</span>
          <span><ShieldCheck size={17} /> Role-based access, enforced on the server</span>
        </div>
      </section>
      <section className="adm-login-form">
        <div className="adm-login-card">
          <p className="eyebrow">AUREVÉ · HOUSE CONSOLE</p>
          <h2>Welcome back</h2>
          <p className="muted" style={{ marginBottom: 24 }}>Sign in with your staff account to continue.</p>
          <LoginForm />
          <p className="adm-login-foot">Staff accounts only · AUREVÉ® House Console · Emerald Royal</p>
        </div>
      </section>
    </div>
  );
}
