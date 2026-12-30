// Screenshots at 1440 / 768 / 390 using cached Chromium headless shell.
// Usage: BASE=http://localhost:3100 ADMIN_PASSWORD=... node scripts/screenshots.mjs
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';
import os from 'os';

const BASE = process.env.BASE || 'http://localhost:3100';
const OUT = process.env.OUT || path.join(os.homedir(), 'workspace/aureve-screenshots');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const consoleErrors = [];

async function shoot(page, name, url, { wait = 1600, full = false } = {}) {
  const errors = [];
  const onErr = (e) => errors.push(String(e));
  const onConsole = (m) => { if (m.type() === 'error') errors.push(m.text()); };
  page.on('pageerror', onErr); page.on('console', onConsole);
  await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: full });
  page.off('pageerror', onErr); page.off('console', onConsole);
  if (errors.length) consoleErrors.push(`${name}: ${[...new Set(errors)].slice(0, 3).join(' | ')}`);
  console.log('shot', name, url);
}

// discover a product slug
const prods = await (await fetch(BASE + '/api/products')).json();
const slug = prods.products[0].slug;

for (const [label, width, height] of [['1440', 1440, 1000], ['390', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  await shoot(page, `home-${label}`, '/', { wait: 2400 });
  await shoot(page, `shop-${label}`, '/shop');
  await shoot(page, `product-${label}`, `/product/${slug}`);
  await shoot(page, `login-${label}`, '/login');
  await shoot(page, `signup-${label}`, '/signup');
  await shoot(page, `build-${label}`, '/build-your-watch');
  await shoot(page, `collections-${label}`, '/collections');
  await shoot(page, `journal-${label}`, '/journal');
  await ctx.close();
}
{
  const ctx = await browser.newContext({ viewport: { width: 768, height: 1024 } });
  const page = await ctx.newPage();
  await shoot(page, 'home-768', '/', { wait: 2400 });
  await shoot(page, 'shop-768', '/shop');
  await ctx.close();
}
// client navigation away/back (GSAP cleanup crash check)
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  await page.click('text=Explore Collection').catch(() => page.goto(BASE + '/shop'));
  await page.waitForTimeout(1400);
  await page.goBack(); await page.waitForTimeout(1400);
  await page.screenshot({ path: path.join(OUT, 'nav-back-home-1440.png') });
  console.log('client-nav errors:', errors.length ? errors.join(' | ') : 'none');
  if (errors.length) consoleErrors.push('nav-back: ' + errors.join(' | '));
  await ctx.close();
}
// authenticated: account + admin + checkout with item
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  const email = `shot-${Date.now()}@example.com`;
  await page.goto(BASE + '/signup', { waitUntil: 'domcontentloaded' });
  await page.fill('input[type="text"], input[name="name"]', 'Shot Tester').catch(() => {});
  const inputs = await page.$$('form input');
  // fill by type heuristics
  for (const input of inputs) {
    const type = await input.getAttribute('type');
    const ph = (await input.getAttribute('placeholder')) || '';
    if (type === 'email') await input.fill(email);
    else if (type === 'password') await input.fill('ShotPass123');
    else if (type === 'tel' || /phone/i.test(ph)) await input.fill('03001234567');
    else if (type === 'checkbox') await input.check().catch(() => {});
    else if (type === 'text' || !type) await input.fill('Shot Tester').catch(() => {});
  }
  await page.click('button[type="submit"]').catch(() => {});
  await page.waitForTimeout(2200);
  await shoot(page, 'account-1440', '/account');
  // add to cart then checkout
  await page.goto(BASE + `/product/${slug}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.click('text=Add to Bag').catch(() => {});
  await page.waitForTimeout(1400);
  await page.screenshot({ path: path.join(OUT, 'cart-drawer-1440.png') });
  console.log('shot cart-drawer-1440');
  await shoot(page, 'checkout-1440', '/checkout');
  await shoot(page, 'cart-1440', '/cart');
  await ctx.close();
}
if (process.env.ADMIN_PASSWORD) {
  for (const [label, width, height] of [['1440', 1440, 1000], ['390', 390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width, height } });
    const page = await ctx.newPage();
    await page.goto(BASE + '/admin/login', { waitUntil: 'domcontentloaded' });
    await page.fill('input[type="email"]', process.env.ADMIN_EMAIL || 'muhammadibsam63@gmail.com');
    await page.fill('input[type="password"]', process.env.ADMIN_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForTimeout(2400);
    await page.screenshot({ path: path.join(OUT, `admin-dashboard-${label}.png`) });
    console.log('shot admin-dashboard-' + label);
    if (label === '1440') {
      await shoot(page, 'admin-products-1440', '/admin/products');
      await shoot(page, 'admin-orders-1440', '/admin/orders');
      await shoot(page, 'admin-inventory-1440', '/admin/inventory');
      await shoot(page, 'admin-content-1440', '/admin/content');
      await shoot(page, 'admin-analytics-1440', '/admin/analytics');
    }
    await ctx.close();
  }
}
await browser.close();
console.log('\nConsole/page errors:');
console.log(consoleErrors.length ? consoleErrors.join('\n') : 'none');
