// V13 QA: shop Refine filter pro-max + skip-link hidden
import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import os from 'os';
const BASE = process.env.BASE || 'http://localhost:3100';
const OUT = path.join(os.homedir(), 'workspace/aureve-screenshots-v13');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const report = { consoleErrors: [], checks: {} };
const skipState = (page) => page.evaluate(() => {
  const el = document.querySelector('.skip-link'); const r = el.getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height), visible: r.width > 10 && r.height > 10 };
});
const count = (page) => page.evaluate(() => document.querySelector('.lx-count')?.innerText?.trim());

for (const [label, w, h] of [['1440',1440,1000],['390',390,844],['360',360,800]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 600, isMobile: w < 600 });
  const page = await ctx.newPage();
  page.on('pageerror', e => report.consoleErrors.push(label+' PAGEERROR '+String(e).slice(0,160)));
  page.on('console', m => { if (m.type()==='error') report.consoleErrors.push(label+' '+m.text().slice(0,160)); });
  await page.goto(BASE+'/shop', { waitUntil:'domcontentloaded', timeout:60000 });
  await page.waitForTimeout(3200);
  report.checks[label+'-skip-initial'] = await skipState(page);
  report.checks[label+'-count-initial'] = await count(page);
  if (w < 600) {
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: /toggle filters/i }).first().click();
    await page.waitForTimeout(900);
  } else {
    await page.evaluate(() => document.querySelector('.lx-filters')?.scrollIntoView({behavior:'instant',block:'start'}));
    await page.waitForTimeout(700);
  }
  report.checks[label+'-skip-after-tap'] = await skipState(page);
  report.checks[label+'-filter-audit'] = await page.evaluate(() => {
    const f = document.querySelector('.lx-filters'); const r = f.getBoundingClientRect();
    const ph = document.querySelector('.lx-searchbox input');
    return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      panelL: Math.round(r.left), panelR: Math.round(r.right), vw: innerWidth,
      placeholder: ph?.placeholder,
      summary: document.querySelector('.lx-range-summary')?.innerText,
      presets: [...document.querySelectorAll('.lx-price-presets button')].map(b=>b.innerText.replace(/\n/g,' ')),
      dualInputs: document.querySelectorAll('.lx-dual-input').length,
      head: document.querySelector('.lx-filters-head')?.innerText?.replace(/\n/g,' | ') };
  });
  await page.screenshot({ path: path.join(OUT, `filter-${label}.png`) });

  // interaction: preset 250-450, then category, then search
  const preset = page.locator('.lx-price-presets button', { hasText: '250k' }).first();
  if (await preset.count()) { await preset.scrollIntoViewIfNeeded(); await preset.click(); await page.waitForTimeout(700); }
  report.checks[label+'-count-preset'] = await count(page);
  report.checks[label+'-chips-preset'] = await page.evaluate(() =>
    [...document.querySelectorAll('.lx-panel-chips .lx-chip')].map(c=>c.innerText.replace(/\n/g,' ')));
  await page.screenshot({ path: path.join(OUT, `filter-${label}-preset.png`) });
  const search = page.locator('.lx-searchbox input');
  await search.scrollIntoViewIfNeeded(); await search.fill('chronograph'); await page.waitForTimeout(700);
  report.checks[label+'-count-search'] = await count(page);
  report.checks[label+'-search-clear-visible'] = await page.locator('.lx-search-clear').count();
  if (w < 600) {
    report.checks[label+'-apply-label'] = await page.evaluate(() =>
      document.querySelector('.lx-filters-foot .lx-btn.gold')?.innerText);
    await page.screenshot({ path: path.join(OUT, `filter-${label}-search.png`) });
  }
  // clear all restores
  await page.locator('.lx-filters-clear').click(); await page.waitForTimeout(700);
  report.checks[label+'-count-cleared'] = await count(page);
  report.checks[label+'-skip-final'] = await skipState(page);
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 1));
