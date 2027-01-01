import mongoose from 'mongoose';
const { Schema } = mongoose;
const opts = { timestamps: true };
function model(name, schema) { return mongoose.models[name] || mongoose.model(name, schema); }

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  firstName: String, lastName: String, displayName: String, dateOfBirth: String,
  // Optional self-described gender (profile only; never required, '' = unset).
  gender: { type: String, enum: ['', 'female', 'male', 'other', 'prefer_not_to_say'], default: '' },
  pendingEmail: String, pendingEmailCodeHash: String, pendingEmailCodeExpires: Date,
  pendingEmailAttempts: { type: Number, default: 0 }, pendingEmailSentAt: Date,
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  phone: String,
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['customer','super_admin','admin','manager','product_manager','order_manager','support'], default: 'customer', index: true },
  // Account lifecycle: 'pending' = registration started, email not yet
  // verified (no session, cannot log in or check out; see lib/verification.js).
  // 'active' includes legacy unverified accounts created before the pending
  // workflow — they keep login + verify banner + checkout gate, never locked
  // out. 'suspended' = admin-disabled. Default stays 'active' so seed/staff
  // creation paths are unchanged; customer signup sets 'pending' explicitly.
  // 'deleted' = admin soft-delete: PII anonymized, login blocked, sessions
  // revoked, orders/financial records preserved (lib/userAdmin.js).
  status: { type: String, enum: ['pending','active','suspended','deleted'], default: 'active', index: true },
  suspendedAt: Date, suspendedBy: String, suspensionReason: String,
  // Status to restore on reactivation ('pending' keeps verification gate).
  suspendedFrom: { type: String, enum: ['pending','active'] },
  deletedAt: Date, deletedBy: String,
  emailVerifiedBy: String, // admin email when marked verified manually
  // Timestamped staff notes (legacy free-text `notes` below is preserved).
  adminNotes: [{ body: String, authorEmail: String, authorRole: String, at: { type: Date, default: Date.now } }],
  // Pending registrations expire 24h after signup (cleanup-on-access in
  // lib/verification.js plus the partial TTL index below). Cleared on
  // activation, so an active account can never be TTL-deleted.
  pendingExpiresAt: Date,
  // Bumped on password reset/change to invalidate every existing session
  // (JWTs carry the version they were issued with; see lib/auth.js).
  tokenVersion: { type: Number, default: 0 },
  emailVerified: { type: Boolean, default: false },
  emailVerifiedAt: Date,
  verifyTokenHash: String, verifyTokenExpires: Date,
  verifyCodeHash: String, verifyCodeExpires: Date,
  verifyCodeAttempts: { type: Number, default: 0 }, verifyCodeSentAt: Date,
  resetTokenHash: String, resetTokenExpires: Date,
  marketingConsent: { type: Boolean, default: false },
  notes: String, lastLoginAt: Date, loginAttempts: { type: Number, default: 0 }, lockedUntil: Date,
  // Customer dashboard (§12, additive): profile picture + account preferences.
  avatarUrl: String,
  preferences: {
    notifications: {
      orderUpdates: { type: Boolean, default: true }, shippingUpdates: { type: Boolean, default: true },
      paymentAlerts: { type: Boolean, default: true }, accountAlerts: { type: Boolean, default: true },
      marketingEmails: { type: Boolean, default: false },
    },
    language: { type: String, default: 'en' }, currency: { type: String, default: 'PKR' },
  },
}, opts);
// Partial TTL: MongoDB deletes a document only while it is still 'pending'
// AND pendingExpiresAt has passed. Active/suspended/legacy accounts are not
// in this index (and activation clears pendingExpiresAt), so they can never
// be removed by it. Cleanup-on-access covers the window before TTL runs.
userSchema.index(
  { pendingExpiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { status: 'pending' } },
);
userSchema.index({ role: 1, status: 1, createdAt: -1 });
userSchema.index({ lastLoginAt: -1 });

