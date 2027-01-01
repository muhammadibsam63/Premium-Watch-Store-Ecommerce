'use client';
import ProfileForm from '@/components/account/ProfileForm.js';
import { api, useAccountData, AccountState, optional, fmtDate } from '@/components/account/clientAccount.js';

export default function ProfileClient({ uploadConfigured = false }) {
  const { loading, error, data: user, retry } = useAccountData(async () => {
    const [profile, emailChange] = await Promise.all([
      api('/api/account/profile'),
      optional(api('/api/account/email-change'), {}),
    ]);
    return { ...profile.user, pendingEmail: emailChange.pendingEmail || '' };
  });
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>My <em>Profile</em></h1>
        <p>Keep your name, picture and phone current for smooth delivery and warranty care.</p>
      </div>
      {loading || error || !user
        ? <AccountState loading={loading} error={error} retry={retry} />
        : <ProfileForm user={user} uploadConfigured={uploadConfigured} memberSince={fmtDate(user.createdAt)} />}
    </div>
  );
}
