import mongoose from 'mongoose';

let promise = global.__aureveConn;
export async function connectDB() {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (promise) return promise;
  promise = (async () => {
    let uri = process.env.MONGODB_URI;
    if (!uri) {
      if (process.env.NODE_ENV === 'production' && process.env.VERCEL && process.env.ALLOW_EPHEMERAL_DB !== '1') {
        throw new Error('MONGODB_URI is not configured');
      }
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const fs = await import('fs'); const path = await import('path'); const os = await import('os');
      // Vercel's filesystem is read-only except /tmp; ephemeral mode there is a
      // labelled fallback only (data resets per instance) until MONGODB_URI is set.
      const dbPath = process.env.VERCEL ? path.join(os.tmpdir(), 'aureve-db') : path.join(process.cwd(), '.aureve-db');
      fs.mkdirSync(dbPath, { recursive: true });
      const mem = await MongoMemoryServer.create({
        binary: process.env.VERCEL ? { downloadDir: path.join(os.tmpdir(), 'mongodb-binaries') } : undefined,
        instance: { dbPath, storageEngine: 'wiredTiger' },
      });
      uri = mem.getUri('aureve');
      console.warn('[aureve] MONGODB_URI not set — local persistent MongoDB in .aureve-db');
    }
    const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
    const { ensureSeed } = await import('./seed.js');
    await ensureSeed();
    return conn;
  })().catch((e) => { promise = undefined; global.__aureveConn = undefined; throw e; });
  global.__aureveConn = promise;
  return promise;
}
export async function dbReady() { await connectDB(); }
