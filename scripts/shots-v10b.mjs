// V10b: no public footer/header on auth+admin (incl. client-side nav), footer clean end
import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import os from 'os';
const BASE = process.env.BASE || 'http://localhost:3100';
const OUT = path.join(os.homedir(), 'workspace/aureve-screenshots-v10');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const report = { consoleErrors: [], routes: {} };
// local admin creds from .env.local (never printed)
const env = Object.fromEntries(fs.readFileSync(path.join(process.cwd(), '.env.local'), 'utf8')
  .split('\n').filter((l) => l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));

for (const [label, width, height] of [['1440', 1440, 1000], ['390', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.consoleErrors.push(label + ' ' + String(e).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(label + ' ' + m.text().slice(0, 160)); });
  const chrome = () => page.evaluate(() => ({
    footer: !!document.querySelector('.footer'),
    header: !!document.querySelector('header'),
    giant: !!document.querySelector('.footer-giant'),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    path: location.pathname,
  }));

  for (const [name, route] of [['login', '/login'], ['signup', '/signup'], ['verify-email', '/verify-email'], ['admin-login', '/admin/login']]) {
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2600);
    report.routes[`${name}-${label}`] = await chrome();
    await page.screenshot({ path: path.join(OUT, `${name}-${label}.png`) });
  }

  // client-side navigation: home (footer present) -> login (must vanish) -> home (must return)
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3200);
  const homeBefore = await chrome();
  await page.evaluate(() => { const a = [...document.querySelectorAll('a')].find((x) => (x.getAttribute('href')||'').startsWith('/login') && x.offsetParent); a?.click(); });
  await page.waitForTimeout(2200);
  const afterClientNav = await chrome();
  await page.evaluate(() => history.back());
  await page.waitForTimeout(2200);
  const backHome = await chrome();
  report.routes[`client-nav-${label}`] = { homeBefore, afterClientNav, backHome };

  // admin dashboard (login via API with local env creds)
  const res = await ctx.request.post(BASE + '/api/auth/login', { data: { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD } });
  report.routes[`admin-login-api-${label}`] = res.status();
  await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3200);
  report.routes[`admin-dashboard-${label}`] = await chrome();
  await page.screenshot({ path: path.join(OUT, `admin-dashboard-${label}.png`) });
  await ctx.close();

  // footer clean end (fresh context, slow scroll so reveals complete, close promo)
  const ctx2 = await browser.newContext({ viewport: { width, height } });
  const p2 = await ctx2.newPage();
  p2.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(label + ' footer ' + m.text().slice(0, 160)); });
  await p2.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p2.waitForTimeout(3200);
  await p2.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += Math.floor(innerHeight * 0.6)) {
      scrollTo(0, y); await new Promise((r) => setTimeout(r, 240));
    }
    scrollTo(0, document.body.scrollHeight);
  });
  await p2.waitForTimeout(1600);
  await p2.evaluate(() => { document.querySelectorAll('button').forEach((b) => { if (/close/i.test(b.getAttribute('aria-label') || '')) b.click(); }); });
  await p2.waitForTimeout(500);
  report.routes[`footer-end-${label}`] = await p2.evaluate(() => {
    const legal = document.querySelector('.footer-legal')?.getBoundingClientRect();
    const bottom = document.querySelector('.footer-bottom')?.getBoundingClientRect();
    return { legalRight: legal && Math.round(legal.right), viewport: innerWidth,
      bottomVisible: !!bottom && bottom.bottom <= innerHeight + 2,
      giant: !!document.querySelector('.footer-giant'),
      statement: !!document.querySelector('.footer-statement'),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  await p2.screenshot({ path: path.join(OUT, `footer-${label}.png`) });
  await ctx2.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
