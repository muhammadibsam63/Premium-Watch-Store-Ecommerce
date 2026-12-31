import AuthShell from '@/components/account/AuthShell.js';
import { ForgotForm } from '@/components/account/AuthForms.js';

export const metadata = {
  title: 'Forgot Password',
  description: 'Request a secure link to reset your AUREVÉ account password.',
  robots: { index: false, follow: false },
};
export default function ForgotPasswordPage() {
  return (
    <AuthShell image="/images/blackLeather.jpg" imageAlt="AUREVÉ timepiece on black leather" eyebrow="Account recovery" title={<>Forgot <em>Password?</em></>}
      subtitle="Enter the email you registered with and we will send you a secure link to choose a new password.">
      <ForgotForm />
    </AuthShell>
  );
}
