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
  'shipping','coupons','discounts','reviews','content','media','newsletter','support',
  'analytics','reports','staff','logs','settings','marketing','notifications','security','customizer',
];
export const STAFF_ROLES = ['super_admin','admin','manager','product_manager','order_manager','support'];
export const ROLE_LABELS = {
  super_admin: 'Super Admin', admin: 'Admin', manager: 'Manager',
  product_manager: 'Product Manager', order_manager: 'Order Manager', support: 'Support',
};
export const ROLE_PERMISSIONS = {
  super_admin: ['*'],
  admin: ['dashboard','products','categories','collections','inventory','orders','customers','shipping','reviews','coupons','discounts','marketing','content','media','newsletter','analytics','reports','staff','settings','notifications','logs','security','customizer','support'],
  manager: ['dashboard','products','categories','collections','inventory','orders','customers','shipping','reviews','coupons','discounts','marketing','content','media','newsletter','analytics','reports','notifications','logs','customizer','support'],
  product_manager: ['dashboard','products','categories','collections','inventory','media','discounts','customizer'],
  order_manager: ['dashboard','orders','inventory','customers'],
  support: ['dashboard','support','customers','reviews'],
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
  ['newsletter', 'Newsletter signup'],
];
export function hasPermission(role, perm) {
  const list = ROLE_PERMISSIONS[role] || [];
  return list.includes('*') || list.includes(perm);
}
export const isStaff = (role) => ['super_admin','admin','manager','product_manager','order_manager','support'].includes(role);
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
