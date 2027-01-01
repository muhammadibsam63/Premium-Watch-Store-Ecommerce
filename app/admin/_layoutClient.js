'use client';
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import { Toasts } from '@/components/admin/ui';
import { hasPermission, ROLE_PERMISSIONS } from '@/lib/utils';
import { AdminAuthContext, AdminLoading, adminApi, fetchAdminUser } from './_guard';

/* Client layout guard: the session cookie belongs to the API domain, so
 * staff identity is resolved in the browser via GET /api/auth/me and
 * shared with pages through AdminAuthContext (see _guard.js).
 * /admin/login renders bare; every other admin route requires staff —
 * non-staff are redirected to /admin/login. */
export default function AdminLayoutClient({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === '/admin/login';
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bellCount, setBellCount] = useState(0);

  // Re-check whenever entering/leaving the login route (sign-in/out does
  // not remount this layout), and once on first load.
  useEffect(() => {
    if (isLogin) { setUser(null); setLoading(false); return undefined; }
    let live = true;
    setLoading(true);
    fetchAdminUser().then((u) => {
      if (!live) return;
      setUser(u);
      setLoading(false);
      if (!u) router.replace('/admin/login');
    });
    return () => { live = false; };
  }, [isLogin, router]);

  // Bell: unread notifications + new support messages (non-critical).
  useEffect(() => {
    if (!user || isLogin) return undefined;
    let live = true;
    (async () => {
      let count = 0;
      try {
        if (hasPermission(user.role, 'notifications')) {
          const d = await adminApi('/api/admin/notifications?limit=1');
          count += d?.stats?.unread || 0;
        }
      } catch { /* bell is non-critical */ }
      try {
        if (hasPermission(user.role, 'support')) {
          const d = await adminApi('/api/admin/support?status=new&limit=1');
          count += d?.total || 0;
        }
      } catch { /* bell is non-critical */ }
      if (live) setBellCount(count);
    })();
    return () => { live = false; };
  }, [user, isLogin, pathname]);

  const ctx = useMemo(() => ({ user, loading }), [user, loading]);

  if (isLogin) return (<><Toasts />{children}</>);
  if (loading || !user) {
    return (
      <AdminAuthContext.Provider value={ctx}>
        <Toasts />
        <div style={{ padding: 32 }}><AdminLoading label="Checking your session…" /></div>
      </AdminAuthContext.Provider>
    );
  }
  return (
    <AdminAuthContext.Provider value={ctx}>
      <AdminShell
        user={{ name: user.name, email: user.email, role: user.role }}
        perms={ROLE_PERMISSIONS[user.role] || []}
        bellCount={bellCount}
      >
        {children}
      </AdminShell>
    </AdminAuthContext.Provider>
  );
}
