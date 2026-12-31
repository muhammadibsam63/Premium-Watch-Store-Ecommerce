import { Suspense } from 'react';
import AuthShell from '@/components/account/AuthShell.js';
import { LoginForm } from '@/components/account/AuthForms.js';

export const metadata = {
  title: 'Sign In',
  description: 'Sign in to your AUREVÉ account to follow orders, wishlist pieces and warranty care.',
  robots: { index: false, follow: false },
};
export default function LoginPage() {
  return (
    <AuthShell eyebrow="Welcome back" title={<>Welcome <em>Back</em></>}
      subtitle="Sign in to your AUREVÉ account to follow orders, wishlist pieces and warranty care.">
      <Suspense fallback={<p className="muted">Loading…</p>}><LoginForm /></Suspense>
    </AuthShell>
  );
}
