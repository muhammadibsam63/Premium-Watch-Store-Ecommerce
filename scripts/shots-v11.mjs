// V11 QA: compact footer, card actions, mobile sticky, mega menu, skip link, overflow audit
import { chromium } from 'playwright-core';
import fs from 'fs'; import path from 'path'; import os from 'os';
const BASE = process.env.BASE || 'http://localhost:3100';
const OUT = path.join(os.homedir(), 'workspace/aureve-screenshots-v11');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const report = { consoleErrors: [], checks: {} };
const audit = async (page, label) => page.evaluate((label) => {
  const vw = innerWidth;
  const bad = [];
  document.querySelectorAll('button,a,input,select,.btn,.lx-btn').forEach((el) => {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.width === 0) return;
    if ((r.right > vw + 1 || r.left < -1) && r.bottom > 0 && r.top < innerHeight) {
      // ignore off-canvas drawers / transformed hidden bars
      if (el.closest('.mobile-drawer,.drawer,.lx-filters:not(.open),.lx-sticky-buy:not(.visible),.mega:not(.open)')) return;
      bad.push(`${el.tagName}.${el.className} "${(el.innerText||'').trim().slice(0,28)}" L${Math.round(r.left)} R${Math.round(r.right)}`);
    }
  });
  return { label, vw, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, clipped: bad.slice(0, 8) };
}, label);

