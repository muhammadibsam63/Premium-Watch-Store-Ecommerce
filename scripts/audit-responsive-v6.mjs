// Responsive audit: overflow, horizontal scrollers, tiny targets, console.
import { chromium } from 'playwright-core';
import path from 'path'; import os from 'os';
const BASE = process.env.BASE || 'http://localhost:3116';
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const ROUTES = ['/', '/shop', '/collections', '/build-your-watch', '/search', '/wishlist', '/cart', '/checkout', '/login', '/signup', '/verify-email', '/account', '/journal', '/about'];
const WIDTHS = [360, 375, 390, 430, 768, 1024, 1440];
// discover a product slug
let productPath = null;
try {
  const r = await fetch(BASE + '/api/products'); const d = await r.json();
  if (d.products?.[0]?.slug) productPath = '/product/' + d.products[0].slug;
} catch {}
if (productPath) ROUTES.splice(2, 0, productPath);
console.log('productPath', productPath);
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 1000 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url().slice(0, 120)}`); });
  for (const route of ROUTES) {
    if (only && !only.includes(route)) continue;
    errors.length = 0;
    try {
      await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForTimeout(route === '/' ? 2600 : 1400);
      const m = await page.evaluate(() => {
        const de = document.documentElement;
        const overflow = de.scrollWidth - de.clientWidth;
        // elements extending beyond viewport (visible, not inside overflow-hidden ancestor)
        const bad = [];
        for (const el of document.querySelectorAll('body *')) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          if (r.right > de.clientWidth + 1.5 || r.left < -1.5) {
            let p = el.parentElement, clipped = false;
            while (p && p !== document.body) {
              const s = getComputedStyle(p);
              if (/(hidden|clip|auto|scroll)/.test(s.overflowX)) { clipped = true; break; }
              p = p.parentElement;
            }
            if (!clipped) bad.push(`${el.tagName.toLowerCase()}.${(el.className.baseVal ?? el.className ?? '').toString().split(' ').slice(0,2).join('.')} [${Math.round(r.left)},${Math.round(r.right)}]`);
            if (bad.length >= 6) break;
          }
        }
        // horizontal scroll containers with product cards
        const rails = [];
        for (const el of document.querySelectorAll('body *')) {
          const s = getComputedStyle(el);
          if (/(auto|scroll)/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 4 && el.querySelector('.product-card')) {
            rails.push(`${(el.className.baseVal ?? el.className ?? '').toString()} sw=${el.scrollWidth} cw=${el.clientWidth}`);
          }
        }
        // tiny interactive targets (<36px either dim, visible, in main/footer/header)
        const tiny = [];
        for (const el of document.querySelectorAll('a,button,input,select,[role="button"]')) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height || r.bottom < 0) continue;
          const s = getComputedStyle(el);
          if (s.visibility === 'hidden' || s.opacity === '0' || s.display === 'none') continue;
          if (el.closest('.sr-only,.skip-link')) continue;
          if (r.height < 36 || r.width < 24) {
            tiny.push(`${el.tagName.toLowerCase()}.${(el.className.baseVal ?? el.className ?? '').toString().split(' ')[0]} "${(el.innerText||el.getAttribute('aria-label')||'').trim().slice(0,24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
          }
          if (tiny.length >= 8) break;
        }
        return { overflow, bad, rails, tiny, title: document.title.slice(0, 40) };
      });
      const real = [...new Set(errors)].filter((e) => !/favicon/.test(e));
      console.log(`${width} ${route} overflow=${m.overflow}${m.rails.length ? ' RAILS:' + m.rails.join(';') : ''}${m.bad.length ? ' OUT:' + m.bad.join(' | ') : ''}${m.tiny.length ? ' TINY:' + m.tiny.join(' | ') : ''}${real.length ? ' ERR:' + real.slice(0,2).join(' | ') : ''}`);
    } catch (e) { console.log(`${width} ${route} FAILED ${String(e).slice(0, 140)}`); }
  }
  await ctx.close();
}
await browser.close();
