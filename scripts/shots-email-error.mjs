// Screenshots: signup real-email error states (1440 + 390).
// Usage: BASE=http://localhost:3101 node scripts/shots-email-error.mjs
import { chromium } from 'playwright-core';
import fs from 'fs';

const BASE = process.env.BASE || 'http://localhost:3101';
const OUT = process.env.OUT || '/home/hatch/workspace/aureve-screenshots';
const EXE = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell';
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
const browser = await chromium.launch({ executablePath: EXE });

async function attempt(width, height, email, name) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/signup`, { waitUntil: 'networkidle' });
  const inputs = page.locator('.auth-card input');
  await inputs.nth(0).fill('Email Tester');
  await inputs.nth(1).fill(email);
  await inputs.nth(2).fill('03001234567');
  await inputs.nth(3).fill('EmailCheck123');
  await inputs.nth(4).fill('EmailCheck123');
  await page.locator('.auth-card input[type=checkbox]').first().check();
  await page.getByRole('button', { name: 'Create Account' }).click();
  await page.waitForSelector('.field-error', { timeout: 15000 });
  const errText = await page.locator('.field-error').first().innerText();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('shot', name, '| error:', errText, '| overflow:', overflow, '| url:', page.url());
  await ctx.close();
}

// Disposable domain error (deterministic locally; fake-domain DNS proven live)
await attempt(1440, 950, 'someone@mailinator.com', 'signup-email-error-1440');
await attempt(390, 844, 'someone@gmial.com', 'signup-email-typo-390');
console.log('console/page errors:', errors.length ? errors : 'none');
await browser.close();