for (const [label, w, h] of [['1440',1440,1000],['1920',1920,1080],['390',390,844],['360',360,800]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  page.on('pageerror', e => report.consoleErrors.push(label+' PAGEERROR '+String(e).slice(0,160)));
  page.on('console', m => { if (m.type()==='error') report.consoleErrors.push(label+' '+m.text().slice(0,160)); });

  await page.goto(BASE+'/', { waitUntil:'domcontentloaded', timeout:60000 });
  await page.waitForTimeout(3200);
  report.checks[label+'-home-audit'] = await audit(page,'home');
  const foot = await page.evaluate(() => {
    const f=document.querySelector('.footer'), g=document.querySelector('.footer-grid');
    const legal=document.querySelector('.footer-legal')?.getBoundingClientRect();
    const cols=[...g.children].map(c=>Math.round(c.getBoundingClientRect().height));
    return { footerH:Math.round(f.getBoundingClientRect().height), gridH:Math.round(g.getBoundingClientRect().height),
      colHeights:cols, legalRight:legal?Math.round(legal.right):null, vw:innerWidth };
  });
  report.checks[label+'-footer'] = foot;
  await page.evaluate(() => { const f=document.querySelector('.footer'); window.scrollTo({top: f.offsetTop - 40, behavior:'instant'}); });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: path.join(OUT, `footer-${label}.png`) });
  if (label==='390') { await page.screenshot({ path: path.join(OUT,'home-mobile-390.png') }); }

  // mega menu desktop
  if (label==='1440') {
    await page.evaluate(() => window.scrollTo(0,0));
    await page.waitForTimeout(600);
    const skip = await page.evaluate(() => { const s=document.querySelector('.skip-link'); const r=s.getBoundingClientRect(); return {w:Math.round(r.width),h:Math.round(r.height)}; });
    report.checks['skip-link-hidden'] = skip;
    await page.hover('.nav-links button:has-text("Shop")');
    await page.waitForTimeout(900);
    report.checks['mega-shop'] = await page.evaluate(() => {
      const m=document.querySelector('.mega'); const r=m.getBoundingClientRect();
      const feat=document.querySelector('.mega-feature')?.getBoundingClientRect();
      return { open:m.classList.contains('open'), w:Math.round(r.width), h:Math.round(r.height),
        left:Math.round(r.left), right:Math.round(r.right), top:Math.round(r.top), vw:innerWidth, vh:innerHeight,
        feature: feat?{w:Math.round(feat.width),h:Math.round(feat.height)}:null,
        bg:getComputedStyle(m).backgroundColor };
    });
    await page.screenshot({ path: path.join(OUT,'mega-shop-1440.png') });
    await page.hover('.nav-links button:has-text("Collections")');
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT,'mega-collections-1440.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    report.checks['mega-escape-closed'] = await page.evaluate(() => !document.querySelector('.mega').classList.contains('open'));
  }

  // shop cards
  await page.goto(BASE+'/shop', { waitUntil:'domcontentloaded', timeout:60000 });
  await page.waitForSelector('.lx-product-grid .product-card', { timeout: 30000 });
  await page.waitForTimeout(2500);
  report.checks[label+'-shop-audit'] = await audit(page,'shop');
  report.checks[label+'-card'] = await page.evaluate(() => {
    const cards=[...document.querySelectorAll('.lx-product-grid .product-card')].slice(0,12);
    let worst=0, clipped=[];
    for (const c of cards) {
      const cr=c.getBoundingClientRect();
      c.querySelectorAll('.pc-quick .btn').forEach(b=>{
        const r=b.getBoundingClientRect(); if(!r.width) return;
        if (r.right>cr.right+1||r.left<cr.left-1) clipped.push(b.innerText.trim()+' outside card');
        if (b.scrollWidth>b.clientWidth+1) clipped.push(b.innerText.trim()+' text '+b.scrollWidth+'>'+b.clientWidth);
        worst=Math.max(worst, b.scrollWidth-b.clientWidth);
      });
    }
    return { cardW: cards[0]?Math.round(cards[0].getBoundingClientRect().width):null, clipped, worstTextOverflow:worst };
  });
  if (label==='1440'||label==='1920') {
    const first = page.locator('.lx-product-grid .product-card').first();
    await first.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
    await first.hover(); await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `shop-card-hover-${label}.png`) });
  }
  if (label==='390') {
    await page.evaluate(()=>document.querySelector('.lx-toolbar')?.scrollIntoView());
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT,'shop-390.png') });
  }

  // product sticky
  const slug = await page.evaluate(() => document.querySelector('.lx-product-grid .pc-name')?.getAttribute('href'));
  await page.goto(BASE+slug, { waitUntil:'domcontentloaded', timeout:60000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight*0.55));
  await page.waitForTimeout(1300);
  report.checks[label+'-sticky'] = await page.evaluate(() => {
    const bar=document.querySelector('.lx-sticky-buy'); const r=bar.getBoundingClientRect();
    const name=bar.querySelector('.name'); const nr=name.getBoundingClientRect();
    const btns=[...bar.querySelectorAll('.lx-btn')].map(b=>{const x=b.getBoundingClientRect();return{t:b.innerText.trim(),left:Math.round(x.left),right:Math.round(x.right)}});
    const nav=document.querySelector('.bottom-nav')?.getBoundingClientRect();
    return { visible:bar.classList.contains('visible'), barBottom:Math.round(r.bottom), barH:Math.round(r.height),
      nameLeft:Math.round(nr.left), nameRight:Math.round(nr.right), name:name.innerText,
      price:bar.querySelector('.price').innerText.replace(/\s+/g,' '), btns, vw:innerWidth, vh:innerHeight,
      navTop:nav&&nav.height?Math.round(nav.top):null,
      overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth };
  });
  report.checks[label+'-product-audit'] = await audit(page,'product');
  if (label==='390'||label==='360') await page.screenshot({ path: path.join(OUT, `product-sticky-${label}.png`) });
  await ctx.close();
}

// extra mobile routes audit
for (const route of ['/cart','/account','/collections','/journal','/build-your-watch','/wishlist','/checkout']) {
  const ctx = await browser.newContext({ viewport:{width:390,height:844} });
  const page = await ctx.newPage();
  page.on('pageerror', e => report.consoleErrors.push(route+' '+String(e).slice(0,120)));
  await page.goto(BASE+route, { waitUntil:'domcontentloaded', timeout:60000 }).catch(()=>{});
  await page.waitForTimeout(2600);
  report.checks['390'+route] = await audit(page, route);
  await ctx.close();
}
await browser.close();
fs.writeFileSync('scripts/v11-report.json', JSON.stringify(report, null, 2)); console.log('done');
