// AUREVÉ v4 visual QA screenshots + overflow/console/promo checks.
import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import os from 'os';
const BASE = process.env.BASE || 'http://localhost:3101';
const OUT = path.join(os.homedir(), 'workspace/aureve-screenshots-v4');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const report = { consoleErrors: [], overflow: {}, promoOnLoad: null, heroSlides: [] };

async function shoot(page, name, url, { wait = 3400, full = false } = {}) {
  const errors = [];
  const onErr = (e) => errors.push(String(e).slice(0, 200));
  const onConsole = (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); };
  page.on('pageerror', onErr); page.on('console', onConsole);
  await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(wait);
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth).catch(() => -1);
  report.overflow[name] = ov;
  await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: full });
  page.off('pageerror', onErr); page.off('console', onConsole);
  const real = [...new Set(errors)].filter((e) => !/favicon|404/.test(e));
  if (real.length) report.consoleErrors.push(`${name}: ${real.slice(0, 3).join(' | ')}`);
  console.log('shot', name, 'overflow', ov);
}

const prods = await (await fetch(BASE + '/api/products?limit=5')).json();
const slug = prods.products[0].slug;
const newSlug = prods.products.find((p) => p.sku >= 'AUR-019')?.slug || slug;

for (const [label, width, height] of [['1440', 1440, 1000], ['768', 768, 1024], ['390', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  // preloader frame (fresh open)
  await page.goto(BASE + '/', { waitUntil: 'commit', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, `preloader-${label}.png`) }).catch(() => {});
  await page.waitForTimeout(2200);
  report.promoOnLoad = await page.evaluate(() => {
    const els = [...document.querySelectorAll('[class*="composing"],[class*="promo"]')];
    return els.filter((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
      return r.width > 0 && s.position === 'fixed' && s.visibility !== 'hidden' && Number(s.opacity) > 0; })
      .map((e) => e.className.toString().slice(0, 80));
  }).catch(() => 'eval-failed');
  await page.screenshot({ path: path.join(OUT, `home-${label}.png`) });
  report.overflow[`home-${label}`] = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (label === '1440') {
    // hero slides 2 and 3 via tab nav
    for (const n of ['02', '03']) {
      const btn = page.locator(`button:has-text("${n}")`).first();
      if (await btn.count()) { await btn.click().catch(() => {}); await page.waitForTimeout(1400);
        await page.screenshot({ path: path.join(OUT, `hero-slide${n}-1440.png`) });
        report.heroSlides.push(n); }
    }
    // scroll mid + footer
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.45));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, 'home-mid-1440.png') });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(OUT, 'footer-1440.png') });
    // client nav away/back (GSAP cleanup)
    await page.locator('a[href="/shop"]').first().click().catch(() => {});
    await page.waitForTimeout(1500);
    await page.goBack().catch(() => {});
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(OUT, 'nav-back-home-1440.png') });
  }
  await shoot(page, `shop-${label}`, '/shop');
  await shoot(page, `product-${label}`, `/product/${slug}`);
  if (label !== '768') {
    await shoot(page, `product-new-${label}`, `/product/${newSlug}`);
    await shoot(page, `build-${label}`, '/build-your-watch');
    await shoot(page, `login-${label}`, '/login');
    await shoot(page, `signup-${label}`, '/signup');
    await shoot(page, `verify-${label}`, '/verify-email');
    await shoot(page, `collections-${label}`, '/collections');
    await shoot(page, `nocturne-${label}`, '/collections/nocturne-collection');
    await shoot(page, `search-${label}`, '/search?q=emerald');
    await shoot(page, `cart-${label}`, '/cart');
  }
  await ctx.close();
}

// admin + account (admin creds from env, never printed)
if (process.env.ADMIN_PASSWORD) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(BASE + '/admin/login', { waitUntil: 'domcontentloaded' }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.fill('input[type="email"]', process.env.ADMIN_EMAIL || 'muhammadibsam63@gmail.com').catch(() => {});
  await page.fill('input[type="password"]', process.env.ADMIN_PASSWORD).catch(() => {});
  await page.click('button[type="submit"]').catch(() => {});
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(OUT, 'admin-1440.png') });
  await shoot(page, 'admin-products-1440', '/admin/products');
  await shoot(page, 'account-1440', '/account');
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
