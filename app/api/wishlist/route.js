import { connectDB } from '@/lib/db';
import { Product, Wishlist } from '@/lib/models';
import { getSessionUser, apiError } from '@/lib/auth';
async function getList(req) {
  await connectDB();
  const user = await getSessionUser();
  const guestId = req.headers.get('x-guest-id') || 'guest-anon';
  let list = await Wishlist.findOne(user ? { userId: user._id } : { guestId });
  if (!list) list = await Wishlist.create(user ? { userId: user._id, productIds: [] } : { guestId, productIds: [] });
  return list;
}
export async function GET(req) {
  try {
    const list = await getList(req);
    const products = await Product.find({ _id: { $in: list.productIds }, status: 'published' }).lean();
    return Response.json({ products: JSON.parse(JSON.stringify(products)), count: products.length });
  } catch (e) { return apiError(e); }
}
export async function POST(req) {
  try {
    const { slug } = await req.json();
    const list = await getList(req);
    const p = await Product.findOne({ slug }).select('_id');
    if (!p) return Response.json({ error: 'Product not found.' }, { status: 404 });
    const has = list.productIds.some((id) => String(id) === String(p._id));
    if (has) list.productIds = list.productIds.filter((id) => String(id) !== String(p._id));
    else list.productIds.push(p._id);
    await list.save();
    return Response.json({ wishlisted: !has, count: list.productIds.length });
  } catch (e) { return apiError(e); }
}