const categorySchema = new Schema({
  name: { type: String, required: true }, slug: { type: String, required: true, unique: true, index: true },
  description: String, image: String, sortOrder: { type: Number, default: 0 }, active: { type: Boolean, default: true },
}, opts);

const collectionSchema = new Schema({
  name: { type: String, required: true }, slug: { type: String, required: true, unique: true, index: true },
  tagline: String, description: String, image: String, featured: { type: Boolean, default: false },
  sortOrder: { type: Number, default: 0 }, active: { type: Boolean, default: true },
}, opts);

const variantSchema = new Schema({
  sku: { type: String, required: true }, label: String,
  caseSize: String, caseMaterial: String, caseFinish: String, dialColor: String, strapMaterial: String, strapColor: String,
  priceDelta: { type: Number, default: 0 }, stock: { type: Number, default: 0, min: 0 },
}, { _id: true });

const productSchema = new Schema({
  name: { type: String, required: true }, slug: { type: String, required: true, unique: true, index: true },
  sku: { type: String, required: true, unique: true, index: true },
  description: String, story: String,
  price: { type: Number, required: true, min: 0 }, salePrice: { type: Number, min: 0 },
  images: [{ url: String, alt: String }],
  categorySlugs: [{ type: String, index: true }], collectionSlug: { type: String, index: true },
  gender: { type: String, enum: ['men','women','unisex'], default: 'unisex' },
  movement: { type: String, index: true }, caseMaterial: String, caseSize: String,
  dialColor: String, strapMaterial: String, strapColor: String, waterResistance: String,
  glass: String, warranty: { type: String, default: '2-year international warranty' },
  stock: { type: Number, default: 0, min: 0 }, lowStockThreshold: { type: Number, default: 3 },
  variants: [variantSchema],
  featured: { type: Boolean, default: false }, bestseller: { type: Boolean, default: false },
  newArrival: { type: Boolean, default: false }, limited: { type: Boolean, default: false },
  status: { type: String, enum: ['published','draft','archived'], default: 'published', index: true },
  publishAt: Date, views: { type: Number, default: 0 }, soldCount: { type: Number, default: 0 },
  seoTitle: String, seoDescription: String, tags: [{ type: String, index: true }], badges: [String],
  caseFinish: String,
}, opts);
productSchema.index({ name: 'text', description: 'text', sku: 'text' });

const cartItemSchema = new Schema({
  productId: { type: Schema.Types.ObjectId, ref: 'Product' }, slug: String, name: String, image: String,
  variantSku: String, variantLabel: String, unitPrice: Number, qty: { type: Number, default: 1, min: 1 },
  customConfig: Schema.Types.Mixed, savedForLater: { type: Boolean, default: false },
}, { _id: true });

const cartSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true }, guestId: { type: String, index: true },
  items: [cartItemSchema], couponCode: String,
}, opts);

const wishlistSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true }, guestId: { type: String, index: true },
  productIds: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
}, opts);

