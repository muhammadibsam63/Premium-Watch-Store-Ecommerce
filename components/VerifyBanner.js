'use client';
import { useEffect, useState } from 'react';
import { ResendVerifyButton } from './VerifyActions.js';
import { api } from './StoreProvider.js';

// Persistent banner for signed-in customers whose email is not verified yet.
export default function VerifyBanner() {
  const [user, setUser] = useState(null);
  useEffect(() => {
    let live = true;
    api('/api/auth/me').then((d) => { if (live) setUser(d.user || null); }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!user || user.role !== 'customer' || user.emailVerified) return null;
  return (
    <div className="verify-banner" role="status">
      <div className="container verify-banner-inner">
        <p>
          <i className="fa-solid fa-envelope-open-text" aria-hidden="true" />
          <strong>Verify your email</strong>
          <span className="verify-banner-sub">— enter the 6-digit code we sent to {user.email} to unlock checkout.</span>
        </p>
        <div className="flex gap-sm" style={{ flexWrap: 'wrap' }}>
          <a className="btn btn-gold btn-sm" href="/verify-email">Verify Now</a>
          <ResendVerifyButton className="btn btn-light btn-sm" label="Resend Code" />
        </div>
      </div>
    </div>
  );
}
