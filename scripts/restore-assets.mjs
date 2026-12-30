// Binary assets (watch photography, fonts, icons) are stored base64-encoded
// in public-assets*.b64.json parts (split so each Git snapshot push stays
// under the connector request-size limit) and restored into public/ before
// every build (npm prebuild).
import fs from 'fs';
import path from 'path';

const root = process.cwd();
const bundles = fs.readdirSync(root)
  .filter((f) => /^public-assets(-\d+)?\.b64\.json$/.test(f))
  .sort();
let restored = 0;
for (const bundle of bundles) {
  const assets = JSON.parse(fs.readFileSync(path.join(root, bundle), 'utf8'));
  for (const [rel, b64] of Object.entries(assets)) {
    const dest = path.join(root, rel);
    const buf = Buffer.from(b64, 'base64');
    if (!fs.existsSync(dest) || fs.statSync(dest).size !== buf.length) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      restored++;
    }
  }
}
if (restored) console.log(`[aureve] restored ${restored} binary assets`);
