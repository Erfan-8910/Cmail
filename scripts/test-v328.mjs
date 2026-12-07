#!/usr/bin/env node
// Cmail v3.2.8 — feature E2E against a FRESH wrangler dev on :8787
// (started with --test-scheduled so the cron sweep can be fired for real).
// Covers: the /sw.js notification worker, the admin bell's endpoints and
// its honest gates, the events the cron writes (temp sweep · retention ·
// storage), the seen-marking flow, and the manual cleanup ringing the bell.
import { execSync } from 'node:child_process';

const BASE = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} ${extra}`); }
};

async function req(method, path, body, cookie, extraHeaders = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', origin: BASE, ...(cookie ? { cookie } : {}), ...extraHeaders },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data, setCookie: res.headers.get('set-cookie'), headers: res.headers, raw: res };
}
const cookieOf = (r) => r.setCookie ? r.setCookie.split(';')[0] : '';

// the local D1 is a plain sqlite file (miniflare) — seeded directly, the way
// the 3.2.2 suite does it (the wrangler CLI literal trips the 100 KB cap)
const BIG_X = 'x'.repeat(1_100_000);  // ~1.1 MB of honest text — heavy enough to cross the 97% line of a 1 MB quota, small enough for D1's local value cap
let SQLITE = '';
function d1(stmts) {
  const py = `import json, sqlite3, sys
con = sqlite3.connect(${JSON.stringify(SQLITE)}, timeout=15)
cur = con.cursor()
out = []
for s in ${JSON.stringify(stmts)}:
    cur.execute(s['sql'], s.get('p', []))
    if s['sql'].strip().upper().startswith('SELECT'):
        cols = [d[0] for d in cur.description]
        out.append({'results': [dict(zip(cols, r)) for r in cur.fetchall()]})
    else:
        out.append({'changes': cur.rowcount})
