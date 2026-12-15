// Cmail v3.3.3 — visual proof of the guided sending room (fa + en)
// and the composer's «sending via» picker.
// Run against a FRESH wrangler dev on :8787 — this script seeds its own scene.
import { execSync } from 'node:child_process';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:8787';
const PW = 'Shot-333-Green';

async function req(method, path, body, cookie) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null), setCookie: res.headers.get('set-cookie') };
}
function d1(sql) {
  const out = execSync(`npx wrangler d1 execute cmail-db --local --json --command "${sql.replace(/\$/g, '\\$')}"`, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  return JSON.parse(out.slice(out.indexOf('[')))?.[0]?.results ?? [];
}

// fresh scene: schema, admin, login, identities, domain + mailbox
await req('POST', '/api/setup/init', {});
await req('POST', '/api/setup/admin', { username: 'erfan', password: PW });
const lg = await req('POST', '/api/auth/login', { username: 'erfan', password: PW });
const ck = lg.setCookie.split(';')[0];
console.log('login:', lg.status);

const put = await req('PUT', '/api/admin/settings', {
  sending_identities: [
    { provider: 'brevo', from_email: 'hello@erfan.blog', from_name: 'Cmail News', api_key: 'xkeysib-demo-0001-not-real' },
    { provider: 'resend', from_email: 'news@erfan.blog', from_name: 'Cmail Digest', api_key: 're_demo_0002_not_real' },
    { provider: 'resend', from_email: 'letters@archive.dev', from_name: 'Archive', api_key: 're_demo_0003_not_real' },
  ],
}, ck);
console.log('identities:', put.status);

const t = Date.now();
d1(`INSERT OR REPLACE INTO domains (id, name, label, active, catch_all, status, stage, created_at) VALUES ('dom_shot', 'erfan.blog', 'Personal', 1, 1, 'verified', 3, ${t})`);
const uid = d1("SELECT id FROM users LIMIT 1")[0].id;
d1(`INSERT OR REPLACE INTO addresses (id, user_id, domain_id, address, label, kind, created_at) VALUES ('addr_shot', '${uid}', 'dom_shot', 'me@erfan.blog', '', 'permanent', ${t})`);
console.log('scene ready → me@erfan.blog');

const browser = await chromium.launch();

async function withSession(lang, fn) {
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 940 }, locale: lang === 'fa' ? 'fa-IR' : 'en-US' });
  await ctx.addCookies([{ name: ck.split('=')[0], value: ck.split('=')[1], url: BASE }]);
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  await page.evaluate((l) => localStorage.setItem('cmail_lang', l), lang);
  await page.goto(BASE + fn.hash, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1100);
  await fn.run(page);
  await ctx.close();
}

// 1) the settings → sending pane, top half
await withSession('fa', { hash: '/#/settings/sending', run: async (page) => {
  await page.evaluate(() => document.querySelector('.st-guide')?.closest('.card')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: '/tmp/render/sending-fa-top.png' });
  await page.evaluate(() => document.querySelector('.st-deliv')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: '/tmp/render/sending-fa-deliv.png' });
} });
await withSession('en', { hash: '/#/settings/sending', run: async (page) => {
  await page.evaluate(() => document.querySelector('.st-guide')?.closest('.card')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: '/tmp/render/sending-en-top.png' });
} });

// 2) the composer with the «sending via» picker (two services share erfan.blog)
await withSession('fa', { hash: '/#/mail', run: async (page) => {
  const fab = page.locator('.compose-fab');
  if (await fab.count()) await fab.click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/render/compose-fa.png' });
} });


// 3) the composer in English too
await withSession('en', { hash: '/#/mail', run: async (page) => {
  const fab = page.locator('.compose-fab');
  if (await fab.count()) await fab.click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/render/compose-en.png' });
} });

await browser.close();
console.log('shots saved');
