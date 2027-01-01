// Long-running entry: `npm start` (local / VPS / Render / Railway).
import app from './src/app.js';
import { env } from './src/config/env.js';
import { connectDB, dbMode } from './src/config/db.js';

await connectDB();
app.listen(env.port, () => {
  console.log(`[aureve-api] Express backend listening on http://localhost:${env.port} (db: ${dbMode()})`);
  console.log(`[aureve-api] Health: http://localhost:${env.port}/api/health`);
});
