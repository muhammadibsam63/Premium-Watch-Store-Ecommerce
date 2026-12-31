import { connectDB } from '@/lib/db';
import { User } from '@/lib/models';
import { requireAdmin, logActivity, hashPassword } from '@/lib/auth';
import { json, body, ser, handle, bad, str } from '../../_helpers';

const ROLES = ['super_admin','admin','manager','product_manager','order_manager','support'];
const ELEVATED = ['super_admin', 'admin', 'manager'];
async function guardLastSuperAdmin(target, nextRole, nextStatus) {
  if (target.role !== 'super_admin') return;
  const losing = (nextRole && nextRole !== 'super_admin') || nextStatus === 'suspended';
  if (!losing) return;
  const count = await User.countDocuments({ role: 'super_admin', status: 'active' });
  if (count <= 1) throw bad('This is the last active super admin — promote another super admin first', 409);
}
export async function PATCH(req, { params }) {
  try {
    const actor = await requireAdmin('staff'); await connectDB();
    const { id } = await params;
    const target = await User.findById(id);
    if (!target || !ROLES.includes(target.role)) throw bad('Staff member not found', 404);
    const b = await body(req);
    const role = str(b.role), status = str(b.status);
    if (role && !ROLES.includes(role)) throw bad('Choose a valid staff role');
    if (status && !['active','suspended'].includes(status)) throw bad('Invalid status');
    if (String(actor._id) === id && ((role && role !== actor.role) || status === 'suspended')) {
      throw bad('You cannot demote or suspend your own account', 409);
    }
    if ((ELEVATED.includes(role) || ELEVATED.includes(target.role)) && actor.role !== 'super_admin'
      && String(actor._id) !== id) {
      throw bad('Only a super admin can change admin or manager accounts', 403);
    }
    if (ELEVATED.includes(role) && actor.role !== 'super_admin') {
      throw bad('Only a super admin can grant admin or manager roles', 403);
    }
    await guardLastSuperAdmin(target, role, status);
    if (role) target.role = role;
    if (status) target.status = status;
    if (b.name) target.name = str(b.name);
    if (b.password) {
      if (String(b.password).length < 8) throw bad('Password must be at least 8 characters');
      target.passwordHash = await hashPassword(String(b.password));
    }
    // Role/status/password changes revoke existing sessions.
    if (role || status === 'suspended' || b.password) {
      target.tokenVersion = (target.tokenVersion || 0) + 1;
    }
    await target.save();
    await logActivity(actor, 'staff-update', 'Staff', id, `${target.email} → ${target.role}/${target.status}`);
    const { passwordHash, verifyTokenHash, verifyCodeHash, resetTokenHash, pendingEmailCodeHash, ...safe } = target.toObject();
    return json({ user: ser(safe), message: 'Staff member updated' });
  } catch (e) { return handle(e); }
}
export async function DELETE(req, { params }) {
  try {
    const actor = await requireAdmin('staff'); await connectDB();
    const { id } = await params;
    if (String(actor._id) === id) throw bad('You cannot delete your own account', 409);
    const target = await User.findById(id);
    if (!target || !ROLES.includes(target.role)) throw bad('Staff member not found', 404);
    if (ELEVATED.includes(target.role) && actor.role !== 'super_admin') throw bad('Only a super admin can remove an admin or manager account', 403);
    await guardLastSuperAdmin(target, 'customer', 'suspended');
    await target.deleteOne();
    await logActivity(actor, 'delete', 'Staff', id, target.email);
    return json({ deleted: true, message: 'Staff member removed' });
  } catch (e) { return handle(e); }
}
