// Cmail — seed a full local demo world for browser checks (v3.3.4 round 3).
// Run against a FRESH wrangler dev on :8787 (no state):
//   node scripts/seed-demo-local.mjs
// Creates erfan / Cmail-Demo-334, the demo.cmail.test domain, four mailboxes
// and then runs the rich demo seeder (_dist/seed-phone-demo.py).
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const PW = 'Cmail-Demo-334';

async function req(method, path, body, cookie) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', origin: BASE, ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null), setCookie: res.headers.get('set-cookie') };
}
function d1(sql) {
  const out = execSync(`npx wrangler d1 execute cmail-db --local --json --command "${sql.replace(/\$/g, '\\$').replace(/"/g, '\\"')}"`, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return JSON.parse(out.slice(out.indexOf('[')))?.[0]?.results ?? [];
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (let i = 0; i < 40; i++) {
  try { const r = await fetch(BASE + '/api/health'); if (r.ok) break; } catch { /* waiting */ }
  await sleep(500);
}

await req('POST', '/api/setup/init', {});
await req('POST', '/api/setup/admin', { username: 'erfan', password: PW });
const lg = await req('POST', '/api/auth/login', { username: 'erfan', password: PW });
if (!lg.setCookie) throw new Error('login failed: ' + JSON.stringify(lg.data));
const ck = lg.setCookie.split(';')[0];

await req('PUT', '/api/admin/settings', {
  sending_identities: [
    { provider: 'brevo', from_email: 'hello@demo.cmail.test', from_name: 'Cmail Demo', api_key: 'demo-compose-only-key' },
  ],
}, ck);

const dom = await req('POST', '/api/setup/domain', { name: 'demo.cmail.test' }, ck);
if (dom.status !== 200 && dom.data?.error !== 'domain_exists') throw new Error('domain failed: ' + JSON.stringify(dom.data));
d1("UPDATE domains SET status='verified', active=1, stage=3, label='Demo mail' WHERE name='demo.cmail.test'");
await sleep(400);

for (const [local, kind, label, ttl] of [
  ['hello', 'permanent', 'Hello desk', 0],
  ['work', 'permanent', 'Work', 0],
  ['orders', 'permanent', 'Orders', 0],
  ['temp', 'temp', 'Temp box', 72],
]) {
  const r = await req('POST', '/api/addresses', { local, domain: 'demo.cmail.test', kind, label, ...(ttl ? { ttl_hours: ttl } : {}) }, ck);
  if (r.status !== 200 && r.data?.error !== 'address_exists') console.log('address', local, r.status, JSON.stringify(r.data));
}
await sleep(800);

const py = existsSync('_dist/seed-phone-demo.py') ? '_dist/seed-phone-demo.py' : null;
if (py) execSync(`python3 ${py}`, { stdio: 'inherit' });
console.log('demo seeded → erfan / ' + PW + ' · http://127.0.0.1:8787');
console.log('cookie:', ck);
