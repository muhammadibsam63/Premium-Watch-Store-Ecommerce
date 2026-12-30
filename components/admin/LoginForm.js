'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, TriangleAlert } from 'lucide-react';
import { api, toast, Field } from './ui';

const STAFF_ROLES = ['super_admin', 'admin', 'product_manager', 'order_manager', 'support'];

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const data = await api('/api/auth/login', { method: 'POST', body: { email: email.trim(), password } });
      const role = data?.user?.role;
      if (!STAFF_ROLES.includes(role)) {
        setError('This account does not have admin access.');
        setBusy(false);
        return;
      }
      toast(`Welcome back, ${data.user.name || 'admin'}`);
      router.push('/admin'); router.refresh();
    } catch (err) {
      setError(err.message); toast(err.message, 'error'); setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate={false}>
      <Field label="Email">
        <input className="input" type="email" required autoComplete="email" autoFocus
          value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@aureve.pk" />
      </Field>
      <Field label="Password">
        <div className="adm-pass">
          <input className="input" type={show ? 'text' : 'password'} required autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          <button type="button" onClick={() => setShow(!show)}
            aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </Field>
      {error && (
        <p className="adm-login-error" role="alert">
          <TriangleAlert size={16} /> <span>{error}</span>
        </p>
      )}
      <button className="btn btn-gold" type="submit" disabled={busy} style={{ width: '100%', marginTop: 6 }}>
        {busy ? <><span className="adm-spin" /> Signing in…</> : 'Enter the Atelier'}
      </button>
    </form>
  );
}
