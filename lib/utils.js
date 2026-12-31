export const fmtPKR = (n) => 'PKR ' + Number(n || 0).toLocaleString('en-PK');
export const slugify = (s) => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const img = (id, w = 1200) => `https://images.unsplash.com/photo-${id}?q=80&w=${w}&auto=format&fit=crop`;
export function productPrice(p) { return p.salePrice && p.salePrice < p.price ? p.salePrice : p.price; }
export function discountPct(p) { return p.salePrice && p.salePrice < p.price ? Math.round((1 - p.salePrice / p.price) * 100) : 0; }
export const ORDER_FLOW = ['pending','confirmed','processing','packed','shipped','out_for_delivery','delivered'];
export const ORDER_STATUSES = [...ORDER_FLOW, 'cancelled','return_requested','returned','refunded'];
export const VALID_TRANSITIONS = {
  pending: ['confirmed','cancelled'],
  confirmed: ['processing','cancelled'],
  processing: ['packed','cancelled'],
  packed: ['shipped','cancelled'],
  shipped: ['out_for_delivery','delivered','return_requested'],
  out_for_delivery: ['delivered','return_requested'],
  delivered: ['return_requested'],
  return_requested: ['returned','delivered'],
  returned: ['refunded'],
  cancelled: [], refunded: [],
};
/* Permission keys are enforced server-side on every /api/admin route via
   requireAdmin(perm) in lib/auth.js, and mirrored in the admin nav so a
   role never sees a module it cannot open. */
export const ALL_PERMISSIONS = [
  'dashboard','products','categories','collections','inventory','orders','customers',
  'users','customer_activity','wishlists',
  'shipping','coupons','discounts','refunds','reviews','content','media','newsletter','support',
  'analytics','reports','staff','logs','settings','marketing','notifications','security','customizer',
];
export const STAFF_ROLES = ['super_admin','admin','manager','product_manager','order_manager','support'];
export const ROLE_LABELS = {
  super_admin: 'Super Admin', admin: 'Admin', manager: 'Manager',
  product_manager: 'Product Manager', order_manager: 'Order Manager', support: 'Support',
};
export const ROLE_PERMISSIONS = {
  super_admin: ['*'],
  admin: ['dashboard','products','categories','collections','inventory','orders','customers','users','customer_activity','wishlists','shipping','reviews','coupons','discounts','refunds','marketing','content','media','newsletter','analytics','reports','staff','settings','notifications','logs','security','customizer','support'],
  manager: ['dashboard','products','categories','collections','inventory','orders','customers','users','customer_activity','wishlists','shipping','reviews','coupons','discounts','refunds','marketing','content','media','newsletter','analytics','reports','notifications','logs','customizer','support'],
  product_manager: ['dashboard','products','categories','collections','inventory','media','discounts','customizer'],
  order_manager: ['dashboard','orders','refunds','inventory','customers','users'],
  support: ['dashboard','support','customers','users','customer_activity','reviews','wishlists'],
  customer: [],
};
/* Homepage sections Homepage Studio can show/hide and reorder. Keys are the
   flat booleans stored in StoreSettings.homepage and read by app/page.js;
   array order here is the default render order. */
export const HOMEPAGE_SECTIONS = [
  ['collections', 'Collections'],
  ['featured', 'Featured timepieces'],
  ['craftsmanship', 'Craftsmanship'],
  ['bestsellers', 'Best sellers'],
  ['compare', 'Watch comparison'],
  ['buildYourWatch', 'Build your watch'],
  ['newArrivals', 'New arrivals'],
  ['materials', 'Materials'],
  ['limited', 'Limited editions'],
  ['journal', 'Journal'],
  ['story', 'Heritage story'],
  ['trust', 'Trust / why choose'],
  ['reviews', 'Reviews'],
  ['instagram', 'Instagram strip'],
  ['recentlyViewed', 'Recently viewed'],
];
export function hasPermission(role, perm) {
  const list = ROLE_PERMISSIONS[role] || [];
  return list.includes('*') || list.includes(perm);
}
export const isStaff = (role) => ['super_admin','admin','manager','product_manager','order_manager','support'].includes(role);
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

/* ---- Users management action tiers (Workstream A) ----
   Viewing the user list mirrors the legacy 'customers' permission, but
   destructive / identity actions are narrower and enforced server-side
   in lib/userAdmin.js (the UI only mirrors this to hide dead buttons):
   - view:          super_admin, admin, manager, order_manager, support
   - edit / notes / resend verification: + support (not order_manager)
   - suspend / reactivate / bulk suspend+reactivate / CSV export:
                    super_admin, admin, manager
   - delete (anonymize) / mark email verified: super_admin, admin only
   Product Manager has no user access at all. */
export const USER_ACTION_ROLES = {
  view: ['super_admin', 'admin', 'manager', 'order_manager', 'support'],
  edit: ['super_admin', 'admin', 'manager', 'support'],
  note: ['super_admin', 'admin', 'manager', 'support'],
  resend_verify: ['super_admin', 'admin', 'manager', 'support'],
  suspend: ['super_admin', 'admin', 'manager'],
  reactivate: ['super_admin', 'admin', 'manager'],
  export: ['super_admin', 'admin', 'manager'],
  delete: ['super_admin', 'admin'],
  mark_verified: ['super_admin', 'admin'],
};
export const canUserAction = (role, action) => (USER_ACTION_ROLES[action] || []).includes(role);

/* Customer login/account activity events (lib/customerActivity.js writes
   these; admin UI labels them). No event ever carries a password/token. */
export const CUSTOMER_ACTIVITY_EVENTS = {
  registration_pending: 'Registration started (pending verification)',
  email_verified: 'Email verified',
  email_marked_verified: 'Email marked verified by admin',
  verification_resent: 'Verification code resent by admin',
  login_success: 'Login succeeded',
  login_failure: 'Login failed',
  login_blocked_pending: 'Login blocked — email not verified',
  login_blocked_suspended: 'Login blocked — account suspended',
  login_blocked_deleted: 'Login blocked — account deleted',
  password_reset_requested: 'Password reset requested',
  password_reset_completed: 'Password reset completed',
  password_changed: 'Password changed',
  account_suspended: 'Account suspended by admin',
  account_reactivated: 'Account reactivated by admin',
  account_deleted: 'Account deleted (anonymized) by admin',
  account_updated: 'Profile updated by admin',
  admin_note_added: 'Admin note added',
};

/* Asia/Karachi display + day boundaries. PKT is UTC+05:00 year-round
   (no DST), so the Karachi calendar day starts at 19:00 UTC the day before. */
export const KARACHI_TZ = 'Asia/Karachi';
export function fmtKarachi(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-GB', {
    timeZone: KARACHI_TZ, day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true,
  }) + ' PKT';
}
export function karachiDayStart(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KARACHI_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).reduce((o, p) => ({ ...o, [p.type]: p.value }), {});
  return new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day) - 5 * 3600000);
}
