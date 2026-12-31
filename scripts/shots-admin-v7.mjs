import { chromium } from 'playwright-core';
import os from 'os'; import path from 'path'; import fs from 'fs';
const BASE='http://localhost:3229';
const OUT=path.join(os.homedir(),'workspace/aureve-screenshots-v7');
const exe=path.join(os.homedir(),'.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const browser=await chromium.launch({executablePath:exe,args:['--no-sandbox']});
let errors=0;
async function shot(page,name){await page.waitForTimeout(1400);const ov=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);await page.screenshot({path:path.join(OUT,name)});console.log(name,'overflow',ov);}
for(const [w,h,tag] of [[1440,1000,'1440'],[390,844,'390']]){
  const ctx=await browser.newContext({viewport:{width:w,height:h}});
  const page=await ctx.newPage();
  page.on('console',m=>{if(m.type()==='error'){errors++;console.log('CONSOLE',m.text().slice(0,160));}});
  page.on('pageerror',e=>{errors++;console.log('PAGEERROR',String(e).slice(0,160));});
  // login via API to get cookie
  const res=await ctx.request.post(BASE+'/api/auth/login',{data:{email:'adm-super@example.com',password:'TestAdmin123!'}});
  console.log(tag,'login',res.status());
  await page.goto(BASE+'/admin',{waitUntil:'networkidle'}); await shot(page,`admin-dashboard-${tag}.png`);
  await page.goto(BASE+'/admin/users',{waitUntil:'networkidle'}); await shot(page,`admin-users-${tag}.png`);
  const firstUser=await page.evaluate(async()=>{const r=await fetch('/api/admin/users?page=1&pageSize=1');const d=await r.json();return d.rows?.[0]?._id;});
  console.log(tag,'firstUser',firstUser);
  if(firstUser){await page.goto(BASE+'/admin/users/'+firstUser,{waitUntil:'networkidle'});await shot(page,`admin-user-detail-${tag}.png`);}
  await page.goto(BASE+'/admin/customer-activity',{waitUntil:'networkidle'}); await shot(page,`admin-activity-${tag}.png`);
  await page.goto(BASE+'/admin/products',{waitUntil:'networkidle'}); await shot(page,`admin-products-table-${tag}.png`);
  const gridBtn=page.getByRole('button',{name:/grid/i}).first();
  if(await gridBtn.count()){await gridBtn.click();await shot(page,`admin-products-grid-${tag}.png`);}
  const firstProd=await page.evaluate(async()=>{const r=await fetch('/api/admin/products?page=1&pageSize=1');const d=await r.json();return d.rows?.[0]?._id||d.products?.[0]?._id||d.items?.[0]?._id;});
  if(firstProd){await page.goto(BASE+'/admin/products/'+firstProd,{waitUntil:'networkidle'});await shot(page,`admin-product-editor-${tag}.png`);}
  await page.goto(BASE+'/admin/refunds',{waitUntil:'networkidle'}); await shot(page,'admin-refunds-'+tag+'.png'); await page.goto(BASE+'/admin/hero-slides',{waitUntil:'networkidle'}); await shot(page,'admin-hero-slides-'+tag+'.png'); await page.goto(BASE+'/admin/testimonials',{waitUntil:'networkidle'}); await shot(page,'admin-testimonials-'+tag+'.png'); await page.goto(BASE+'/admin/wishlists',{waitUntil:'networkidle'}); await shot(page,'admin-wishlists-'+tag+'.png'); await ctx.close();
}
await browser.close();
console.log('console/page errors',errors);
