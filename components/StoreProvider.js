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
  /* Added-to-bag confirmation consumed by the cart drawer (Header). */
  const [lastAdded, setLastAdded] = useState(null);
  const idRef = useRef(0);

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback((msg, type = 'success') => {
    const id = ++idRef.current;
    setToasts((t) => [...t.slice(-2), { id, msg, type }]);
    setTimeout(() => dismissToast(id), 4600);
  }, [dismissToast]);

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
      const line = d.cart?.items?.find((i) => i.slug === payload.slug && !i.savedForLater)
        || d.cart?.items?.filter((i) => !i.savedForLater).slice(-1)[0];
      setLastAdded({ name: line?.name || null, image: line?.image || null, at: Date.now() });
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
    <Ctx.Provider value={{ cart, setCart, cartOpen, setCartOpen, cartCount, wishCount, toast, refreshCart, refreshWish, addToCart, toggleWish, lastAdded, clearLastAdded: () => setLastAdded(null) }}>
      {children}
      <div className="toast-wrap fc-toast-wrap" aria-live="polite">
        {toasts.map((t) => {
          const title = t.type === 'error' ? 'PLEASE NOTE'
            : /bag/i.test(t.msg) ? 'ADDED TO BAG'
            : /wishlist/i.test(t.msg) ? 'WISHLIST'
            : /list|welcome/i.test(t.msg) ? 'THE AUREVÉ LIST' : 'AUREVÉ®';
          return (
            <div key={t.id} className={`toast fc-toast ${t.type === 'error' ? 'error' : ''}`} role={t.type === 'error' ? 'alert' : 'status'}>
              <span className="fc-toast-mark" aria-hidden="true">
                <i className={t.type === 'error' ? 'fa-solid fa-circle-exclamation' : /bag/i.test(t.msg) ? 'fa-solid fa-bag-shopping' : 'fa-solid fa-gem'} />
              </span>
              <span className="fc-toast-body">
                <span className="fc-toast-title">{title}</span>
                <span className="fc-toast-msg">{t.msg}</span>
              </span>
              <button type="button" className="fc-toast-x" aria-label="Dismiss notification" onClick={() => dismissToast(t.id)}>
                <i className="fa-solid fa-xmark" aria-hidden="true" />
              </button>
              <span className="fc-toast-bar" aria-hidden="true" />
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}
