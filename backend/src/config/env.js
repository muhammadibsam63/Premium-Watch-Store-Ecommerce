// Central environment access. Values come only from process.env
// (backend/.env locally, Vercel project env in production) — never hardcoded.
import 'dotenv/config';

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  mongoUri: process.env.MONGODB_URI || '',
  sessionSecret: process.env.SESSION_SECRET || process.env.AUTH_SECRET || '',
  frontendUrl: (process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://aureve-watches.vercel.app').replace(/\/$/, ''),
  corsOrigins: (process.env.CORS_ORIGINS ||
    'https://aureve-watches.vercel.app,http://localhost:3000,http://localhost:5173')
    .split(',').map((s) => s.trim()).filter(Boolean),
};

export function sessionSecretBytes() {
  if (!env.sessionSecret && env.isProd) {
    throw new Error('SESSION_SECRET is not configured');
  }
  return new TextEncoder().encode(
    env.sessionSecret || 'aureve-dev-secret-change-in-production-0123456789',
  );
}
