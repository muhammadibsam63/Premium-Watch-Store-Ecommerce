// AUREVÉ V6 QA (Workstream C): homepage showcase grids + hero + sections
// at 1440/768/390, overflow, horizontal-rail absence, removed sections,
// button hover overlap, console. Screenshots -> ~/workspace/aureve-screenshots-v6/home-*.png
import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import os from 'os';
const BASE = process.env.BASE || 'http://localhost:3116';
const OUT = path.join(os.homedir(), 'workspace/aureve-screenshots-v6');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const report = { consoleErrors: [], overflow: {}, rails: {}, removed: {}, hover: {}, grids: {} };

async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = Math.floor(window.innerHeight * 0.75);
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 260));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 500));
  });
}

for (const [label, width, height] of [['1440', 1440, 1000], ['768', 768, 1024], ['390', 390, 844], ['360', 360, 780]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4200);
  await page.screenshot({ path: path.join(OUT, `home-hero-${label}.png`) });

  if (label === '1440') {
    const boxes = () => page.evaluate(() => [...document.querySelectorAll('.ux-hero-ctas .magnetic')]
      .map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
    const rest = await boxes();
    if (rest.length >= 2) {
      await page.mouse.move(rest[0].r - 4, (rest[0].t + rest[0].b) / 2, { steps: 12 });
      await page.waitForTimeout(900);
      const hov1 = await boxes();
      await page.mouse.move(rest[1].l + 4, (rest[1].t + rest[1].b) / 2, { steps: 12 });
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
    }
    await page.mouse.move(20, 20);
  }

  await scrollThrough(page);
  report.overflow[`home-${label}`] = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  report.removed[label] = await page.evaluate(() => {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    return {
      composedForYou: t.includes('Time, Composed For You'),
      campaign: t.includes('THE CAMPAIGN'),
      homepageNewsletter: !!document.querySelector('main .newsletter-section, main .newsletter'),
      footerNewsletter: !!document.querySelector('footer .news-form'),
      newArrivalsHeading: t.includes('NEW ARRIVALS'),
      newArrivalsLead: t.includes('Discover the latest expressions of timeless craftsmanship.'),
      viewAll: t.includes('VIEW ALL'),
      heroSignature: t.includes('TIME IS YOUR SIGNATURE'),
    };
  });
  report.rails[label] = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('main *')) {
      const s = getComputedStyle(el);
      if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 4 && el.querySelector('.product-card')) {
        out.push(`${el.className} sw=${el.scrollWidth} cw=${el.clientWidth}`);
      }
    }
    return out;
  });
  report.grids[label] = await page.evaluate(() => {
    const out = {};
    for (const g of document.querySelectorAll('.showcase-grid')) {
      const cols = getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length;
      out[g.className.replace('showcase-grid ', '')] = {
        cols, cells: g.children.length,
        scrollOverflow: g.scrollWidth - g.clientWidth,
      };
    }
    return out;
  });

  await page.addStyleTag({ content: '.nav-wrap,.bottom-nav,.composing-promo,.skip-link,.back-top,.announce{display:none!important}' });
  const shots = [
    ['.sig-collections', 'collections'],
    ['.showcase-editorial', 'featured'],
    ['.signature-section', 'signature-emerald'],
    ['.showcase-signature', 'signature-watches'],
    ['.showcase-automatic', 'automatic'],
    ['.showcase-arrivals', 'new-arrivals'],
    ['.chrono-section', 'chronograph'],
    ['.limited-wrap', 'limited'],
    ['footer.footer', 'footer'],
  ];
  for (const [sel, name] of shots) {
    const loc = page.locator(sel).first();
    if (await loc.count()) {
      await loc.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(650);
      await loc.screenshot({ path: path.join(OUT, `home-${name}-${label}.png`) }).catch((e) => console.log('shot fail', name, label, String(e).slice(0, 100)));
    } else console.log('missing section', sel, label);
  }

  if (label === '390' || label === '360') {
    await page.evaluate(() => document.querySelectorAll('style').forEach((st) => { if (st.textContent.includes('.composing-promo')) st.remove(); }));
    await page.goto(BASE + '/shop', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3200);
    await scrollThrough(page);
    report.overflow[`shop-${label}`] = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const grid = page.locator('.lx-product-grid').first();
    if (await grid.count()) {
      await grid.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(600);
      await page.screenshot({ path: path.join(OUT, `home-shop-grid-${label}.png`) });
    }
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3200);
    await scrollThrough(page);
    const foot = page.locator('footer.footer').first();
    await foot.scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, `home-footer-viewport-${label}.png`) });
  }

  if (label === '1440') {
    // client nav away/back (GSAP cleanup, no pinning crash)
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    await page.locator('a[href="/shop"]').first().click().catch(() => {});
    await page.waitForTimeout(2400);
    await page.goBack().catch(() => {});
    await page.waitForTimeout(2400);
    report.overflow['home-back-1440'] = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
  }
  const real = [...new Set(errors)].filter((e) => !/favicon/.test(e));
  if (real.length) report.consoleErrors.push(`${label}: ${real.slice(0, 3).join(' | ')}`);
  await ctx.close();
  console.log('done', label);
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