const orderSchema = new Schema({
  orderNumber: { type: String, required: true, unique: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  customer: { name: String, email: String, phone: String },
  shippingAddress: { line1: String, line2: String, city: String, province: String, postalCode: String, country: { type: String, default: 'Pakistan' } },
  items: [{ productId: Schema.Types.ObjectId, slug: String, name: String, image: String, variantSku: String, variantLabel: String, unitPrice: Number, qty: Number, customConfig: Schema.Types.Mixed }],
  subtotal: Number, discount: { type: Number, default: 0 }, shippingFee: { type: Number, default: 0 }, total: Number,
  couponCode: String, shippingMethod: { type: String, default: 'standard' },
  paymentMethod: { type: String, enum: ['cod','online'], default: 'cod' },
  paymentStatus: { type: String, enum: ['pending','paid','failed','refunded','cod_pending','cod_collected'], default: 'cod_pending' },
  status: { type: String, enum: ['pending','confirmed','processing','packed','shipped','out_for_delivery','delivered','cancelled','return_requested','returned','refunded'], default: 'pending', index: true },
  statusHistory: [{ status: String, note: String, by: String, at: { type: Date, default: Date.now } }],
  internalNotes: String, customerNote: String, trackingNumber: String, courier: String,
}, opts);

const couponSchema = new Schema({
  code: { type: String, required: true, unique: true, uppercase: true, index: true },
  type: { type: String, enum: ['percent','fixed','free_shipping'], default: 'percent' },
  value: { type: Number, default: 0 }, minSubtotal: { type: Number, default: 0 }, maxDiscount: Number,
  usageLimit: Number, usedCount: { type: Number, default: 0 }, perUserLimit: Number,
  productSlugs: [String], collectionSlugs: [String], firstOrderOnly: { type: Boolean, default: false },
  startsAt: Date, expiresAt: Date, active: { type: Boolean, default: true },
}, opts);

const reviewSchema = new Schema({
  productId: { type: Schema.Types.ObjectId, ref: 'Product', index: true }, productSlug: String,
  userId: { type: Schema.Types.ObjectId, ref: 'User' }, authorName: String,
  rating: { type: Number, min: 1, max: 5, required: true }, title: String, body: { type: String, required: true },
  // 'hidden' = approved-then-hidden by moderation (Testimonials admin);
  // distinct from 'rejected' (never approved) so it can be restored.
  status: { type: String, enum: ['pending','approved','rejected','hidden'], default: 'pending', index: true },
  verifiedPurchase: { type: Boolean, default: false },
  // Testimonial featuring: only meaningful while status==='approved';
  // lib/data.js getFeaturedTestimonials() enforces both.
  featured: { type: Boolean, default: false, index: true }, featuredAt: Date,
  moderatedBy: String, moderatedAt: Date,
}, opts);

const questionSchema = new Schema({
  productId: { type: Schema.Types.ObjectId, ref: 'Product', index: true }, productSlug: String,
  userId: { type: Schema.Types.ObjectId, ref: 'User' }, authorName: String,
  question: { type: String, required: true }, answer: String, answeredBy: String,
  status: { type: String, enum: ['pending','answered','hidden'], default: 'pending' },
}, opts);

const addressSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true, required: true },
  label: { type: String, default: 'Home' }, fullName: String, phone: String,
  line1: String, line2: String, city: String, province: String, postalCode: String,
  country: { type: String, default: 'Pakistan' }, isDefault: { type: Boolean, default: false },
  type: { type: String, enum: ['shipping','billing'], default: 'shipping', index: true }, area: String,
}, opts);

const inventoryTxSchema = new Schema({
  productId: { type: Schema.Types.ObjectId, ref: 'Product', index: true }, productName: String, sku: String,
  change: Number, stockAfter: Number, reason: String, by: String,
}, opts);

const customizerOptionSchema = new Schema({
  group: { type: String, required: true, index: true }, // model|caseSize|caseMaterial|caseFinish|dial|dialColor|indexStyle|strapMaterial|strapColor|movement
  label: { type: String, required: true }, value: { type: String, required: true },
  priceDelta: { type: Number, default: 0 }, image: String, swatch: String,
  sortOrder: { type: Number, default: 0 }, active: { type: Boolean, default: true },
}, opts);

const watchConfigSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true }, guestId: String,
  selections: Schema.Types.Mixed, totalPrice: Number, name: String,
}, opts);

const bannerSchema = new Schema({
  title: String, subtitle: String, image: String, ctaLabel: String, ctaHref: String,
  placement: { type: String, enum: ['hero','promo','announcement'], default: 'hero', index: true },
  sortOrder: { type: Number, default: 0 }, active: { type: Boolean, default: true },
  // Hero Slides admin (placement 'hero' only): full editorial slide copy.
  // Legacy hero banners without these fields keep the Hero.js hardcoded
  // fallback text; see lib/heroSlides.js + components/Hero.js.
  eyebrow: String, headlineLines: [String], copy: String,
  cta2Label: String, cta2Href: String, imageAlt: String,
}, opts);

