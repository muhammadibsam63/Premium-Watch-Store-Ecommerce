import { getSessionUser } from '@/lib/auth.js';
import WatchStudio from '@/components/account/WatchStudio.js';
import { watchConfigs } from '@/components/account/accountLib.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My Watch Studio — AUREVÉ' };

export default async function WatchStudioPage() {
  const user = await getSessionUser();
  if (!user) return null;
  const configs = await watchConfigs(user._id);
  return (
    <div>
      <div className="acct-head acct-reveal">
        <p className="eyebrow">Account</p>
        <h1>My Watch <em>Studio</em></h1>
        <p>Your saved Build Your Watch configurations — priced live by the atelier, ready to order.</p>
      </div>
      <WatchStudio initial={configs} />
    </div>
  );
}
