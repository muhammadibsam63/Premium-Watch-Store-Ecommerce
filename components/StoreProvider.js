'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

export function guestId() {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem('aureve_guest');
  if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : 'g' + Date.now() + Math.random()); localStorage.setItem('aureve_guest', id); }
  return id;
}
export async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', 'x-guest-id': guestId(), ...(opts.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export default function StoreProvider({ children }) {
  const [cart, setCart] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [wishCount, setWishCount] = useState(0);
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const toast = useCallback((msg, type = 'success') => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const refreshCart = useCallback(async () => {
    try { const d = await api('/api/cart'); setCart(d.cart); return d.cart; } catch { return null; }
  }, []);
  const refreshWish = useCallback(async () => {
    try { const d = await api('/api/wishlist'); setWishCount(d.products?.length || 0); } catch {}
  }, []);

  useEffect(() => { refreshCart(); refreshWish(); }, [refreshCart, refreshWish]);

  const addToCart = useCallback(async (payload, { open = true } = {}) => {
    try {
      const d = await api('/api/cart', { method: 'POST', body: JSON.stringify({ action: 'add', qty: 1, ...payload }) });
      setCart(d.cart);
      toast('Added to your bag');
      if (open) setCartOpen(true);
      api('/api/analytics', { method: 'POST', body: JSON.stringify({ type: 'add_to_cart', productSlug: payload.slug || null }) }).catch(() => {});
      return true;
    } catch (e) { toast(e.message, 'error'); return false; }
  }, [toast]);

  const toggleWish = useCallback(async (slug) => {
    try {
      const d = await api('/api/wishlist', { method: 'POST', body: JSON.stringify({ slug }) });
      setWishCount(d.count);
      toast(d.wishlisted ? 'Saved to wishlist' : 'Removed from wishlist');
      return d.wishlisted;
    } catch (e) { toast(e.message, 'error'); return null; }
  }, [toast]);

  const cartCount = cart?.items?.reduce((s, i) => s + (i.savedForLater ? 0 : i.qty), 0) || 0;

  return (
    <Ctx.Provider value={{ cart, setCart, cartOpen, setCartOpen, cartCount, wishCount, toast, refreshCart, refreshWish, addToCart, toggleWish }}>
      {children}
      <div className="toast-wrap" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.type === 'error' ? 'error' : ''}`}>{t.msg}</div>)}
      </div>
    </Ctx.Provider>
  );
}
