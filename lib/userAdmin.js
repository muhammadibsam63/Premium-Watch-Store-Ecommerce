// Server-side Users-management operations (Workstream A).
//
// Every operation here: (1) checks the actor's action tier from
// lib/utils USER_ACTION_ROLES, (2) refuses staff/self targets, (3) writes
// an ActivityLog audit row AND a CustomerActivity event, (4) never returns
// password/token hashes. Routes stay thin; bulk reuses the same functions
// per item so safeguards cannot diverge between single and bulk paths.
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  User, Order, Address, Wishlist, Cart, Notification, Review,
  ContactMessage, CustomerActivity,
} from './models.js';
import { logActivity } from './auth.js';
import { recordCustomerActivity } from './customerActivity.js';
import { canUserAction, isStaff } from './utils.js';

export const bad = (message, status = 400) => Object.assign(new Error(message), { status });

/* Explicit allow-list projection — the only user shape admin APIs return.
   (The legacy customers API used a deny-list and leaked pendingEmailCodeHash.) */
export const SAFE_USER_FIELDS = [
  '_id', 'name', 'firstName', 'lastName', 'displayName', 'email', 'phone',
  'role', 'status', 'emailVerified', 'emailVerifiedAt', 'emailVerifiedBy',
  'marketingConsent', 'notes', 'adminNotes', 'avatarUrl', 'lastLoginAt',
  'loginAttempts', 'lockedUntil', 'tokenVersion', 'pendingExpiresAt',
  'suspendedAt', 'suspendedBy', 'suspensionReason', 'deletedAt', 'deletedBy',
  'createdAt', 'updatedAt',
];
export function safeUser(u) {
  if (!u) return null;
  const o = typeof u.toObject === 'function' ? u.toObject() : u;
  const out = {};
  for (const f of SAFE_USER_FIELDS) if (o[f] !== undefined) out[f] = o[f];
  out.status = out.status || 'active';
  return out;
}

export function requireUserAction(actor, action) {
  if (!canUserAction(actor?.role, action)) {
    throw bad(`Your role (${String(actor?.role || '').replace(/_/g, ' ')}) cannot ${action.replace(/_/g, ' ')} users`, 403);
  }
}

export async function loadCustomerTarget(actor, id, action) {
  requireUserAction(actor, action);
  if (!mongoose.isValidObjectId(id)) throw bad('Invalid user id', 400);
  if (String(actor._id) === String(id)) throw bad('You cannot perform this action on your own account', 409);
  const user = await User.findById(id);
  if (!user) throw bad('User not found', 404);
  if (isStaff(user.role) || user.role !== 'customer') {
    throw bad('Staff accounts are managed under Admin Users / Roles & Permissions, not Users', 409);
  }
  return user;
}

async function audit(actor, action, user, details, event, req) {
  await logActivity(actor, action, 'User', user._id, details);
  await recordCustomerActivity({ event, user, actor, details, req });
}

export async function suspendUser(actor, id, { reason, req } = {}) {
  const user = await loadCustomerTarget(actor, id, 'suspend');
  const status = user.status || 'active';
  if (status === 'deleted') throw bad('This account has been deleted and cannot be suspended', 409);
  if (status === 'suspended') throw bad('This account is already suspended', 409);
  user.suspendedFrom = status === 'pending' ? 'pending' : 'active';
  user.status = 'suspended';
  user.suspendedAt = new Date();
  user.suspendedBy = actor.email;
  user.suspensionReason = reason ? String(reason).trim().slice(0, 500) : undefined;
  // Invalidate every existing session immediately (getSessionUser also
  // rejects non-active accounts; tokenVersion makes it permanent even
  // after a later reactivation).
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  await audit(actor, 'user-suspend', user,
    `${user.email}${user.suspensionReason ? ` — ${user.suspensionReason}` : ''}`,
    'account_suspended', req);
  return { user: safeUser(user), message: `${user.email} suspended — sessions revoked, login blocked` };
}

export async function reactivateUser(actor, id, { req } = {}) {
  const user = await loadCustomerTarget(actor, id, 'reactivate');
  if ((user.status || 'active') !== 'suspended') throw bad('Only a suspended account can be reactivated', 409);
  // Restore the pre-suspension state: a pending registration goes back to
  // pending (verification gate intact), never straight to active.
  const restore = user.suspendedFrom === 'pending' ? 'pending' : 'active';
  user.status = restore;
  if (restore === 'pending') user.pendingExpiresAt = new Date(Date.now() + 24 * 3600000);
  user.suspendedAt = undefined; user.suspendedBy = undefined;
  user.suspensionReason = undefined; user.suspendedFrom = undefined;
  await user.save();
  await audit(actor, 'user-reactivate', user, `${user.email} → ${restore}`, 'account_reactivated', req);
  return {
    user: safeUser(user),
    message: restore === 'pending'
      ? `${user.email} reactivated as pending — email verification is still required`
      : `${user.email} reactivated`,
  };
}

/* Soft-delete with anonymization. Orders, payments and order snapshots are
   financial records and are preserved untouched; everything identifying
   outside them is scrubbed and the email is freed for a fresh signup. */
