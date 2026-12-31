import { getSessionUser, publicUser } from '@/lib/auth.js';
import ProfileForm from '@/components/account/ProfileForm.js';
import { fmtDate } from '@/components/account/accountLib.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My Profile' };

export default async function ProfilePage() {
  const user = await getSessionUser();
  if (!user) return null;
  const uploadConfigured = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET,
  );
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>My <em>Profile</em></h1>
        <p>Keep your name, picture and phone current for smooth delivery and warranty care.</p>
      </div>
      <ProfileForm
        user={{
          ...publicUser(user), avatarUrl: user?.avatarUrl || '',
          firstName: user?.firstName || '', lastName: user?.lastName || '',
          displayName: user?.displayName || '', gender: user?.gender || '',
          dateOfBirth: user?.dateOfBirth ? new Date(user.dateOfBirth).toISOString().slice(0, 10) : '',
          pendingEmail: user?.pendingEmail || '',
        }}
        uploadConfigured={uploadConfigured}
        memberSince={fmtDate(user.createdAt)}
      />
    </div>
  );
}
