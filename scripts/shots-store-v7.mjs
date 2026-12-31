// AUREVÉ V7 storefront QA (Worker B): home/compare/testimonials, shop
// filters, product FAQ/gallery/sticky, collections at 1440/390.
// Overflow, console, interactions. Screenshots -> aureve-screenshots-v7/store-*
import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import os from 'os';
const BASE = process.env.BASE || 'http://localhost:3127';
const OUT = path.join(os.homedir(), 'workspace/aureve-screenshots-v7');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const report = { consoleErrors: {}, overflow: {}, checks: {} };

async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = Math.floor(window.innerHeight * 0.8);
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 180));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 400));
  });
}
const overflow = (page) => page.evaluate(() =>
  document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const [label, width, height] of [['1440', 1440, 1000], ['390', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });

  // ── Home: hero + compare + testimonials ──
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(4500);
  await page.screenshot({ path: path.join(OUT, `store-home-hero-${label}.png`) });
  report.checks[`hero-${label}`] = await page.evaluate(() => {
    const img = document.querySelector('.ux-hero-watch img.active');
    const stage = document.querySelector('.ux-hero-stage');
    if (!img || !stage) return null;
    const i = img.getBoundingClientRect(); const s = stage.getBoundingClientRect();
    return {
      imgWithinStageX: i.left >= s.left - 2 && i.right <= s.right + 2,
      imgWithinViewport: i.left >= -1 && i.right <= window.innerWidth + 1,
      objectFit: getComputedStyle(img).objectFit,
      natural: [img.naturalWidth, img.naturalHeight],
      rendered: [Math.round(i.width), Math.round(i.height)],
    };
  });
  await scrollThrough(page);
  report.overflow[`home-${label}`] = await overflow(page);
  const compare = page.locator('#compare-showcase');
  report.checks[`compare-present-${label}`] = await compare.count();
  if (await compare.count()) {
    await compare.scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `store-home-compare-${label}.png`) });
    if (label === '1440') {
      const before = await page.locator('.compare-col h3').allTextContents();
      const select = page.locator('.compare-picker select').first();
      const values = await select.locator('option').evaluateAll((os) => os.map((o) => o.value));
      const current = await select.inputValue();
      const next = values.find((v) => v !== current && !before.length) || values[values.length - 1];
      await select.selectOption(next);
      await page.waitForTimeout(600);
      const after = await page.locator('.compare-col h3').allTextContents();
      report.checks['compare-pick-changes'] = { before, after, changed: before[0] !== after[0] };
      // add to tray, then verify tray state persists into shop
      await page.locator('.compare-actions button').first().click();
      await page.waitForTimeout(500);
      report.checks['compare-tray-local'] = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('aureve_compare') || '[]').map((x) => x.slug));
      await page.screenshot({ path: path.join(OUT, 'store-home-compare-picked-1440.png') });
    }
  }
  const reviews = page.locator('.reviews-section');
  if (await reviews.count()) {
    await reviews.scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `store-home-reviews-${label}.png`) });
    report.checks[`reviews-${label}`] = await reviews.evaluate((el) => ({
      cards: el.querySelectorAll('.review-card').length,
      empty: !!el.querySelector('.reviews-empty'),
      text: el.innerText.slice(0, 160),
    }));
  }
  report.checks[`removed-${label}`] = await page.evaluate(() => {
    const t = document.body.innerText;
    return {
      campaign: t.includes('THE CAMPAIGN'),
      timeComposed: t.includes('Time, Composed For You'),
      homepageNewsletter: !!document.querySelector('main form[action*="newsletter"], main .newsletter-section'),
      marquee: !!document.querySelector('.marquee'),
      craft: !!document.querySelector('.craft-section'),
    };
  });

  // ── Shop: filters ──
  await page.goto(BASE + '/shop', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(3000);
  await scrollThrough(page);
  report.overflow[`shop-${label}`] = await overflow(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  if (label === '390') {
    await page.locator('.lx-toolbar .lx-filters-btn').click();
    await page.waitForTimeout(700);
  }
  await page.screenshot({ path: path.join(OUT, `store-shop-${label}.png`) });
  report.checks[`shop-groups-${label}`] = await page.evaluate(() =>
    [...document.querySelectorAll('.lx-filter-toggle')].map((b) => ({
      title: b.innerText.trim(), expanded: b.getAttribute('aria-expanded'),
    })));
  if (label === '1440') {
    // expand Gender + Case Material, apply one of each, verify chips + count
    for (const title of ['Gender', 'Case Material']) {
      const btn = page.locator('.lx-filter-toggle', { hasText: title }).first();
      if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click();
      await page.waitForTimeout(300);
    }
    const countBefore = await page.locator('.lx-count').innerText();
    await page.locator('.lx-filter-group', { hasText: 'Gender' }).locator('.lx-filter-opt').first().click();
    await page.waitForTimeout(600);
    await page.locator('.lx-filter-group', { hasText: 'Case Material' }).locator('.lx-filter-opt').first().click();
    await page.waitForTimeout(600);
    report.checks['shop-filter-apply'] = {
      countBefore,
      countAfter: await page.locator('.lx-count').innerText(),
      chips: await page.locator('.lx-chip').allTextContents(),
      cards: await page.locator('.lx-product-cell').count(),
    };
    await page.screenshot({ path: path.join(OUT, 'store-shop-filtered-1440.png') });
    await page.locator('.lx-clear').click();
    await page.waitForTimeout(600);
    // load more
    const beforeCells = await page.locator('.lx-product-cell').count();
    const more = page.locator('.lx-loadmore button');
    if (await more.count()) { await more.click(); await page.waitForTimeout(900); }
    report.checks['shop-loadmore'] = { beforeCells, afterCells: await page.locator('.lx-product-cell').count() };
    // search focus retention while typing
    const search = page.locator('.lx-searchbox input');
    await search.click();
    await search.pressSequentially('emerald', { delay: 60 });
    await page.waitForTimeout(500);
    report.checks['shop-search'] = {
      value: await search.inputValue(),
      focused: await search.evaluate((el) => document.activeElement === el),
      count: await page.locator('.lx-count').innerText(),
    };
  }
  if (label === '390') {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    report.checks['shop-drawer-escape'] = await page.evaluate(() =>
      !document.querySelector('.lx-filters')?.classList.contains('open'));
  }

  // ── Product: gallery / info / FAQ / sticky ──
  const href = await page.locator('.lx-product-cell .pc-name').first().getAttribute('href').catch(() => null);
  const productUrl = href ? BASE + href : BASE + '/shop';
  await page.goto(productUrl, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(OUT, `store-product-${label}.png`) });
  report.checks[`product-${label}`] = await page.evaluate(() => ({
    url: location.pathname,
    chips: [...document.querySelectorAll('.lx-material-chip')].map((e) => e.innerText.trim()),
    attrGroups: [...document.querySelectorAll('.lx-variant-label')].map((e) => e.innerText.trim()),
    faqQuestions: [...document.querySelectorAll('.lx-faq summary')].map((e) => e.innerText.trim()),
    thumbs: document.querySelectorAll('.lx-thumbs button').length,
    has360: [...document.querySelectorAll('button')].some((b) => b.innerText.includes('360')),
    stickyHiddenInitially: !document.querySelector('.lx-sticky-buy')?.classList.contains('visible'),
  }));
  await scrollThrough(page);
  report.overflow[`product-${label}`] = await overflow(page);
  const faq = page.locator('.lx-faq');
  if (await faq.count()) {
    await faq.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT, `store-product-faq-${label}.png`) });
  }
  // sticky bar after scrolling past buy block; check bottom-nav clearance on mobile
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.55));
  await page.waitForTimeout(900);
  report.checks[`sticky-${label}`] = await page.evaluate(() => {
    const bar = document.querySelector('.lx-sticky-buy');
    const nav = document.querySelector('.bottom-nav');
    if (!bar) return null;
    const b = bar.getBoundingClientRect();
    const n = nav ? nav.getBoundingClientRect() : null;
    return {
      visible: bar.classList.contains('visible'),
      barBottom: Math.round(b.bottom), viewportH: window.innerHeight,
      navTop: n && n.height ? Math.round(n.top) : null,
      overlapsNav: !!(n && n.height && b.bottom > n.top + 1 && b.top < n.bottom),
    };
  });
  await page.screenshot({ path: path.join(OUT, `store-product-sticky-${label}.png`) });
  if (label === '1440') {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(600);
    const main = page.locator('.lx-pd-main');
    if (await main.count()) {
      await main.click({ position: { x: 200, y: 200 } });
      await page.waitForTimeout(600);
      report.checks['gallery-zoom'] = await main.evaluate((el) => el.classList.contains('zoom'));
      await page.locator('.lx-pd-tool.fs').click();
      await page.waitForTimeout(700);
      report.checks['gallery-lightbox'] = await page.locator('.lx-lightbox').count();
      await page.screenshot({ path: path.join(OUT, 'store-product-lightbox-1440.png') });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
    }
  }

  // ── Collections ──
  await page.goto(BASE + '/collections', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(2800);
  await page.screenshot({ path: path.join(OUT, `store-collections-${label}.png`) });
  await scrollThrough(page);
  report.overflow[`collections-${label}`] = await overflow(page);
  const firstCol = await page.locator('.collection-card').first().getAttribute('href').catch(() => null);
  if (firstCol) {
    await page.goto(BASE + firstCol, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForTimeout(2800);
    await page.screenshot({ path: path.join(OUT, `store-collection-detail-${label}.png`) });
    report.overflow[`collection-detail-${label}`] = await overflow(page);
    report.checks[`collection-${label}`] = await page.evaluate(() => ({
      h1: document.querySelector('.lx-hero-img h1')?.innerText,
      meta: [...document.querySelectorAll('.lx-hero-meta div')].map((e) => e.innerText.replace(/\n/g, ' ')),
      movements: document.querySelector('.lx-collection-movements')?.innerText || null,
    }));
  }

  report.consoleErrors[label] = [...new Set(errors)];
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
