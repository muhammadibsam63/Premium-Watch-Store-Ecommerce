import { Suspense } from 'react';
import AuthShell from '@/components/account/AuthShell.js';
import { ResetForm } from '@/components/account/AuthForms.js';

export const metadata = {
  title: 'Reset Password',
  description: 'Choose a new password for your AUREVÉ account.',
  robots: { index: false, follow: false },
};
export default function ResetPasswordPage() {
  return (
    <AuthShell image="/images/blackMesh.jpg" imageAlt="AUREVÉ timepiece on black mesh" eyebrow="Account recovery" title={<>Choose a New <em>Password</em></>}
      subtitle="Pick a strong password you have not used before — at least 8 characters with letters and numbers.">
      <Suspense fallback={<p className="muted">Loading…</p>}><ResetForm /></Suspense>
    </AuthShell>
  );
}
