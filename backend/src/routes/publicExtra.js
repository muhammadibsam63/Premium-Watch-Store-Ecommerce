// Public extras — mount at /api:
//   import publicExtraRoutes from './routes/publicExtra.js';
//   r.use('/', publicExtraRoutes);
// Covers POST /analytics, GET+POST /customizer, POST /questions (auth),
// POST /payments/webhook, and the public SSR reads under /public/*.
// attachUser is applied per-route so optional-auth endpoints
// (analytics/customizer) see req.user when signed in; the router also
// works standalone without the app-level attachUser.
import express, { Router } from 'express';
import * as c from '../controllers/publicExtraController.js';
import { attachUser, requireUser } from '../middleware/auth.js';
import { writeLimiter } from '../middleware/rateLimit.js';

const r = Router();

r.post('/analytics', attachUser, c.postAnalytics);
r.get('/customizer', c.getCustomizer);
r.post('/customizer', attachUser, writeLimiter, c.postCustomizer);
r.post('/questions', attachUser, requireUser, writeLimiter, c.postQuestion);

// Raw body for HMAC verification (see controller note: if the app-level
// express.json() ran first, this parser is skipped and the handler
// falls back to req.rawBody / re-serialized JSON).
r.post('/payments/webhook', express.raw({ type: '*/*', limit: '1mb' }), c.paymentWebhook);

// Public SSR reads mirroring lib/data.js (no auth).
r.get('/public/settings', c.publicSettings);
r.get('/public/products', c.publicProducts);
r.get('/public/products/:slug', c.publicProductBySlug);
r.get('/public/categories', c.publicCategories);
r.get('/public/collections', c.publicCollections);
r.get('/public/hero-slides', c.publicHeroSlides);
r.get('/public/journal', c.publicJournal);
r.get('/public/reviews/approved', c.publicApprovedReviews);
r.get('/public/testimonials/featured', c.publicFeaturedTestimonials);
r.get('/public/customizer-options', c.publicCustomizerOptions);
r.get('/public/ratings', c.publicRatings);
r.get('/public/banners', c.publicBanners);
r.get('/public/pages/:slug', c.publicPage);
r.get('/public/questions', c.publicQuestions);
r.get('/public/journal/:slug', c.publicJournalPost);
r.get('/public/products/:slug/frequently-bought', c.publicFrequentlyBought);

export default r;