export async function deleteUser(actor, id, { req } = {}) {
  const user = await loadCustomerTarget(actor, id, 'delete');
  if ((user.status || 'active') === 'deleted') throw bad('This account has already been deleted', 409);
  const originalEmail = user.email;
  const anonEmail = `deleted+${user._id}@deleted.aureve.invalid`;
  user.name = 'Deleted customer';
  user.firstName = undefined; user.lastName = undefined; user.displayName = undefined;
  user.dateOfBirth = undefined;
  user.email = anonEmail;
  user.phone = undefined; user.avatarUrl = undefined;
  user.pendingEmail = undefined; user.pendingEmailCodeHash = undefined;
  user.pendingEmailCodeExpires = undefined; user.pendingEmailSentAt = undefined;
  user.passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
  user.status = 'deleted';
  user.deletedAt = new Date(); user.deletedBy = actor.email;
  user.emailVerified = false; user.emailVerifiedAt = undefined; user.emailVerifiedBy = undefined;
  user.marketingConsent = false;
  user.notes = undefined; user.adminNotes = [];
  user.verifyTokenHash = undefined; user.verifyTokenExpires = undefined;
  user.verifyCodeHash = undefined; user.verifyCodeExpires = undefined;
  user.verifyCodeSentAt = undefined; user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined; user.pendingExpiresAt = undefined;
  user.lockedUntil = undefined; user.loginAttempts = 0;
  user.suspendedAt = undefined; user.suspendedBy = undefined;
  user.suspensionReason = undefined; user.suspendedFrom = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();
  // Scrub identifying data outside preserved financial records.
  await Promise.all([
    Address.deleteMany({ userId: user._id }),
    Wishlist.deleteMany({ userId: user._id }),
    Cart.deleteMany({ userId: user._id }),
    Notification.deleteMany({ userId: user._id }),
    Review.updateMany({ userId: user._id }, { $set: { authorName: 'Deleted customer' } }),
    ContactMessage.updateMany({ userId: user._id },
      { $set: { name: 'Deleted customer', email: anonEmail, phone: undefined } }),
    // Activity keeps event types/timestamps for audit, loses the identity.
    CustomerActivity.updateMany({ userId: user._id }, { $set: { email: anonEmail } }),
  ]).catch((e) => console.error('[aureve user-delete] scrub partial failure', e?.message || e));
  const orderCount = await Order.countDocuments({ userId: user._id });
  await audit(actor, 'user-delete', user,
    `anonymized (was ${originalEmail}); ${orderCount} order record(s) preserved`,
    'account_deleted', req);
  return {
    user: safeUser(user), ordersPreserved: orderCount,
    message: `Account deleted and anonymized — ${orderCount} order record(s) preserved`,
  };
}

export async function markEmailVerified(actor, id, { req } = {}) {
  const user = await loadCustomerTarget(actor, id, 'mark_verified');
  if ((user.status || 'active') === 'deleted') throw bad('This account has been deleted', 409);
  if (user.emailVerified && (user.status || 'active') !== 'pending') {
    return { user: safeUser(user), alreadyVerified: true, message: `${user.email} is already verified` };
  }
  user.emailVerified = true;
  user.emailVerifiedAt = new Date();
  user.emailVerifiedBy = actor.email;
  // Activating a pending registration mirrors the code/link flow; a
  // suspended account stays suspended (verification ≠ unsuspension).
  if ((user.status || 'active') === 'pending') user.status = 'active';
  user.pendingExpiresAt = undefined;
  user.verifyCodeHash = undefined; user.verifyCodeExpires = undefined;
  user.verifyCodeSentAt = undefined; user.verifyTokenHash = undefined;
  user.verifyTokenExpires = undefined;
  await user.save();
  await audit(actor, 'user-mark-verified', user, user.email, 'email_marked_verified', req);
  return { user: safeUser(user), message: `${user.email} marked as verified` };
}

export async function addAdminNote(actor, id, { note, req } = {}) {
  const user = await loadCustomerTarget(actor, id, 'note');
  const body = String(note || '').trim();
  if (body.length < 2) throw bad('Write a note before saving');
  if (body.length > 2000) throw bad('Note is too long (max 2000 characters)');
  user.adminNotes = [...(user.adminNotes || []),
    { body, authorEmail: actor.email, authorRole: actor.role, at: new Date() }];
  await user.save();
  await audit(actor, 'user-note', user, user.email, 'admin_note_added', req);
  return { user: safeUser(user), message: 'Admin note added' };
}

const PHONE_RX = /^[+0-9][0-9\s\-()]{6,19}$/;
export async function editUser(actor, id, { fields = {}, req } = {}) {
  const user = await loadCustomerTarget(actor, id, 'edit');
  if ((user.status || 'active') === 'deleted') throw bad('A deleted account cannot be edited', 409);
  const changed = [];
  const setStr = (key, max, { required = false } = {}) => {
    if (fields[key] === undefined) return;
    const v = String(fields[key] ?? '').trim().slice(0, max);
    if (required && v.length < 2) throw bad(`${key} must be at least 2 characters`);
    user[key] = v || undefined;
    changed.push(key);
  };
  setStr('name', 80, { required: true });
  setStr('firstName', 40); setStr('lastName', 40); setStr('displayName', 80);
  if (fields.phone !== undefined) {
    const phone = String(fields.phone ?? '').trim();
    if (phone && !PHONE_RX.test(phone)) throw bad('Enter a valid phone number (digits, spaces, +, -)');
    user.phone = phone || undefined;
    changed.push('phone');
  }
  if (fields.marketingConsent !== undefined) {
    user.marketingConsent = !!fields.marketingConsent;
    changed.push('marketingConsent');
  }
  if (fields.notes !== undefined) { // legacy free-text notes field
    user.notes = String(fields.notes ?? '').slice(0, 5000) || undefined;
    changed.push('notes');
  }
  if (!changed.length) throw bad('Nothing to update');
  await user.save();
  await audit(actor, 'user-update', user, `${user.email}: ${changed.join(', ')}`, 'account_updated', req);
  return { user: safeUser(user), message: 'User updated' };
}
