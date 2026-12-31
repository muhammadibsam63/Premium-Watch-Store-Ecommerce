import { chromium } from 'playwright-core';
import os from 'os'; import path from 'path';
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');
const b = await chromium.launch({ executablePath: exe, args:['--no-sandbox'] });
for (const w of [390,360]) {
  const ctx = await b.newContext({ viewport:{width:w,height:844} });
  const p = await ctx.newPage();
  for (const r of ['login','verify-email']) {
    await p.goto('http://localhost:3100/'+r,{waitUntil:'domcontentloaded'});
    await p.waitForTimeout(2000);
    console.log(w,r,await p.evaluate(()=>{const br=document.querySelector('.authx-brand')?.getBoundingClientRect();
      return {brandRight:br?Math.round(br.right):null,vw:innerWidth,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}}));
    if(w===390) await p.screenshot({path:`${os.homedir()}/workspace/aureve-screenshots-v12/${r}-390.png`});
  }
  await ctx.close();
}
await b.close();
