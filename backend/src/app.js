// Express application factory — used by server.js (long-running) and
// api/index.js (Vercel serverless). The storefront keeps using its Next.js
// API; this standalone API serves the same data for mobile apps, Postman,
// integrations, and as the documented Node/Express backend.
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { attachUser } from './middleware/auth.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { notFound, errorHandler } from './middleware/error.js';
import routes from './routes/index.js';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin(origin, cb) {
    // Non-browser clients (curl/Postman/mobile) have no Origin — allow.
    // Browsers: only the storefront + local dev origins, with credentials.
    if (!origin || env.corsOrigins.includes(origin)) return cb(null, true);
    return cb(new Error('Origin not allowed by CORS'));
  },
  credentials: true,
  exposedHeaders: ['Content-Disposition','X-Export-Count'],
}));
app.use(express.json({ limit: '1mb', verify: (req, _res, buf) => { req.rawBody = buf; } }));
// CSRF: cookie-authenticated mutations must come from an allowed origin.
app.use('/api', (req, res, next) => {
  if (['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && !env.corsOrigins.includes(origin)) return res.status(403).json({ error: 'Origin not allowed' });
  next();
});
app.use(cookieParser());
app.use(apiLimiter);

app.get('/', (_req, res) => res.json({
  ok: true, brand: 'AUREVÉ', service: 'aureve-express-api',
  docs: 'See backend/README.md for the API table', health: '/api/health',
}));

// Ensure DB is connected before any API route runs (serverless-friendly).
app.use('/api', async (_req, _res, next) => {
  try { await connectDB(); next(); } catch (e) { next(e); }
});
app.use('/api', attachUser, routes);
app.use(notFound);
app.use(errorHandler);

export default app;
