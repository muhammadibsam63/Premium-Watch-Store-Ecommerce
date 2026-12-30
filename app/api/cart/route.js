import { connectDB } from '@/lib/db';
import { Product } from '@/lib/models';
import { getSessionUser, apiError } from '@/lib/auth';
import { getOrCreateCart, priceCart, customPrice } from '@/lib/commerce';
import { productPrice } from '@/lib/utils';

async function ctx(req) {
  await connectDB();
  const user = await getSessionUser();
  const guestId = req.headers.get('x-guest-id') || 'guest-anon';
  const cart = await getOrCreateCart(user, guestId);
  return { user, guestId, cart };
}
async function respond(cart, user) {
  const priced = await priceCart(cart, user);
  const saved = cart.items.filter((i) => i.savedForLater).map((i) => JSON.parse(JSON.stringify(i)));
  return Response.json({ cart: { ...priced, items: [...priced.lines, ...saved], couponCode: cart.couponCode || null } });
}
export async function GET(req) {
  try { const { user, cart } = await ctx(req); return respond(cart, user); }
  catch (e) { return apiError(e); }
}
export async function POST(req) {
  try {
    const { user, cart } = await ctx(req);
    const body = await req.json();
    const { action } = body;
    if (action === 'add') {
      const qty = Math.max(1, Math.min(10, body.qty || 1));
      if (body.customConfig) {
        const unitPrice = await customPrice(body.customConfig);
        cart.items.push({ name: body.name || 'Custom AUREVÉ Watch', image: body.image || '', unitPrice, qty, customConfig: body.customConfig });
      } else {
        const p = await Product.findOne({ slug: body.slug, status: 'published' }).lean();
        if (!p) return Response.json({ error: 'Product not found.' }, { status: 404 });
        const variant = body.variantSku ? p.variants.find((v) => v.sku === body.variantSku) : (p.variants[0] || null);
        const stock = variant ? variant.stock : p.stock;
        if (stock <= 0) return Response.json({ error: `"${p.name}" is out of stock.` }, { status: 409 });
        const existing = cart.items.find((i) => i.slug === p.slug && i.variantSku === (variant?.sku || '') && !i.savedForLater);
        if (existing) {
          if (existing.qty + qty > stock) return Response.json({ error: `Only ${stock} available for "${p.name}".` }, { status: 409 });
          existing.qty += qty;
        } else {
          cart.items.push({
            productId: p._id, slug: p.slug, name: p.name, image: p.images?.[0]?.url || '',
            variantSku: variant?.sku || '', variantLabel: variant?.label || '',
            unitPrice: productPrice(p) + (variant?.priceDelta || 0), qty,
          });
        }
      }
    } else if (action === 'update') {
      const item = cart.items.id(body.itemId);
      if (!item) return Response.json({ error: 'Item not found in bag.' }, { status: 404 });
      if (body.qty <= 0) cart.items.pull(body.itemId);
      else item.qty = Math.min(10, body.qty);
    } else if (action === 'remove') {
      cart.items.pull(body.itemId);
    } else if (action === 'saveForLater') {
      const item = cart.items.id(body.itemId); if (item) item.savedForLater = true;
    } else if (action === 'moveToCart') {
      const item = cart.items.id(body.itemId); if (item) item.savedForLater = false;
    } else if (action === 'coupon') {
      cart.couponCode = String(body.code || '').toUpperCase().trim() || undefined;
      await cart.save();
      const priced = await priceCart(cart, user);
      if (priced.coupon?.error) { cart.couponCode = undefined; await cart.save(); return Response.json({ error: priced.coupon.error }, { status: 400 }); }
      return respond(cart, user);
    } else if (action === 'clearCoupon') {
      cart.couponCode = undefined;
    } else {
      return Response.json({ error: 'Unknown cart action.' }, { status: 400 });
    }
    await cart.save();
    return respond(cart, user);
  } catch (e) { return apiError(e); }
}
