import { connectDB } from '@/lib/db';
import { AnalyticsEvent, Product } from '@/lib/models';
import { requireUser, apiError, rateLimit } from '@/lib/auth';
import { recentlyViewed } from '@/components/account/accountLib.js';

// Recently viewed, DB-backed per user (AnalyticsEvent product_view rows).
// GET    — the user's viewed pieces, newest first.
// POST   — sync guest localStorage slugs ({ slugs: [...] }, newest first) into
//          the account history; only real published slugs are stored.
// DELETE — clear the user's viewing history.
export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({ products: await recentlyViewed(user._id) });
  } catch (e) { return apiError(e); }
}

export async function POST(req) {
  try {
    const user = await requireUser();
    if (!rateLimit(`acct-recent:${user._id}`, 20, 60000)) {
      return Response.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });
    }
    const { slugs } = await req.json().catch(() => ({}));
    const wanted = [...new Set((Array.isArray(slugs) ? slugs : [])
      .filter((s) => typeof s === 'string' && s.length < 120))].slice(0, 12);
    if (!wanted.length) return Response.json({ products: await recentlyViewed(user._id), synced: 0 });
    await connectDB();
    const real = await Product.find({ slug: { $in: wanted }, status: 'published' }).select('slug').lean();
    const realSlugs = new Set(real.map((p) => p.slug));
    const existing = await AnalyticsEvent.find({ userId: user._id, type: 'product_view', productSlug: { $in: wanted } })
      .select('productSlug').lean();
    const have = new Set(existing.map((e) => e.productSlug));
    const now = Date.now();
    const fresh = wanted.filter((s) => realSlugs.has(s) && !have.has(s));
    if (fresh.length) {
      await AnalyticsEvent.insertMany(fresh.map((slug, i) => ({
        type: 'product_view', productSlug: slug, userId: user._id,
        // Preserve guest order (newest first) without faking a view "now".
        meta: { source: 'guest-sync', viewedAt: new Date(now - (i + 1) * 60000).toISOString() },
      })));
    }
    return Response.json({ products: await recentlyViewed(user._id), synced: fresh.length });
  } catch (e) { return apiError(e); }
}

export async function DELETE() {
  try {
    const user = await requireUser();
    await connectDB();
    const r = await AnalyticsEvent.deleteMany({ userId: user._id, type: 'product_view' });
    return Response.json({ ok: true, cleared: r.deletedCount || 0 });
  } catch (e) { return apiError(e); }
}
