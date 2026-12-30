import { connectDB } from '@/lib/db';
import * as M from '@/lib/models';
import { requireAdmin, logActivity } from '@/lib/auth';
import { handle } from '../../_helpers';

const COLLECTIONS = ['Category','Collection','Product','Order','Coupon','Review','Question','CustomizerOption','Banner','Page','BlogPost','Newsletter','ContactMessage','StoreSettings','Campaign','Media','InventoryTx'];
export async function GET() {
  try {
    const actor = await requireAdmin('security'); await connectDB();
    const data = {}; const counts = {};
    for (const name of COLLECTIONS) {
      const rows = await M[name].find().lean();
      counts[name] = rows.length;
      data[name] = rows;
    }
    counts.User = await M.User.countDocuments();
    counts.Cart = await M.Cart.countDocuments();
    counts.Wishlist = await M.Wishlist.countDocuments();
    counts.AnalyticsEvent = await M.AnalyticsEvent.countDocuments();
    await logActivity(actor, 'backup-export', 'Security', '', Object.entries(counts).map(([k, v]) => `${k}:${v}`).join(' '));
    const payload = { exportedAt: new Date().toISOString(), exportedBy: actor.email,
      note: 'Business data export. User password hashes, carts, wishlists and raw analytics are counted but not included.',
      counts, data };
    return new Response(JSON.stringify(payload, null, 2), {
      headers: { 'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="aureve-backup-${new Date().toISOString().slice(0, 10)}.json"` },
    });
  } catch (e) { return handle(e); }
}