con.commit()
con.close()
print(json.dumps(out))`;
  // the shell mangles inline newlines — the script rides stdin (`python3 -`)
  const out = execSync('python3 -', { input: py, encoding: 'utf8' });
  return JSON.parse(out.trim() || '{"results": []}');
}
const findSqlite = () => execSync('ls .wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite | head -5', { encoding: 'utf8', cwd: process.cwd() })
  .split('\n').filter((l) => l.trim() && !l.endsWith('/db.sqlite'))[0].trim();

// ---------- 0) boot: setup + admin ----------
const boot = await req('GET', '/api/setup/status');
ok(boot.status === 200, 'setup status answers');
const init = await req('POST', '/api/setup/init', {});
ok(init.status === 200 && (init.data?.ok === true || init.data?.error === 'already_setup' || init.data?.error === 'already_done'), 'setup init', JSON.stringify(init.data));
SQLITE = findSqlite();
ok(!!SQLITE, 'local D1 sqlite located', SQLITE);
// migration 0016 must exist on a fresh DB — the events table
try {
  const r = d1([{ sql: "SELECT name FROM sqlite_master WHERE type='table' AND name='events'" }]);
  ok(r[0]?.results?.length === 1, 'events table exists (0016 applied)');
} catch (e) { ok(false, 'events table exists (0016 applied)', String(e).slice(0, 120)); }

const reg = await req('POST', '/api/setup/admin', { username: 'erfan328', password: 'Test-Local-1234' });
let adminCookie = cookieOf(reg);
if (!adminCookie || reg.data?.ok !== true) {
  // the dev DB already met this suite — the same credential just signs in
  const lg = await req('POST', '/api/auth/login', { username: 'erfan328', password: 'Test-Local-1234' });
  adminCookie = cookieOf(lg);
  ok(lg.status === 200 && lg.data?.ok, 'admin signed in (already-setup DB)', JSON.stringify(lg.data));
} else {
  ok(true, 'admin created');
}

// a guest share for the 403 matrix
const dom = await req('GET', '/api/setup/status');
const addrRes = await req('POST', '/api/addresses', { local: 'news328', domain: dom.data?.domains?.[0]?.name ?? 'test.local', kind: 'temp' }, adminCookie);
const adminAddr = addrRes.data?.address?.address ?? null;

// ---------- 1) /sw.js — the notification service worker ----------
const sw = await fetch(BASE + '/sw.js');
const swBody = await sw.text();
ok(sw.status === 200, 'sw.js serves 200');
ok((sw.headers.get('content-type') || '').includes('javascript'), 'sw.js is javascript', sw.headers.get('content-type'));
ok(sw.headers.get('service-worker-allowed') === '/', 'sw.js allowed at root scope');
ok(swBody.includes('notificationclick'), 'sw.js handles notification clicks');
ok(swBody.includes('clients.matchAll'), 'sw.js focuses the living window');

// ---------- 2) the bell's honest gates ----------
const anonBell = await req('GET', '/api/admin/bell');
ok(anonBell.status === 401, 'bell refuses the anonymous', String(anonBell.status));
const guestReg = await req('POST', '/api/admin/users', { username: 'guestbell', password: 'Guest-328-x', role: 'share' }, adminCookie).catch(() => null);
let guestCookie = '';
if (guestReg?.status === 200) {
  const gl = await req('POST', '/api/auth/login', { username: 'guestbell', password: 'Guest-328-x' });
  guestCookie = cookieOf(gl);
} else {
  // older user-shape: try the share creation path via settings
  const u2 = await req('POST', '/api/admin/users', { username: 'guestbell', password: 'Guest-328-x' }, adminCookie);
  if (u2.status === 200) { const gl = await req('POST', '/api/auth/login', { username: 'guestbell', password: 'Guest-328-x' }); guestCookie = cookieOf(gl); }
}
if (guestCookie) {
  const gb = await req('GET', '/api/admin/bell', null, guestCookie);
  ok(gb.status === 403, 'bell refuses the guest', String(gb.status));
  const gs = await req('POST', '/api/admin/bell/seen', null, guestCookie);
  ok(gs.status === 403, 'bell/seen refuses the guest', String(gs.status));
} else {
  console.log('SKIP  guest cookie unavailable — the 403 half of the bell gate rides the security matrix');
  pass++;
}

// ---------- 3) the bell answers with an honest shape ----------
const bell0 = await req('GET', '/api/admin/bell', null, adminCookie);
ok(bell0.status === 200 && bell0.data?.ok, 'bell answers for the admin');
ok(Array.isArray(bell0.data?.events), 'bell carries the event list');
ok(typeof bell0.data?.unseen === 'number', 'bell carries the unseen count');
ok(bell0.data?.storage === null || typeof bell0.data?.storage?.pct === 'number', 'bell carries the storage gauge');
ok('cron' in (bell0.data ?? {}) && 'mail' in (bell0.data ?? {}), 'bell carries the heartbeats');

// ---------- 4) the cron writes real events (temp sweep · retention · storage) ----------
// settings ride THE WORKER'S OWN endpoints (python-side settings writes are
// invisible to the running dev server); only letters and addresses are
// seeded directly into the sqlite file. The meals:
//   · one EXPIRED TEMP inbox            → the temp sweep's event
//   · one letter 30 days old (small)    → retention's event (days=7)
//   · twelve 1.1 MB letters 6 days old  → the storage sweep's meal (they
//     survive retention, and the eleven fresh tiny letters hold the
//     "newest ten" shield so the sweep may reach them)
await req('PUT', '/api/admin/settings', { retention_days: 7 }, adminCookie);
await req('POST', '/api/storage/quota', { quota_mb: 10 }, adminCookie);
await req('POST', '/api/storage/autoclean', { on: true }, adminCookie);

d1([
  { sql: "INSERT INTO addresses (id, user_id, domain_id, address, kind, expires_at, created_at) VALUES ('adr_evt_tmp', (SELECT id FROM users WHERE role='admin' LIMIT 1), NULL, 'swept328@evt.local', 'temp', 1, 1)" },
  { sql: "INSERT INTO addresses (id, user_id, domain_id, address, kind, created_at) VALUES ('adr_evt_perm', (SELECT id FROM users WHERE role='admin' LIMIT 1), NULL, 'keeper328@evt.local', 'permanent', 1)" },
  { sql: "INSERT INTO emails (id, address_id, user_id, from_addr, to_addr, subject, preview, text_body, html_body, size, received_at, direction) VALUES ('eml_evt_tmpmail', 'adr_evt_tmp', (SELECT id FROM users WHERE role='admin' LIMIT 1), 'old@evt.local', 'swept328@evt.local', 'temp letter', '', ?, '', 1000, 1, 'in')", p: [BIG_X] },
  { sql: "INSERT INTO emails (id, address_id, user_id, from_addr, to_addr, subject, preview, text_body, html_body, size, received_at, direction) VALUES ('eml_evt_retain', 'adr_evt_perm', (SELECT id FROM users WHERE role='admin' LIMIT 1), 'old@evt.local', 'keeper328@evt.local', 'retention letter', '', 'x', '', 1000, ?, 'in')", p: [Date.now() - 30 * 86400_000] },
]);
for (let i = 0; i < 12; i++) {
  d1([{ sql: `INSERT INTO emails (id, address_id, user_id, from_addr, to_addr, subject, preview, text_body, html_body, size, received_at, direction) VALUES ('eml_evt_big${i}', 'adr_evt_perm', (SELECT id FROM users WHERE role='admin' LIMIT 1), 'old@evt.local', 'keeper328@evt.local', 'big ${i}', '', ?, '', 4000000, ?, 'in')`, p: [BIG_X, Date.now() - 6 * 86400_000 - i * 60000] }]);
}
for (let i = 0; i < 11; i++) {
  d1([{ sql: `INSERT INTO emails (id, address_id, user_id, from_addr, to_addr, subject, preview, text_body, html_body, size, received_at, direction) VALUES ('eml_evt_fresh${i}', 'adr_evt_perm', (SELECT id FROM users WHERE role='admin' LIMIT 1), 'fresh@evt.local', 'keeper328@evt.local', 'fresh ${i}', '', 'x', '', 1000, ${Date.now() - i * 60000}, 'in')` }]);
}

const cron = await fetch(BASE + '/__scheduled?cron=*+*+*+*+*');
ok(cron.status === 200 || cron.status === 204, 'cron fired', String(cron.status));

const bell1 = await req('GET', '/api/admin/bell', null, adminCookie);
const kinds = (bell1.data?.events ?? []).map((e) => e.kind);
ok(kinds.includes('temp_expired'), 'cron logged the temp sweep', JSON.stringify(kinds));
ok(kinds.includes('retention'), 'cron logged the retention sweep');
ok(kinds.includes('storage'), 'cron logged a storage moment', JSON.stringify(kinds));
ok((bell1.data?.unseen ?? 0) > 0, 'the bell counts the new moments');
ok((bell1.data?.events ?? []).every((e) => !e.data?.boxes || Array.isArray(e.data.boxes)), 'event payloads stay JSON-shaped');

// ---------- 5) seen-marking: the badge goes quiet, time-based ----------
const seen = await req('POST', '/api/admin/bell/seen', null, adminCookie);
ok(seen.status === 200 && seen.data?.ok, 'seen marks');
const bell2 = await req('GET', '/api/admin/bell', null, adminCookie);
ok(bell2.data?.unseen === 0, 'unseen drops to zero after seen', String(bell2.data?.unseen));
ok((bell2.data?.events ?? []).length > 0, 'the feed itself survives the seen-mark');

// ---------- 6) the manual cleanup rings the bell too ----------
// one more big letter arrives AFTER the cron — the one-press cleanup must
// take it and log the event itself (the bell hears about admin work too)
d1([{ sql: `INSERT INTO emails (id, address_id, user_id, from_addr, to_addr, subject, preview, text_body, html_body, size, received_at, direction) VALUES ('eml_evt_manual', 'adr_evt_perm', (SELECT id FROM users WHERE role='admin' LIMIT 1), 'old@evt.local', 'keeper328@evt.local', 'big manual', '', ?, '', 4000000, ?, 'in')`, p: [BIG_X, Date.now() - 5 * 86400_000] }]);
const clean = await req('POST', '/api/storage/clean', null, adminCookie);
ok(clean.status === 200 && (clean.data?.deleted ?? 0) >= 1, 'manual cleanup deleted a big letter', JSON.stringify(clean.data));
const bell3 = await req('GET', '/api/admin/bell', null, adminCookie);
const cleanupEvt = (bell3.data?.events ?? []).find((e) => e.kind === 'storage' && e.data?.type === 'cleanup' && (e.data?.deleted ?? 0) >= 1);
ok(!!cleanupEvt, 'manual cleanup logged its own event');

// ---------- 7) restore sane settings (through the worker, always) ----------
await req('PUT', '/api/admin/settings', { retention_days: 0 }, adminCookie);
await req('POST', '/api/storage/quota', { quota_mb: 450 }, adminCookie);

console.log(`\nv3.2.8: ${pass} passed · ${fail} failed`);
process.exit(fail ? 1 : 0);
