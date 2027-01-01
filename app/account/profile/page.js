/* Server wrapper only (metadata). Data loads client-side via the Express
   API — the session cookie belongs to the API domain, so the Next server
   cannot read it. See components/account/clientAccount.js. */
import ProfileClient from '@/components/account/pages/ProfileClient.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My Profile' };
export default function Page() {
  const uploadConfigured = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET,
  );
  return <ProfileClient uploadConfigured={uploadConfigured} />;
}
