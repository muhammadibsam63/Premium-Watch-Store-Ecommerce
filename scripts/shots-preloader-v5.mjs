import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import os from 'os';
const BASE = 'http://localhost:3105';
const OUT = path.join(os.homedir(), 'workspace/aureve-screenshots-v5');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
for (const [label, width, height] of [['1440', 1440, 1000], ['390', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    frames.push(f.data);
    await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1, maxWidth: width, maxHeight: height });
  const t0 = Date.now();
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2600);
  await cdp.send('Page.stopScreencast').catch(() => {});
  console.log(label, 'frames:', frames.length, 'nav ms:', Date.now() - t0);
  // pick frames at ~35% and ~65% through the sequence (preloader window)
  const pick = (frac, name) => {
    const i = Math.min(frames.length - 1, Math.max(0, Math.floor(frames.length * frac)));
    if (frames[i]) fs.writeFileSync(path.join(OUT, name), Buffer.from(frames[i], 'base64'));
    console.log(' ', name, 'frame', i);
  };
  pick(0.30, `preloader-mid-${label}.png`);
  pick(0.55, `preloader-late-${label}.png`);
  const hero = await page.evaluate(() => !!document.querySelector('.ux-hero-title'));
  console.log(label, 'hero after:', hero);
  await ctx.close();
}
await browser.close();
