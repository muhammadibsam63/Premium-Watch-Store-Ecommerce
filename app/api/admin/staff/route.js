import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
import { requireAdmin, logActivity, hashPassword } from '@/lib/auth';
import { isStaff } from '@/lib/utils';
import { json, body, ser, handle, bad, str } from '../_helpers';
import { validateEmailAddress } from '@/lib/emailValidation';

const ROLES = ['super_admin','admin','manager','product_manager','order_manager','support'];
export async function GET() {
  try {
    await requireAdmin('staff'); await connectDB();
    const rows = await User.find({ role: { $in: ROLES } }).select('-passwordHash -verifyTokenHash -verifyCodeHash -resetTokenHash').sort({ createdAt: 1 }).lean();
    return json({ rows: ser(rows), total: rows.length });
  } catch (e) { return handle(e); }
}
export async function POST(req) {
  try {
    const actor = await requireAdmin('staff'); await connectDB();
    const b = await body(req);
    const name = str(b.name), email = str(b.email)?.toLowerCase(), role = str(b.role);
    if (!name || !email) throw bad('Name and email are required');
    const check = await validateEmailAddress(email);
    if (!check.ok) throw bad(check.error);
    if (!ROLES.includes(role)) throw bad('Choose a valid staff role');
    if (role === 'super_admin' && actor.role !== 'super_admin') throw bad('Only a super admin can create another super admin', 403);
    if (!b.password || String(b.password).length < 8) throw bad('Password must be at least 8 characters');
    if (await User.exists({ email })) throw bad(`Email “${email}” is already registered`, 409);
    const doc = await User.create({ name, email, role, passwordHash: await hashPassword(String(b.password)), emailVerified: true, status: 'active' });
    await logActivity(actor, 'create', 'Staff', doc._id, `${email} (${role})`);
    const { passwordHash, ...safe } = doc.toObject();
    return json({ user: ser(safe), message: `Staff account created for ${email}` }, 201);
  } catch (e) { return handle(e); }
}
