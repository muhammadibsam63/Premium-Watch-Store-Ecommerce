'use client';
/* Checkout identity/addresses load client-side: the session cookie is
   issued by the Express API domain, invisible to the Next server.
   Guests check out as before — a 401 simply means no saved addresses. */
import { useEffect, useState } from 'react';
import CheckoutView from '@/components/checkout/CheckoutView.js';
import { api } from '@/components/checkout/ui.js';

export default function CheckoutLoader() {
  const [state, setState] = useState({ loading: true, user: null, addresses: [] });
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const me = await api('/api/auth/me');
        let addresses = [];
        try {
          const d = await api('/api/account/addresses');
          addresses = d.addresses || [];
        } catch {}
        if (live) setState({ loading: false, user: me.user || null, addresses });
      } catch {
        if (live) setState({ loading: false, user: null, addresses: [] });
      }
    })();
    return () => { live = false; };
  }, []);
  if (state.loading) {
    return (
      <div className="empty" role="status" aria-live="polite">
        <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />
        <p>Preparing your checkout…</p>
      </div>
    );
  }
  return <CheckoutView user={state.user} addresses={state.addresses} />;
}
