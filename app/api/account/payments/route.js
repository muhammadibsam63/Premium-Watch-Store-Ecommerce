import { requireUser, apiError } from '@/lib/auth';
import { paymentHistory } from '@/components/account/accountLib.js';

// Payment history derived from the user's own orders + real gateway
// transactions. COD stays "Pay on delivery" until cash is collected.
export async function GET() {
  try {
    const user = await requireUser();
    return Response.json(await paymentHistory(user._id));
  } catch (e) { return apiError(e); }
}
