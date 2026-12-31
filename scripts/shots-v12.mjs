// V12 QA: mobile footer, bigger product images, mobile auth, house chapter, collections
import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import os from 'os';
const BASE = process.env.BASE || 'http://localhost:3100';
const OUT = path.join(os.homedir(), 'workspace/aureve-screenshots-v12');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const report = { consoleErrors: [], checks: {} };
const audit = async (page, label) => page.evaluate((label) => {
  const vw = innerWidth; const bad = [];
  document.querySelectorAll('button,a,input,select,.btn').forEach((el) => {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.width === 0) return;
    if ((r.right > vw + 1 || r.left < -1) && r.bottom > 0 && r.top < innerHeight) {
      if (el.closest('.mobile-drawer,.drawer,.lx-filters:not(.open),.lx-sticky-buy:not(.visible),.mega:not(.open)')) return;
      bad.push(`${el.tagName}.${String(el.className).slice(0,40)} "${(el.innerText||el.placeholder||'').trim().slice(0,24)}" L${Math.round(r.left)} R${Math.round(r.right)}`);
    }
  });
  return { label, vw, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, clipped: bad.slice(0, 8) };
}, label);

for (const [label, w, h] of [['390',390,844],['360',360,800],['1440',1440,1000]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  page.on('pageerror', e => report.consoleErrors.push(label+' PAGEERROR '+String(e).slice(0,160)));
  page.on('console', m => { if (m.type()==='error') report.consoleErrors.push(label+' '+m.text().slice(0,160)); });

  await page.goto(BASE+'/', { waitUntil:'domcontentloaded', timeout:60000 });
  await page.waitForTimeout(3400);
  report.checks[label+'-home-audit'] = await audit(page,'home');
  // house chapter
  await page.evaluate(() => document.querySelector('.house-chapter')?.scrollIntoView({behavior:'instant',block:'start'}));
  await page.waitForTimeout(1600);
  await page.screenshot({ path: path.join(OUT, `house-${label}.png`) });
  // collections section
  await page.evaluate(() => document.querySelector('.sig-collections')?.scrollIntoView({behavior:'instant',block:'start'}));
  await page.waitForTimeout(1800);
  report.checks[label+'-sig-images'] = await page.evaluate(() =>
    [...document.querySelectorAll('.sig-card')].map(c => ({
      name: c.querySelector('h3')?.innerText, src: c.querySelector('img')?.getAttribute('src'),
      h: Math.round(c.getBoundingClientRect().height) })));
  await page.screenshot({ path: path.join(OUT, `collections-home-${label}.png`) });
  // footer
  await page.evaluate(() => { const f=document.querySelector('.footer'); window.scrollTo({top: f.offsetTop - 30, behavior:'instant'}); });
  await page.waitForTimeout(1600);
  report.checks[label+'-footer'] = await page.evaluate(() => {
    const f=document.querySelector('.footer');
    const field=document.querySelector('.footer .news-field')?.getBoundingClientRect();
    const input=document.querySelector('.footer .news-field .input');
    const btn=document.querySelector('.footer .news-form .btn')?.getBoundingClientRect();
    return { footerH:Math.round(f.getBoundingClientRect().height),
      fieldW:field?Math.round(field.width):null, fieldH:field?Math.round(field.height):null,
      placeholder:input?.placeholder, btnW:btn?Math.round(btn.width):null,
      backTop:getComputedStyle(document.querySelector('.footer .back-top')||document.body).display };
  });
  await page.screenshot({ path: path.join(OUT, `footer-${label}.png`) });
  await page.evaluate(() => window.scrollTo({top: document.body.scrollHeight, behavior:'instant'}));
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, `footer-bottom-${label}.png`) });

  // shop
  await page.goto(BASE+'/shop', { waitUntil:'domcontentloaded', timeout:60000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => document.querySelector('.lx-product-grid')?.scrollIntoView({behavior:'instant',block:'start'}));
  await page.waitForTimeout(1500);
  report.checks[label+'-shop-audit'] = await audit(page,'shop');
  report.checks[label+'-shop-card'] = await page.evaluate(() => {
    const card=document.querySelector('.lx-product-grid .product-card');
    const media=card?.querySelector('.pc-media')?.getBoundingClientRect();
    const cr=card?.getBoundingClientRect();
    return { cardW:cr?Math.round(cr.width):null, cardH:cr?Math.round(cr.height):null,
      mediaH:media?Math.round(media.height):null,
      mediaPct:cr&&media?Math.round(media.height/cr.height*100):null };
  });
  await page.screenshot({ path: path.join(OUT, `shop-${label}.png`) });

  // collections page
  await page.goto(BASE+'/collections', { waitUntil:'domcontentloaded', timeout:60000 });
  await page.waitForTimeout(2800);
  await page.evaluate(() => document.querySelector('.fc-col-grid')?.scrollIntoView({behavior:'instant',block:'start'}));
  await page.waitForTimeout(1500);
  report.checks[label+'-collections-images'] = await page.evaluate(() =>
    [...document.querySelectorAll('.collection-card')].map(c => ({
      name: c.querySelector('h3')?.innerText, src: c.querySelector('img')?.getAttribute('src') })));
  await page.screenshot({ path: path.join(OUT, `collections-${label}.png`) });

  // auth
  for (const [route,name] of [['/login','login'],['/signup','signup'],['/verify-email','verify'],['/forgot-password','forgot']]) {
    await page.goto(BASE+route, { waitUntil:'domcontentloaded', timeout:60000 });
    await page.waitForTimeout(2200);
    if (label!=='1440' || name==='login') await page.screenshot({ path: path.join(OUT, `${name}-${label}.png`) });
    if (name==='signup') report.checks[label+'-signup-placeholders'] = await page.evaluate(() =>
      [...document.querySelectorAll('.authx input')].map(i => i.placeholder).filter(Boolean));
    report.checks[label+'-'+name+'-audit'] = await audit(page,name);
    report.checks[label+'-'+name+'-footer'] = await page.evaluate(() => !!document.querySelector('.footer'));
  }
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 2));
