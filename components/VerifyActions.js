'use client';
import { useEffect, useRef, useState } from 'react';
import { toast } from '@/components/checkout/ui.js';
import { apiUrl, guestHeaders } from '@/lib/api.js';

export function VerifiedBadge({ verified, size }) {
  if (verified) {
    return (
      <span className="badge badge-verified" style={size ? { fontSize: size } : undefined}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.25" />
          <path d="M8 12.5l2.6 2.6L16 9.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Email Verified
      </span>
    );
  }
  return (
    <span className="badge badge-red" style={size ? { fontSize: size } : undefined}>
      <i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /> Email Not Verified
    </span>
  );
}

// Resend verification code with 60s cooldown countdown + visible feedback.
export function ResendVerifyButton({ className = 'btn btn-ghost', label = 'Resend Code', onSent, email }) {
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const timer = useRef(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  function startCooldown(seconds) {
    setCooldown(seconds);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => {
      setCooldown((s) => {
        if (s <= 1) { clearInterval(timer.current); return 0; }
        return s - 1;
      });
    }, 1000);
  }
  async function resend() {
    if (busy || cooldown > 0) return;
    setBusy(true);
    try {
      const res = await fetch(apiUrl('/api/auth/resend-verify'), {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...guestHeaders() },
        body: JSON.stringify(email ? { email } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429 && data.retryAfter) {
        startCooldown(data.retryAfter);
        toast(data.error || `Please wait ${data.retryAfter} seconds before requesting another code.`, 'error');
        return;
      }
      if (!res.ok) throw new Error(data.error || 'Could not resend the code. Please try again.');
      if (data.alreadyVerified) { toast('Your email is already verified.'); return; }
      if (data.emailConfigured === false) {
        toast('Email delivery is not configured on this store yet, so the code could not be sent.', 'error');
      } else {
        toast(data.message || 'A new verification code has been sent to your email.');
      }
      startCooldown(data.cooldownSeconds || 60);
      onSent?.(data);
    } catch (e) { toast(e.message, 'error'); }
    finally { setBusy(false); }
  }
  return (
    <button type="button" className={`${className} lx-resend`} disabled={busy || cooldown > 0}
      onClick={resend} aria-live="polite" aria-busy={busy}>
      {busy ? <span className="authx-spin" aria-hidden="true" />
        : cooldown > 0 ? <i className="fa-regular fa-clock" aria-hidden="true" />
        : <i className="fa-solid fa-paper-plane" aria-hidden="true" />}
      {busy ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : label}
    </button>
  );
}

export function GoldCheck({ size = 84 }) {
  return (
    <span className="gold-check-wrap" aria-hidden="true">
      <svg className="gold-check" width={size} height={size} viewBox="0 0 100 100" fill="none">
        <circle className="gold-check-ring" cx="50" cy="50" r="45" stroke="url(#aureveGold)" strokeWidth="3" />
        <path className="gold-check-mark" d="M31 52l13 13 25-28" stroke="url(#aureveGold)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <defs>
          <linearGradient id="aureveGold" x1="0" y1="0" x2="100" y2="100">
            <stop offset="0%" stopColor="#D6B36A" /><stop offset="100%" stopColor="#E7CC91" />
          </linearGradient>
        </defs>
      </svg>
    </span>
  );
}
