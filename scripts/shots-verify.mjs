// Screenshots: verify page, unverified banner, account badge (1440 + 390).
// Usage: BASE=http://localhost:3101 CAPTURE=/tmp/aureve-mail.jsonl node scripts/shots-verify.mjs
import { chromium } from 'playwright-core';
import fs from 'fs';

const BASE = process.env.BASE || 'http://localhost:3101';
const CAPTURE = process.env.CAPTURE || '/tmp/aureve-mail.jsonl';
const OUT = process.env.OUT || '/home/hatch/workspace/aureve-screenshots';
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell';
fs.mkdirSync(OUT, { recursive: true });
const stamp = Date.now();
const email = `shot-verify-${stamp}@example.com`;
const errors = [];

const browser = await chromium.launch({ executablePath: EXE });
async function pageAt(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  return { ctx, page };
}
async function shot(page, name) {
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name);
}

// Sign up through the real UI (desktop), land on verify page
{
  const { ctx, page } = await pageAt(1440, 950);
  await page.goto(`${BASE}/signup`, { waitUntil: 'networkidle' });
  const inputs = page.locator('.auth-card input');
  await inputs.nth(0).fill('Shot Tester');
  await inputs.nth(1).fill(email);
  await inputs.nth(2).fill('03001234567');
  await inputs.nth(3).fill('VerifyPass123');
  await inputs.nth(4).fill('VerifyPass123');
  await page.locator('.auth-card input[type=checkbox]').first().check();
  await page.getByRole('button', { name: 'Create Account' }).click();
  await page.waitForURL('**/verify-email**', { timeout: 20000 });
  await page.waitForSelector('.otp-box');
  // type first 3 digits for a realistic filled state
  const mail = fs.readFileSync(CAPTURE, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    .filter((m) => m.to === email && m.template === 'verify').at(-1);
  const code = mail.text.match(/code is: (\d{6})/)[1];
  await page.locator('.otp-box').first().click();
  await page.keyboard.type(code.slice(0, 3), { delay: 120 });
  await shot(page, 'verify-email-1440');
  // banner on home while unverified
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.verify-banner');
  await shot(page, 'verify-banner-1440');
  // account overview unverified badge + card
  await page.goto(`${BASE}/account`, { waitUntil: 'networkidle' });
  await shot(page, 'account-unverified-1440');
  // complete verification via paste, success state
  await page.goto(`${BASE}/verify-email`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.otp-box');
  await page.locator('.otp-box').first().click();
  await page.evaluate((c) => {
    const dt = new DataTransfer(); dt.setData('text', c);
    document.querySelector('.otp-wrap').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
  }, code);
  await page.waitForSelector('.gold-check', { timeout: 20000 });
  await shot(page, 'verify-success-1440');
  // account verified badge
  await page.goto(`${BASE}/account`, { waitUntil: 'networkidle' });
  await shot(page, 'account-verified-1440');
  await ctx.close();
}
// Mobile: fresh unverified user, verify page + banner
{
  const { ctx, page } = await pageAt(390, 844);
  const email2 = `shot-verify-m-${stamp}@example.com`;
  await page.goto(`${BASE}/signup`, { waitUntil: 'networkidle' });
  const inputs = page.locator('.auth-card input');
  await inputs.nth(0).fill('Mobile Tester');
  await inputs.nth(1).fill(email2);
  await inputs.nth(3).fill('VerifyPass123');
  await inputs.nth(4).fill('VerifyPass123');
  await page.locator('.auth-card input[type=checkbox]').first().check();
  await page.getByRole('button', { name: 'Create Account' }).click();
  await page.waitForURL('**/verify-email**', { timeout: 20000 });
  await page.waitForSelector('.otp-box');
  await shot(page, 'verify-email-390');
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.verify-banner');
  await shot(page, 'verify-banner-390');
  await page.goto(`${BASE}/account`, { waitUntil: 'networkidle' });
  await shot(page, 'account-unverified-390');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log('mobile horizontal overflow px:', overflow);
  await ctx.close();
}
await browser.close();
console.log('console/page errors:', errors.length ? errors : 'none');
