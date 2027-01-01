// MongoDB connection (Mongoose). Points at the SAME Atlas database
// ("aureve") and the same collections as the Next.js storefront, so both
// backends read/write one source of truth.
import mongoose from 'mongoose';
import { env } from './env.js';

let promise = global.__aureveExpressConn;
let ephemeral = false;

export async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (promise) return promise;
  promise = (async () => {
    let uri = env.mongoUri;
    if (!uri) {
      if (env.isProd && process.env.ALLOW_EPHEMERAL_DB !== '1') {
        throw new Error('MONGODB_URI is not configured');
      }
      // Local development / tests only: throwaway in-memory MongoDB,
      // seeded with the real 81-product catalogue so the API is explorable
      // with zero setup. Data does not persist.
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const mem = await MongoMemoryServer.create();
      uri = mem.getUri('aureve');
      ephemeral = true;
      console.warn('[aureve-api] MONGODB_URI not set — ephemeral in-memory MongoDB (local dev only)');
    }
    const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
    // Seed only into an empty/ephemeral database, or when explicitly asked.
    // Against production Atlas the catalogue already exists; ensureSeed is
    // insert-only/idempotent, but there is no reason to run it per cold start.
    if (ephemeral || process.env.SEED_ON_BOOT === '1') {
      const { ensureSeed } = await import('../services/seed.js');
      await ensureSeed();
    }
    return conn;
  })().catch((e) => { promise = undefined; global.__aureveExpressConn = undefined; throw e; });
  global.__aureveExpressConn = promise;
  return promise;
}

export const dbMode = () => (env.mongoUri ? 'atlas' : 'ephemeral-fallback');
