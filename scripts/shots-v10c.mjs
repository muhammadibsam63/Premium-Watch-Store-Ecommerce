// V10c expanded round QA
import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import os from 'os';
const BASE = 'http://localhost:3100';
const OUT = path.join(os.homedir(), 'workspace/aureve-screenshots-v10');
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const report = { consoleErrors: [], checks: {} };
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const [label, w, h] of [['1440', 1440, 1000], ['768', 768, 1024], ['390', 390, 844], ['320', 320, 700]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.consoleErrors.push(label + ' ' + String(e).slice(0, 150)));
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(label + ' ' + m.text().slice(0, 150)); });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4200);
  if (label !== '320') await page.screenshot({ path: path.join(OUT, `hero-${label}.png`) });
  report.checks[`home-overflow-${label}`] = await overflow(page);
  if (label === '1440') {
    report.checks.hero = await page.evaluate(() => ({
      text: document.body.innerText.slice(0, 400).replace(/\s+/g, ' '),
      campaign: [...document.querySelectorAll('button')].map(b => b.innerText.replace(/\s+/g,' ')).filter(t => /Time Composed|Skeleton Royale|Build Your/.test(t)),
    }));
    await page.evaluate(() => document.querySelector('#automatic')?.scrollIntoView());
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(OUT, 'automatic-1440.png') });
    // search overlay
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(600);
    await page.click('button[aria-label="Search"]');
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(OUT, 'search-1440.png') });
    report.checks.search = await page.evaluate(() => document.querySelector('.search-overlay')?.innerText.slice(0, 300).replace(/\s+/g, ' '));
    await page.keyboard.press('Escape');
    // footer signature
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 200)); } scrollTo(0, document.body.scrollHeight); });
    await page.waitForTimeout(1800);
    await page.evaluate(() => document.querySelectorAll('button').forEach(b => { if (/close/i.test(b.getAttribute('aria-label') || '')) b.click(); }));
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, 'footer-signature-1440.png') });
    report.checks.footer = await page.evaluate(() => ({
      signature: !!document.querySelector('img[src*="md-ibsam-signature"]'),
      sigLoaded: (() => { const i = document.querySelector('img[src*="md-ibsam-signature"]'); return i ? i.complete && i.naturalWidth > 0 : false; })(),
      credit: document.body.innerText.includes('DESIGNED & ENGINEERED BY'),
      copyright: document.body.innerText.includes('© 2026 AUREVÉ® WATCHES'),
      giant: !!document.querySelector('.footer-giant'),
      newsletter: document.body.innerText.includes('Enter the World of AUREVÉ'),
    }));
  }
  if (label === '390') {
    await page.click('button[aria-label="Open menu"]');
    await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(OUT, 'mobile-menu-390.png') });
    report.checks.mobileMenu = await page.evaluate(() => {
      const d = document.querySelector('.mobile-drawer.open .panel, .fc-mobile-full');
      const r = d?.getBoundingClientRect();
      return { w: r && Math.round(r.width), h: r && Math.round(r.height), vw: innerWidth, vh: innerHeight };
    });
  }
  await ctx.close();
}
// shop strip + quickview
for (const [label, w, h] of [['1440', 1440, 1000], ['390', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push('shop' + label + ' ' + m.text().slice(0, 150)); });
  await page.goto(BASE + '/shop', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3800);
  report.checks[`shop-overflow-${label}`] = await overflow(page);
  report.checks[`shop-strip-${label}`] = await page.evaluate(() =>
    [...document.querySelectorAll('button')].map(b => b.innerText.replace(/\s+/g, ' ').trim())
      .filter(t => /ALL PIECES|MEN'S|STAINLESS|AUTOMATIC|CLASSIC|DRESS|LEATHER|BEST SELLERS/.test(t)).slice(0, 12));
  await page.screenshot({ path: path.join(OUT, `shop-strip-${label}.png`) });
  // click AUTOMATIC strip then count
  const btn = page.locator('button', { hasText: 'AUTOMATIC' }).first();
  if (await btn.count()) { await btn.click(); await page.waitForTimeout(1200);
    report.checks[`shop-automatic-count-${label}`] = await page.evaluate(() => document.querySelector('.lx-count')?.innerText); }
  await page.evaluate(() => scrollTo(0, 0));
  // quick view first card
  const qv = page.locator('button', { hasText: /quick view/i }).first();
  if (await qv.count()) { await qv.scrollIntoViewIfNeeded(); await qv.click(); await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(OUT, `quickview-${label}.png`) });
    report.checks[`quickview-${label}`] = await page.evaluate(() => !!document.querySelector('[role="dialog"]')); }
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
