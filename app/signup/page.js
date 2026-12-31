import { Suspense } from 'react';
import AuthShell from '@/components/account/AuthShell.js';
import { SignupForm } from '@/components/account/AuthForms.js';

export const metadata = {
  title: 'Create Account',
  description: 'Create your AUREVÉ account for orders, wishlist, faster checkout and private previews.',
  robots: { index: false, follow: false },
};
export default function SignupPage() {
  return (
    <AuthShell image="/images/greenNato.jpg" imageAlt="AUREVÉ emerald timepiece on a green strap" eyebrow="Join the atelier" title={<>Create Your <em>Account</em></>}
      subtitle="One account for orders, wishlist, faster checkout and private previews. We email a 6-digit code — your account activates once you verify your address.">
      <Suspense fallback={<p className="muted">Loading…</p>}><SignupForm /></Suspense>
    </AuthShell>
  );
}
