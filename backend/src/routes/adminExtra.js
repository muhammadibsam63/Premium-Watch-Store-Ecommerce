// Admin parity router — mount at /admin (paths are relative):
//   import adminExtraRoutes from './adminExtra.js';
//   r.use('/admin', adminExtraRoutes);
// Mount BEFORE routes/admin.js so the fuller Next-parity handlers here win
// for the three overlapping paths (GET /users, GET /orders, GET /products,
// GET+PATCH /users/:id, PATCH /orders/:id); the core router still serves
// dashboard, product create/update/delete/duplicate, user actions, refunds.
// Permission keys are exactly the Next.js ones (app/api/admin/*).
import { Router } from 'express';
import { requireAdmin } from '../middleware/auth.js';
import * as a from '../controllers/adminExtraController.js';
import * as b from '../controllers/adminExtra2Controller.js';

const r = Router();
const crudRoutes = (path, perm, c) => {
  r.get(path, requireAdmin(perm), c.list);
  r.post(path, requireAdmin(perm), c.create);
  r.get(`${path}/:id`, requireAdmin(perm), c.get);
  r.patch(`${path}/:id`, requireAdmin(perm), c.patch);
  r.delete(`${path}/:id`, requireAdmin(perm), c.del);
};

// Analytics / activity / logs / reports / security
r.get('/analytics', requireAdmin('analytics'), b.analytics);
r.get('/customer-activity', requireAdmin('customer_activity'), b.customerActivity);
r.get('/logs', requireAdmin('logs'), b.listLogs);
r.get('/reports', requireAdmin('reports'), b.reports);
r.get('/security', requireAdmin('security'), b.security);
r.get('/security/export', requireAdmin('security'), b.securityExport);

// Catalog taxonomy + content + marketing CRUD
crudRoutes('/banners', 'content', a.banners);
crudRoutes('/campaigns', 'marketing', a.campaigns);
r.post('/campaigns/:id/send', requireAdmin('marketing'), a.sendCampaign);
crudRoutes('/categories', 'categories', a.categories);
crudRoutes('/collections', 'collections', a.collections);
crudRoutes('/coupons', 'coupons', a.coupons);
r.get('/customizer/configs', requireAdmin('customizer'), a.customizerConfigs);
crudRoutes('/customizer', 'customizer', a.customizer);
crudRoutes('/journal', 'content', a.journal);
crudRoutes('/pages', 'content', a.pages);
r.get('/hero-slides', requireAdmin('content'), a.getHeroSlides);
r.put('/hero-slides', requireAdmin('content'), a.putHeroSlides);

// Customers (legacy) + users
r.get('/customers', requireAdmin('customers'), b.listCustomers);
r.get('/customers/:id', requireAdmin('customers'), b.getCustomer);
r.patch('/customers/:id', requireAdmin('customers'), b.patchCustomer);
r.post('/customers/:id/resend-verify', requireAdmin('customers'), b.resendVerifyCustomer);
r.get('/users', requireAdmin('users'), b.listUsersFull);
r.post('/users/bulk', requireAdmin('users'), b.bulkUsers);
r.get('/users/:id', requireAdmin('users'), b.getUserDetail);
r.patch('/users/:id', requireAdmin('users'), b.patchUser);

// Discounts / inventory
r.get('/discounts', requireAdmin('discounts'), b.listDiscounts);
r.patch('/discounts', requireAdmin('discounts'), b.patchDiscount);
r.post('/discounts', requireAdmin('discounts'), b.bulkDiscounts);
r.get('/inventory', requireAdmin('inventory'), b.listInventory);
r.post('/inventory', requireAdmin('inventory'), b.adjustInventory);
r.post('/inventory/bulk', requireAdmin('inventory'), b.bulkInventory);

// Media / newsletter / notifications
r.get('/media', requireAdmin('media'), a.listMedia);
r.post('/media', requireAdmin('media'), a.createMedia);
r.post('/media/upload', requireAdmin('media'), a.uploadMedia);
r.get('/media/:id', requireAdmin('media'), a.getMedia);
r.patch('/media/:id', requireAdmin('media'), a.patchMedia);
r.delete('/media/:id', requireAdmin('media'), a.deleteMedia);
r.get('/newsletter', requireAdmin('newsletter'), a.listNewsletter);
r.post('/newsletter', requireAdmin('newsletter'), a.createNewsletter);
r.get('/newsletter/:id', requireAdmin('newsletter'), a.getNewsletter);
r.patch('/newsletter/:id', requireAdmin('newsletter'), a.patchNewsletter);
r.delete('/newsletter/:id', requireAdmin('newsletter'), a.deleteNewsletter);
r.get('/notifications', requireAdmin('notifications'), b.listNotifications);
r.post('/notifications', requireAdmin('notifications'), b.broadcastNotification);

// Orders / payments
r.get('/orders', requireAdmin('orders'), b.listOrdersFull);
r.get('/orders/:id', requireAdmin('orders'), b.getOrder);
r.patch('/orders/:id', requireAdmin('orders'), b.updateOrderFull);
r.get('/payments', requireAdmin('orders'), b.listPayments);

// Products (bulk/export/import/detail; CRUD+duplicate stay in core router)
r.get('/products', requireAdmin('products'), b.listProductsFull);
r.post('/products/bulk', requireAdmin('products'), b.bulkProducts);
r.get('/products/export', requireAdmin('products'), b.exportProducts);
r.post('/products/import', requireAdmin('products'), b.importProducts);
r.get('/products/:id', requireAdmin('products'), b.getAdminProduct);

// Reviews / questions / testimonials
r.get('/questions', requireAdmin('reviews'), b.listQuestions);
r.patch('/questions/:id', requireAdmin('reviews'), b.patchQuestion);
r.delete('/questions/:id', requireAdmin('reviews'), b.deleteQuestion);
r.patch('/reviews/:id', requireAdmin('reviews'), b.patchReview);
r.delete('/reviews/:id', requireAdmin('reviews'), b.deleteReview);
r.get('/testimonials', requireAdmin('reviews'), b.listTestimonials);

// Settings: per-key permission enforced in-controller (as in Next), so no
// single requireAdmin here — unauthenticated/non-staff still get 401/403.
r.get('/settings', b.getSettings);
r.patch('/settings', b.patchSettings);

// Staff / support
r.get('/staff', requireAdmin('staff'), b.listStaff);
r.post('/staff', requireAdmin('staff'), b.createStaff);
r.patch('/staff/:id', requireAdmin('staff'), b.patchStaff);
r.delete('/staff/:id', requireAdmin('staff'), b.deleteStaff);
r.get('/support', requireAdmin('support'), b.listSupport);
r.get('/support/:id', requireAdmin('support'), b.getSupport);
r.patch('/support/:id', requireAdmin('support'), b.patchSupport);
r.delete('/support/:id', requireAdmin('support'), b.deleteSupport);

// Wishlists
r.get('/wishlist-analytics', requireAdmin('marketing'), b.wishlistAnalytics);
r.get('/wishlists', requireAdmin('wishlists'), b.listWishlists);

export default r;
