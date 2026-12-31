import { Suspense } from 'react';
import AuthShell from '@/components/account/AuthShell.js';
import { VerifyForm } from '@/components/account/AuthForms.js';

export const metadata = {
  title: 'Verify Email',
  description: 'Verify your email address to activate your AUREVÉ account and unlock checkout.',
  robots: { index: false, follow: false },
};
export default function VerifyEmailPage() {
  return (
    <AuthShell image="/images/goldDate.jpg" imageAlt="AUREVÉ gold date timepiece" eyebrow="One last step" title={<>Verify Your <em>Email</em></>}
      subtitle="Confirm your address with the 6-digit code from your inbox to activate your account and unlock checkout.">
      <Suspense fallback={<p className="muted">Loading…</p>}><VerifyForm /></Suspense>
    </AuthShell>
  );
}
