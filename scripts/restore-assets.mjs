// Binary assets (watch photography, fonts, icons) are stored base64-encoded
// in public-assets.b64.json so the full project can live in Git as text.
// This restores them into public/ before every build (npm prebuild).
import fs from 'fs';
import path from 'path';

const bundlePath = path.join(process.cwd(), 'public-assets.b64.json');
if (fs.existsSync(bundlePath)) {
  const assets = JSON.parse(fs.readFileSync(bundlePath, 'utf8'));
  let restored = 0;
  for (const [rel, b64] of Object.entries(assets)) {
    const dest = path.join(process.cwd(), rel);
    const buf = Buffer.from(b64, 'base64');
    if (!fs.existsSync(dest) || fs.statSync(dest).size !== buf.length) {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
      restored++;
    }
  }
  if (restored) console.log(`[aureve] restored ${restored} binary assets`);
}
