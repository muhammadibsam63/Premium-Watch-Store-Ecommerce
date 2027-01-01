// Customer login/account activity recording (Workstream A).
//
// Fire-and-forget safe: recordCustomerActivity never throws — a logging
// failure is reported server-side (console.error) but must never fail an
// auth flow. Callers may await it (deterministic ordering for tests) or not.
//
// Privacy: never store passwords/tokens/codes. IP is kept only as a
// truncated salted SHA-256 hash; user-agent is truncated to 180 chars.
// Both are only ever returned from admin-only, permission-gated APIs.
import crypto from 'crypto';

function ipHashOf(req) {
  try {
    const h = req?.headers || {};
    const get = (k) => (typeof h.get === 'function' ? h.get(k) : h[k]);
    const raw = String(get('x-forwarded-for') || '').split(',')[0]?.trim()
      || get('x-real-ip') || req?.ip || '';
    if (!raw) return undefined;
    const salt = process.env.SESSION_SECRET || process.env.AUTH_SECRET || 'aureve-activity';
    return crypto.createHash('sha256').update(`${salt}:ip:${raw}`).digest('hex').slice(0, 16);
  } catch { return undefined; }
}

function userAgentOf(req) {
  try {
    const h = req?.headers || {}; const ua = (typeof h.get === 'function' ? h.get('user-agent') : h['user-agent']) || '';
    return ua ? ua.slice(0, 180) : undefined;
  } catch { return undefined; }
}

/**
 * @param {object} p
 * @param {string} p.event  one of CUSTOMER_ACTIVITY_EVENTS keys
 * @param {object} [p.user] mongoose doc / lean user (subject account)
 * @param {string} [p.email] attempted/subject email when no user is known
 * @param {object} [p.actor] admin performing the action (if any)
 * @param {string} [p.details] short human detail (no secrets, no PII beyond email)
 * @param {Request} [p.req] for hashed IP + truncated user-agent
 */
export async function recordCustomerActivity({ event, user, email, actor, details, req } = {}) {
  try {
    const { CustomerActivity } = await import('../models/index.js');
    const subjectEmail = String(user?.email || email || '').trim().toLowerCase().slice(0, 254);
    await CustomerActivity.create({
      userId: user?._id || undefined,
      email: subjectEmail || undefined,
      event,
      actorEmail: actor?.email || undefined,
      actorRole: actor?.role || undefined,
      details: details ? String(details).slice(0, 500) : undefined,
      ipHash: ipHashOf(req),
      userAgent: userAgentOf(req),
    });
    return true;
  } catch (e) {
    console.error('[aureve customer-activity] failed to record', event, e?.message || e);
    return false;
  }
}
