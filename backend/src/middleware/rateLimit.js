import rateLimit from 'express-rate-limit';

const json429 = (_req, res) =>
  res.status(429).json({ error: 'Too many attempts. Please wait a minute.', code: 'RATE_LIMITED' });

// General API ceiling.
export const apiLimiter = rateLimit({
  windowMs: 60_000, limit: 300, standardHeaders: true, legacyHeaders: false, handler: json429,
});

// Auth endpoints (login/signup/verify/reset): tight, per IP.
export const authLimiter = rateLimit({
  windowMs: 60_000, limit: 30, standardHeaders: true, legacyHeaders: false, handler: json429,
});

// Checkout / contact / newsletter writes.
export const writeLimiter = rateLimit({
  windowMs: 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, handler: json429,
});