const pageSchema = new Schema({
  slug: { type: String, required: true, unique: true, index: true }, title: String,
  body: String, status: { type: String, enum: ['published','draft'], default: 'published' },
  seoTitle: String, seoDescription: String, tags: [{ type: String, index: true }], badges: [String],
  caseFinish: String,
}, opts);

const blogSchema = new Schema({
  title: { type: String, required: true }, slug: { type: String, required: true, unique: true, index: true },
  excerpt: String, body: String, image: String, category: String, author: { type: String, default: 'AUREVÉ Atelier' },
  status: { type: String, enum: ['published','draft'], default: 'published' }, publishedAt: Date,
  seoTitle: String, seoDescription: String, tags: [{ type: String, index: true }], badges: [String],
  caseFinish: String,
}, opts);

const newsletterSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, index: true },
  status: { type: String, enum: ['subscribed','unsubscribed'], default: 'subscribed' },
  unsubscribeToken: String,
}, opts);

const contactSchema = new Schema({
  name: String, email: String, phone: String, subject: String, message: { type: String, required: true },
  orderNumber: String, status: { type: String, enum: ['new','assigned','replied','resolved','archived'], default: 'new', index: true },
  assignedTo: String, reply: String,
  // Customer dashboard Support Center (§12, additive): ticket ownership + thread.
  // Admin replies still land in `reply`; customer follow-ups append to `thread`.
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  category: String,
  thread: [{ author: { type: String, enum: ['customer', 'support'], default: 'customer' }, body: String, at: { type: Date, default: Date.now } }],
}, opts);

const notificationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true }, title: String, body: String,
  href: String, read: { type: Boolean, default: false },
  // Broadcast bookkeeping: one row per recipient (so each customer has
  // their own read state), grouped by broadcastId for the admin list.
  audience: { type: String, enum: ['all','one','system'], default: 'system', index: true },
  broadcastId: { type: String, index: true }, sentByEmail: String,
}, opts);

const settingsSchema = new Schema({
  key: { type: String, required: true, unique: true, index: true }, value: Schema.Types.Mixed,
}, opts);

const activitySchema = new Schema({
  actor: String, actorRole: String, action: String, entity: String, entityId: String, details: String,
}, opts);

/* Customer account/login activity (Workstream A). One row per auth or
   admin-on-customer event. `email` is the account/attempted email (never a
   password or token); IP is stored only as a truncated SHA-256 hash and
   user-agent truncated — both admin-only surfaces. Written fire-and-forget
   by lib/customerActivity.js so logging can never break auth. */
const customerActivitySchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  email: { type: String, lowercase: true, trim: true, index: true },
  event: {
    type: String, required: true, index: true,
    enum: [
      'registration_pending', 'email_verified', 'email_marked_verified',
      'verification_resent', 'login_success', 'login_failure',
      'login_blocked_pending', 'login_blocked_suspended', 'login_blocked_deleted',
      'password_reset_requested', 'password_reset_completed', 'password_changed',
      'account_suspended', 'account_reactivated', 'account_deleted',
      'account_updated', 'admin_note_added',
    ],
  },
  actorEmail: String, actorRole: String, details: String,
  ipHash: String, userAgent: String,
}, opts);
customerActivitySchema.index({ createdAt: -1 });
customerActivitySchema.index({ userId: 1, createdAt: -1 });
customerActivitySchema.index({ event: 1, createdAt: -1 });

const analyticsSchema = new Schema({
  type: { type: String, index: true }, productSlug: String, userId: Schema.Types.ObjectId,
  guestId: String, value: Number, meta: Schema.Types.Mixed,
}, opts);

const emailLogSchema = new Schema({
  to: String, template: String, subject: String, provider: String,
  status: { type: String, enum: ['sent','failed','not_configured','queued'], default: 'queued' }, error: String,
}, opts);

