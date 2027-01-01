'use client';
import SecurityPanel from '@/components/account/SecurityPanel.js';
import { api, useAccountData, AccountState } from '@/components/account/clientAccount.js';

export default function SecurityClient() {
  const { loading, error, data, retry } = useAccountData(async () => {
    const [me, sessions] = await Promise.all([api('/api/auth/me'), api('/api/account/sessions')]);
    return {
      user: me.user,
      session: {
        device: sessions.current?.device || 'Web browser',
        issuedAt: sessions.current?.issuedAt || null,
        expiresAt: sessions.current?.expiresAt || null,
        lastLoginAt: sessions.lastLoginAt || null,
      },
    };
  });
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>Security <em>Settings</em></h1>
        <p>Email verification, your password and your signed-in sessions.</p>
      </div>
      {loading || error || !data
        ? <AccountState loading={loading} error={error} retry={retry} />
        : <SecurityPanel user={data.user} session={data.session} />}
    </div>
  );
}
