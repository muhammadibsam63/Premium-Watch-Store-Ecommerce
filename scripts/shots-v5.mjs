// AUREVÉ v5 QA: removed sections absent, hero slides, button hover overlap, overflow/console.
import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import os from 'os';
const BASE = process.env.BASE || 'http://localhost:3105';
const OUT = path.join(os.homedir(), 'workspace/aureve-screenshots-v5');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const report = { consoleErrors: [], overflow: {}, removed: {}, hover: {} };

for (const [label, width, height] of [['1440', 1440, 1000], ['390', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4800);
  report.removed[label] = await page.evaluate(() => {
    const t = document.body.innerText;
    return {
      composedForYou: t.includes('Time, Composed'),
      campaign: t.includes('One palette, held with discipline'),
      homepageNewsletter: !!document.querySelector('.newsletter-section'),
      footerNewsletter: !!document.querySelector('.footer .news-form, footer .news-form'),
    };
  });
  report.overflow[`home-${label}`] = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  await page.screenshot({ path: path.join(OUT, `hero-slide01-${label}.png`) });

  if (label === '1440') {
    // Button hover overlap: move mouse across hero CTA pair extremes, measure sibling boxes.
    const boxes = async () => page.evaluate(() => {
      const els = [...document.querySelectorAll('.ux-hero-ctas .magnetic')];
      return els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
    });
    const rest = await boxes();
    const [b1, b2] = rest;
    // hover far right edge of first button (worst case toward neighbour)
    await page.mouse.move(b1.r - 4, (b1.t + b1.b) / 2, { steps: 12 });
    await page.waitForTimeout(900);
    const hov1 = await boxes();
    await page.mouse.move(b2.l + 4, (b2.t + b2.b) / 2, { steps: 12 });
    await page.waitForTimeout(900);
    const hov2 = await boxes();
    const intersect = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l));
    report.hover = {
      restGap: +(rest[1].l - rest[0].r).toFixed(1),
      hoverFirstOverlapPx: +intersect(hov1[0], hov1[1]).toFixed(1),
      hoverFirstShiftPx: +(hov1[0].l - rest[0].l).toFixed(1),
      hoverSecondOverlapPx: +intersect(hov2[0], hov2[1]).toFixed(1),
      hoverSecondShiftPx: +(hov2[1].l - rest[1].l).toFixed(1),
    };
    await page.mouse.move(b1.r - 30, (b1.t + b1.b) / 2, { steps: 8 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, 'hero-cta-hover-1440.png'), clip: { x: 80, y: 520, width: 900, height: 340 } });

    for (const n of ['02', '03']) {
      await page.locator(`.ux-hero-tabs button:has-text("${n}")`).first().click();
      await page.waitForTimeout(1800);
      await page.screenshot({ path: path.join(OUT, `hero-slide${n}-1440.png`) });
    }
    // client nav away/back (GSAP cleanup)
    await page.locator('a[href="/shop"]').first().click().catch(() => {});
    await page.waitForTimeout(2200);
    await page.goBack().catch(() => {});
    await page.waitForTimeout(2200);
    report.overflow['home-back-1440'] = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  }
  await page.screenshot({ path: path.join(OUT, `home-full-${label}.png`), fullPage: true });
  const real = [...new Set(errors)].filter((e) => !/favicon|404/.test(e));
  if (real.length) report.consoleErrors.push(`${label}: ${real.slice(0, 3).join(' | ')}`);
  await ctx.close();
  console.log('done', label);
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
