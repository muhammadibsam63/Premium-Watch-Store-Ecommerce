import { connectDB } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { json, handle } from '../_helpers';
import { parseRange, getDashboardData } from '../_bi';

export const dynamic = 'force-dynamic';

/** GET /api/admin/dashboard?range=today|7|30|90|custom&from=YYYY-MM-DD&to=YYYY-MM-DD
 *  All analytics are aggregated server-side from live orders/users/products
 *  for the selected Asia/Karachi date range. */
export async function GET(req) {
  try {
    await requireAdmin('dashboard'); await connectDB();
    const range = parseRange(new URL(req.url).searchParams);
    return json(await getDashboardData(range));
  } catch (e) { return handle(e); }
}
