import { getSessionUser } from '@/lib/auth';
import { trackEvent } from '@/lib/commerce';
export async function POST(req) {
  try {
    const { type, productSlug, value } = await req.json();
    if (!['product_view','add_to_cart','checkout_start','search','wishlist_add'].includes(type)) return Response.json({ ok: false }, { status: 400 });
    const user = await getSessionUser().catch(() => null);
    await trackEvent(type, { productSlug, userId: user?._id, guestId: req.headers.get('x-guest-id'), value });
    return Response.json({ ok: true });
  } catch { return Response.json({ ok: false }); }
}
