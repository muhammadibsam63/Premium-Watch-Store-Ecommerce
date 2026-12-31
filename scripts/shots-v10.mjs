// V10 QA: footer giant/statement removed, shop uniform watch-first grid, all 81 reachable
import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import os from 'os';
const BASE = process.env.BASE || 'http://localhost:3100';
const OUT = path.join(os.homedir(), 'workspace/aureve-screenshots-v10');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const report = { consoleErrors: [], widths: {} };

for (const [label, width, height] of [['1440', 1440, 1000], ['390', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.consoleErrors.push(label + ' PAGEERROR ' + String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(label + ' ' + m.text().slice(0, 200)); });

  await page.goto(BASE + '/shop', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3500);
  const initial = await page.evaluate(() => document.querySelectorAll('.lx-product-grid .product-card').length);
  // load more until all reachable
  let clicks = 0;
  while (clicks < 8) {
    const btn = page.locator('.lx-loadmore button');
    if (!(await btn.count())) break;
    await btn.first().scrollIntoViewIfNeeded();
    await btn.first().click();
    clicks++;
    await page.waitForTimeout(700);
  }
  const total = await page.evaluate(() => document.querySelectorAll('.lx-product-grid .product-card').length);
  const shop = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.lx-product-grid .product-card')];
    const widths = cards.slice(0, 12).map((c) => Math.round(c.getBoundingClientRect().width));
    const media = cards.slice(0, 12).map((c) => {
      const m = c.querySelector('.pc-media'); const r = c.getBoundingClientRect();
      return m ? Math.round((m.getBoundingClientRect().height / r.height) * 100) : 0;
    });
    const descVisible = cards.filter((c) => {
      const d = c.querySelector('.pc-desc');
      return d && getComputedStyle(d).display !== 'none';
    }).length;
    const leadCells = document.querySelectorAll('.lx-cell-lead').length;
    const imgs = cards.filter((c) => { const i = c.querySelector('.pc-media img'); return i && i.complete && i.naturalWidth > 0; }).length;
    return { widths, mediaPct: media, descVisible, leadCells, imgsLoaded: imgs,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  // screenshot first grid area
  await page.evaluate(() => document.querySelector('.lx-toolbar')?.scrollIntoView());
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, `shop-${label}.png`) });

  // footer
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3000);
  const footer = await page.evaluate(() => {
    const f = document.querySelector('.footer');
    const legal = document.querySelector('.footer-legal');
    const lr = legal?.getBoundingClientRect();
    return {
      giant: !!document.querySelector('.footer-giant'),
      statement: !!document.querySelector('.footer-statement'),
      statementText: document.body.innerText.includes('composed to be kept —'),
      legalRight: lr ? Math.round(lr.right) : null,
      viewport: window.innerWidth,
      legalText: legal?.innerText.replace(/\s+/g, ' '),
      footerHeight: f ? Math.round(f.getBoundingClientRect().height) : null,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  await page.evaluate(() => document.querySelector('.footer-bottom')?.scrollIntoView({ block: 'end' }));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, `footer-${label}.png`) });

  report.widths[label] = { initial, loadMoreClicks: clicks, totalCards: total, shop, footer };
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
