// Account routes — mount at /api/account:
//   import accountRoutes from './routes/account.js';
//   r.use('/account', accountRoutes);
// All routes require a valid aureve_session (attachUser + requireUser
// are applied here so the router is self-contained; the app-level
// attachUser in app.js simply runs first and is harmlessly repeated).
import { Router } from 'express';
import * as c from '../controllers/accountController.js';
import { attachUser, requireUser } from '../middleware/auth.js';

const r = Router();
r.use(attachUser, requireUser);

r.get('/addresses', c.listAddresses);
r.post('/addresses', c.createAddress);
r.patch('/addresses', c.updateAddress);
r.delete('/addresses', c.deleteAddress);

r.get('/email-change', c.getEmailChange);
r.post('/email-change', c.postEmailChange);

r.get('/export', c.exportData);

r.get('/notifications', c.listNotifications);
r.post('/notifications', c.markNotificationsRead);

r.get('/orders', c.listOrders);
r.get('/orders/:id', c.getOrder);

r.post('/password', c.changePassword);

r.get('/payments', c.listPayments);

r.get('/profile', c.getProfile); // additive (Next: PATCH only)
r.patch('/profile', c.updateProfile);

r.get('/recently-viewed', c.getRecentlyViewed);
r.post('/recently-viewed', c.syncRecentlyViewed);
r.delete('/recently-viewed', c.clearRecentlyViewed);

r.get('/refunds', c.listRefunds);
r.post('/refunds', c.createRefundRequest);

r.get('/reviews', c.listOwnReviews);
r.delete('/reviews', c.deleteOwnReview);

r.get('/sessions', c.getSessions);
r.post('/sessions', c.updateSessions);

r.get('/settings', c.getSettings);
r.patch('/settings', c.updateSettings);

r.get('/support', c.listSupport);
r.post('/support', c.createSupport);
r.get('/support/:id', c.getSupportTicket);
r.post('/support/:id', c.replySupportTicket);

r.get('/track', c.track);

r.get('/watch-configs', c.listWatchConfigs);
r.post('/watch-configs', c.claimWatchConfigs);
r.get('/watch-configs/:id', c.getWatchConfig);
r.patch('/watch-configs/:id', c.renameWatchConfig);
r.post('/watch-configs/:id', c.watchConfigAction);
r.delete('/watch-configs/:id', c.deleteWatchConfig);

export default r;