const paymentSchema = new Schema({
  orderId: { type: Schema.Types.ObjectId, ref: 'Order', index: true }, orderNumber: String,
  provider: String, providerRef: String, amount: Number, currency: { type: String, default: 'PKR' },
  status: { type: String, enum: ['initiated','paid','failed','refunded','pending'], default: 'pending' },
  raw: Schema.Types.Mixed,
}, opts);

const mediaSchema = new Schema({
  url: { type: String, required: true }, alt: String, publicId: String, source: { type: String, default: 'url' },
  width: Number, height: Number, uploadedBy: String,
}, opts);

const campaignSchema = new Schema({
  name: String, subject: String, body: String, segment: { type: String, default: 'all' },
  status: { type: String, enum: ['draft','sent','scheduled'], default: 'draft' }, sentCount: { type: Number, default: 0 }, sentAt: Date,
}, opts);

export const User = model('User', userSchema);
export const Category = model('Category', categorySchema);
export const Collection = model('Collection', collectionSchema);
export const Product = model('Product', productSchema);
export const Cart = model('Cart', cartSchema);
export const Wishlist = model('Wishlist', wishlistSchema);
export const Order = model('Order', orderSchema);
export const Coupon = model('Coupon', couponSchema);
export const Review = model('Review', reviewSchema);
export const Question = model('Question', questionSchema);
export const Address = model('Address', addressSchema);
export const InventoryTx = model('InventoryTx', inventoryTxSchema);
export const CustomizerOption = model('CustomizerOption', customizerOptionSchema);
export const WatchConfig = model('WatchConfig', watchConfigSchema);
export const Banner = model('Banner', bannerSchema);
export const Page = model('Page', pageSchema);
export const BlogPost = model('BlogPost', blogSchema);
export const Newsletter = model('Newsletter', newsletterSchema);
export const ContactMessage = model('ContactMessage', contactSchema);
export const Notification = model('Notification', notificationSchema);
export const StoreSettings = model('StoreSettings', settingsSchema);
export const ActivityLog = model('ActivityLog', activitySchema);
export const CustomerActivity = model('CustomerActivity', customerActivitySchema);
export const AnalyticsEvent = model('AnalyticsEvent', analyticsSchema);
export const EmailLog = model('EmailLog', emailLogSchema);
export const PaymentTx = model('PaymentTx', paymentSchema);
export const Media = model('Media', mediaSchema);
export const Campaign = model('Campaign', campaignSchema);

/* Refunds (admin module). AUREVÉ takes COD / manual payment — there is
   NO payment gateway wired, so a refund is a manual payout record:
   requested → approved → refunded (money handed back outside the system,
   reference noted), or requested → rejected. Amount is validated
   server-side against the order total minus refunds already approved/
   refunded (app/api/admin/_refunds.js). Customer-visible via
   /api/account/refunds + a Notification on every status change. */
const refundSchema = new Schema({
  orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  orderNumber: { type: String, required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
  customer: { name: String, email: String, phone: String },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, default: 'PKR' },
  reason: { type: String, required: true },
  // How the money goes back — always a manual channel, never a gateway.
  method: {
    type: String,
    enum: ['bank_transfer', 'cash', 'store_credit', 'cod_manual'],
    default: 'bank_transfer',
  },
  status: {
    type: String,
    enum: ['requested', 'approved', 'rejected', 'refunded', 'cancelled'],
    default: 'requested', index: true,
  },
  requestedBy: { type: String, enum: ['customer', 'admin'], default: 'admin' },
  requestedByEmail: String,
  reviewedBy: String, reviewedAt: Date,
  refundedBy: String, refundedAt: Date,
  reference: String, // manual payout reference (bank txn id, cash receipt…)
  adminNote: String,
  history: [{ status: String, note: String, by: String, at: { type: Date, default: Date.now } }],
}, opts);
refundSchema.index({ status: 1, createdAt: -1 });
refundSchema.index({ userId: 1, createdAt: -1 });
export const Refund = model('Refund', refundSchema);
