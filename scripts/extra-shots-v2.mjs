import { chromium } from 'playwright-core';
import fs from 'fs'; import os from 'os'; import path from 'path';
const BASE='http://localhost:3100'; const OUT=path.join(os.homedir(),'workspace/aureve-screenshots-v2');
const exe=path.join(os.homedir(),'.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox']});
const errors=[];
// footer + home mid sections 1440
let ctx=await browser.newContext({viewport:{width:1440,height:1000}}); let page=await ctx.newPage();
page.on('pageerror',e=>errors.push(String(e)));
await page.goto(BASE+'/',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2600);
await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight*0.32)); await page.waitForTimeout(1400);
await page.screenshot({path:OUT+'/home-collections-1440.png'});
await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight)); await page.waitForTimeout(1600);
await page.screenshot({path:OUT+'/footer-1440.png'});
console.log('footer overflow', await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth));
await ctx.close();
// signup fake email error + real signup -> verify -> account
ctx=await browser.newContext({viewport:{width:1440,height:1000}}); page=await ctx.newPage();
page.on('pageerror',e=>errors.push(String(e)));
await page.goto(BASE+'/signup',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2000);
const fill=async(email)=>{ const inputs=await page.$$('form input'); for(const i of inputs){const t=await i.getAttribute('type'); const ph=(await i.getAttribute('placeholder'))||'';
 if(t==='email')await i.fill(email); else if(t==='password')await i.fill('ShotPass123'); else if(t==='tel'||/phone/i.test(ph))await i.fill('03001234567'); else if(t==='checkbox')await i.check().catch(()=>{}); else if(t==='text'||!t)await i.fill('Shot Tester').catch(()=>{});}};
await fill('test@mailinator.com');
await page.click('.authx-submit'); await page.waitForTimeout(2500);
await page.screenshot({path:OUT+'/signup-fake-email-1440.png'});
console.log('fake signup url', page.url(), 'body:', (await page.textContent('body')).match(/temporary[^.]*/i)?.[0]||'no-msg');
await page.goto(BASE+'/signup',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2000);
const email=`muhammadibsam63+shot${Date.now()}@gmail.com`;
await fill(email); await page.click('.authx-submit'); await page.waitForTimeout(3000);
console.log('real signup url', page.url());
await page.screenshot({path:OUT+'/verify-1440.png'});
// read code from capture
const lines=fs.readFileSync('/tmp/aureve-mail.jsonl','utf8').trim().split('\n').map(l=>JSON.parse(l));
const mail=[...lines].reverse().find(m=>m.to===email);
const code=(mail.body||mail.text||mail.html||'').match(/\b(\d{6})\b/)?.[1];
console.log('code captured', !!code);
if(code){ await page.keyboard.type(code); await page.waitForTimeout(3000); }
console.log('after verify url', page.url());
await page.goto(BASE+'/account',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(3000);
await page.screenshot({path:OUT+'/account-1440.png'});
console.log('account overflow', await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth));
await ctx.close();
// mobile footer + verify 390 (verify page anonymous)
ctx=await browser.newContext({viewport:{width:390,height:844}}); page=await ctx.newPage();
await page.goto(BASE+'/',{waitUntil:'domcontentloaded'}); await page.waitForTimeout(2400);
await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight)); await page.waitForTimeout(1400);
await page.screenshot({path:OUT+'/footer-390.png'});
console.log('mobile overflow', await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth));
await ctx.close();
await browser.close();
console.log('errors', errors.length?errors.join('|'):'none');
