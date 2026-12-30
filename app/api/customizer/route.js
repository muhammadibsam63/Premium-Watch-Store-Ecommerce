import { connectDB } from '@/lib/db';
import { CustomizerOption, StoreSettings, WatchConfig } from '@/lib/models';
import { getSessionUser, apiError } from '@/lib/auth';
import { customPrice } from '@/lib/commerce';
export async function GET() {
  try {
    await connectDB();
    const options = await CustomizerOption.find({ active: true }).sort({ sortOrder: 1 }).lean();
    const s = await StoreSettings.findOne({ key: 'customizer' }).lean();
    return Response.json({ options: JSON.parse(JSON.stringify(options)), basePrice: s?.value?.basePrice || 240000 });
  } catch (e) { return apiError(e); }
}
export async function POST(req) {
  try {
    const { selections, name } = await req.json();
    if (!selections) return Response.json({ error: 'Selections are required.' }, { status: 400 });
    await connectDB();
    const user = await getSessionUser();
    const totalPrice = await customPrice(selections);
    const config = await WatchConfig.create({ userId: user?._id, guestId: req.headers.get('x-guest-id'), selections, totalPrice, name });
    return Response.json({ config: JSON.parse(JSON.stringify(config)), totalPrice });
  } catch (e) { return apiError(e); }
}
