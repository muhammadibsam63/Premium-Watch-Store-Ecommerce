// Account dashboard screenshots (§12): overview / orders / watch-studio /
// settings at 1440 + 390, with a real signed-in customer who has an order,
// a saved configuration and settings. Requires dev server with
// EMAIL_TEST_CAPTURE_FILE set on an ephemeral/test DB.
// Usage: BASE=http://localhost:3219 CAPTURE=/tmp/aureve-acct-mail.jsonl node scripts/shots-account.mjs
import { chromium } from 'playwright-core';
import fs from 'fs';
import path from 'path';
import os from 'os';

const BASE = process.env.BASE || 'http://localhost:3219';
const CAPTURE = process.env.CAPTURE || '/tmp/aureve-acct-mail.jsonl';
const OUT = process.env.OUT || path.join(os.homedir(), 'workspace/aureve-screenshots-v3');
fs.mkdirSync(OUT, { recursive: true });
const exe = path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell');

let cookie = '';
async function call(p, opts = {}) {
  const res = await fetch(BASE + p, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(opts.headers || {}) },
  });
  const set = res.headers.get('set-cookie');
  if (set && set.includes('aureve_session=')) cookie = set.split(';')[0];
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
const stamp = Date.now();
const email = `acct-shot-${stamp}@example.com`;
const guest = { 'x-guest-id': 'acct-shot-' + stamp };

let r = await call('/api/auth/signup', {
  method: 'POST', headers: guest,
  body: JSON.stringify({ name: 'Ayesha Khan', email, phone: '03001234567', password: 'AcctPass123' }),
});
if (r.status !== 200) { console.error('signup failed', r.status, r.body); process.exit(1); }
const mails = fs.readFileSync(CAPTURE, 'utf8').trim().split('\n').filter(Boolean)
  .map((l) => JSON.parse(l)).filter((m) => m.to === email && m.template === 'verify');
const code = (mails.at(-1).text.match(/code is: (\d{6})/) || [])[1];
r = await call('/api/auth/verify', { method: 'POST', headers: guest, body: JSON.stringify({ email, code }) });
if (r.status !== 200 || !cookie) { console.error('verify failed', r.status, r.body); process.exit(1); }

const prods = (await call('/api/products')).body.products.filter((p) => p.stock > 2);
await call('/api/wishlist', { method: 'POST', headers: guest, body: JSON.stringify({ slug: prods[1].slug }) });
await call('/api/cart', { method: 'POST', headers: guest, body: JSON.stringify({ action: 'add', slug: prods[0].slug, qty: 1 }) });
r = await call('/api/checkout', {
  method: 'POST', headers: guest,
  body: JSON.stringify({
    customer: { name: 'Ayesha Khan', email, phone: '03001234567' },
    shippingAddress: { line1: '14 Clifton Block 5', city: 'Karachi', province: 'Sindh' },
    paymentMethod: 'cod',
  }),
});
console.log('order', r.body.order?.orderNumber);
const cust = (await call('/api/customizer')).body;
const selections = {};
for (const o of cust.options || []) if (!selections[o.group]) selections[o.group] = o.value;
await call('/api/customizer', { method: 'POST', headers: guest, body: JSON.stringify({ selections, name: 'Emerald Royal — My Composition' }) });
await call('/api/account/recently-viewed', { method: 'POST', body: JSON.stringify({ slugs: [prods[2].slug, prods[1].slug] }) });
await call('/api/account/support', {
  method: 'POST',
  body: JSON.stringify({ category: 'Order & Delivery', subject: 'Delivery timing for my order', orderNumber: r.body.order?.orderNumber, message: 'Could you confirm which day my watch will arrive?' }),
});
await call('/api/cart', { method: 'POST', headers: guest, body: JSON.stringify({ action: 'add', slug: prods[2].slug, qty: 1 }) });

const sessionValue = cookie.split('=').slice(1).join('=');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const consoleErrors = [];
const PAGES = [
  ['acct-overview', '/account'],
  ['acct-orders', '/account/orders'],
  ['acct-watch-studio', '/account/watch-studio'],
  ['acct-settings', '/account/settings'],
  ['acct-track-order', '/account/track-order'],
  ['acct-payment-history', '/account/payment-history'],
  ['acct-support', '/account/support'],
  ['acct-cart', '/account/cart'],
];
for (const [label, width, height] of [['1440', 1440, 1000], ['390', 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.addCookies([{ name: 'aureve_session', value: sessionValue, url: BASE }]);
  const page = await ctx.newPage();
  for (const [name, url] of PAGES) {
    const errors = [];
    const onErr = (e) => errors.push(String(e));
    const onConsole = (m) => { if (m.type() === 'error') errors.push(m.text()); };
    page.on('pageerror', onErr); page.on('console', onConsole);
    await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(OUT, `${name}-${label}.png`), fullPage: label === '1440' });
    page.off('pageerror', onErr); page.off('console', onConsole);
    if (errors.length) consoleErrors.push(`${name}-${label}: ${[...new Set(errors)].slice(0, 3).join(' | ')}`);
    console.log('shot', `${name}-${label}`, url);
  }
  await ctx.close();
}
await browser.close();
console.log('\nConsole/page errors:');
console.log(consoleErrors.length ? consoleErrors.join('\n') : 'none');
