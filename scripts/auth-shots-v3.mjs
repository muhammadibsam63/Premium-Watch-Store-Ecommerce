import { chromium } from 'playwright-core';
import path from 'path'; import os from 'os';
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const errs = [];
for (const [name, url] of [['auth-login','/login'],['auth-signup','/signup'],['auth-verify','/verify-email']]) {
  for (const w of [1440,390]) {
    const page = await browser.newPage({ viewport: { width: w, height: w===390?844:1000 } });
    page.on('pageerror', e => errs.push(name+w+': '+e));
    page.on('console', m => { if (m.type()==='error') errs.push(name+w+': '+m.text()); });
    await page.goto('http://localhost:3101'+url, { waitUntil: 'networkidle' }).catch(()=>{});
    await page.waitForTimeout(1800);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await page.screenshot({ path: `${os.homedir()}/workspace/aureve-screenshots-v3/${name}-${w}.png` });
    console.log(name, w, 'overflow', overflow);
    await page.close();
  }
}
console.log('console errors:', errs.length, errs.slice(0,5));
await browser.close();
