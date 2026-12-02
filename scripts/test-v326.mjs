#!/usr/bin/env node
// Cmail v3.2.6 — feature E2E against a FRESH wrangler dev on :8787.
// Covers: the address-scoped /me unread counter (incoming-only, ownership
// fallback, guest scoping), the honest download headers (RFC 5987 Persian
// names, active-type neutralization, inline/attach discipline) and the
// single-range audio window the new player seeks with.
// Run: fresh dev on :8787 → node scripts/test-v326.mjs
import { execSync, spawnSync } from 'node:child_process';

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

// ---------- boot ----------
// the runner warms the schema before the suite — accept both a fresh init and
// an already_setup answer (the tables are there either way)
const init = await req('POST', '/api/setup/init', null);
const initOk = init.data?.ok === true || init.data?.error === 'already_setup';
ok(initOk, 'schema init', JSON.stringify(init.data).slice(0, 100));
// an admin from an earlier suite may already exist — sign in, then fall back
// to creating this suite's own credential on a truly fresh database
let cookie = '';
const tryLogin = await req('POST', '/api/auth/login', { username: 'erfan326', password: 'Test-Local-1234' });
if (tryLogin.data?.ok === true) cookie = cookieOf(tryLogin);
if (!cookie) {
  const cr = await req('POST', '/api/setup/admin', { username: 'erfan326', password: 'Test-Local-1234' });
  cookie = cookieOf(cr);
}
ok(!!cookie, 'admin credential ready');

// direct-sqlite seeding (the same honest path the earlier suites use)
const SQLITE = execSync('ls .wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite | grep -v "/db.sqlite" | head -1', { encoding: 'utf8' }).trim();
function d1(list) {
  const py = JSON.stringify(list.map((s) => (typeof s === 'string' ? { sql: s, args: [] } : s)));
  const r = spawnSync('python3', ['-c', `
import json, sqlite3, sys
stmts = json.loads(sys.stdin.read())
con = sqlite3.connect(${JSON.stringify(SQLITE)}, timeout=15)
out = []
for s in stmts:
    cur = con.execute(s['sql'], s['args'])
    out.append({'results': [dict(zip([d[0] for d in cur.description] if cur.description else [], row)) for row in cur.fetchall()]})
con.commit(); con.close()
print(json.dumps(out))
`], { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], input: py });
  if (r.status !== 0) throw new Error('d1 seed failed: ' + String(r.stderr ?? '').slice(0, 300));
  return JSON.parse(r.stdout);
}

// a verified domain holds the mailboxes the badge test needs
const dom = await req('POST', '/api/setup/domain', { name: 'probe326.test' }, cookie);
ok(dom.status === 200 || dom.data?.error === 'domain_exists', 'domain registered', JSON.stringify(dom.data).slice(0, 80));
d1([{ sql: "UPDATE domains SET status='verified', active=1, stage=3 WHERE name='probe326.test'", args: [] }]);
// two addresses, so the badge-scoping actually has something to separate
const mkAddr = async (local) => {
  const r = await req('POST', '/api/addresses', { local, domain: 'probe326.test', kind: 'permanent' }, cookie);
  return r.data?.address ?? null;
};
const a1 = await mkAddr('alpha326');
const a2 = await mkAddr('beta326');
ok(!!a1?.id && !!a2?.id, 'two addresses', JSON.stringify([a1, a2]).slice(0, 160));
const uid = d1([{ sql: 'SELECT id FROM users LIMIT 1', args: [] }])[0].results[0].id;

const DAY = 86_400_000;
const now = Date.now();
// a1: 3 unread incoming + 1 READ incoming + 1 outgoing born unread (the
// legacy-row simulation — the badge must NOT count it)
// a2: 2 unread incoming
const seedRows = [
  { sql: `INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, size, is_read, received_at, direction) VALUES ('em_s1', ?, ?, 'X', 'x@t.io', 'me@t.io', 's1', '', 10, 0, ?, 'in')`, args: [a1.id, uid, now - 5 * 60_000] },
  { sql: `INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, size, is_read, received_at, direction) VALUES ('em_s2', ?, ?, 'X', 'x@t.io', 'me@t.io', 's2', '', 10, 0, ?, 'in')`, args: [a1.id, uid, now - 4 * 60_000] },
  { sql: `INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, size, is_read, received_at, direction) VALUES ('em_s3', ?, ?, 'X', 'x@t.io', 'me@t.io', 's3', '', 10, 0, ?, 'in')`, args: [a1.id, uid, now - 3 * 60_000] },
  { sql: `INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, size, is_read, received_at, direction) VALUES ('em_r1', ?, ?, 'X', 'x@t.io', 'me@t.io', 'read', '', 10, 1, ?, 'in')`, args: [a1.id, uid, now - 2 * 60_000] },
  // the legacy outgoing row that "is_read = 0" — never a badge member
  { sql: `INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, size, is_read, received_at, direction) VALUES ('em_o1', ?, ?, 'Me', 'me@t.io', 'you@t.io', 'out', '', 10, 0, ?, 'out')`, args: [a1.id, uid, now - 60_000] },
  { sql: `INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, size, is_read, received_at, direction) VALUES ('em_t1', ?, ?, 'Y', 'y@t.io', 'me@t.io', 't1', '', 10, 0, ?, 'in')`, args: [a2.id, uid, now - 30_000] },
  { sql: `INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, size, is_read, received_at, direction) VALUES ('em_t2', ?, ?, 'Y', 'y@t.io', 'me@t.io', 't2', '', 10, 0, ?, 'in')`, args: [a2.id, uid, now - 20_000] },
];
d1(seedRows);

// ---------- the badge counter ----------
const meAll = await req('GET', '/api/auth/me', null, cookie);
ok(meAll.data?.unread === 5, 'me user-wide unread = incoming only (5, outgoing excluded)', `got ${meAll.data?.unread}`);
const meA1 = await req('GET', `/api/auth/me?address_id=${a1.id}`, null, cookie);
ok(meA1.data?.unread === 3, 'me scoped unread a1 = 3', `got ${meA1.data?.unread}`);
const meA2 = await req('GET', `/api/auth/me?address_id=${a2.id}`, null, cookie);
ok(meA2.data?.unread === 2, 'me scoped unread a2 = 2', `got ${meA2.data?.unread}`);
const meForeign = await req('GET', '/api/auth/me?address_id=addr_does_not_exist', null, cookie);
ok(meForeign.data?.unread === 5, 'me foreign scope falls back user-wide', `got ${meForeign.data?.unread}`);

// ownership guard: a share guest may scope to the mailbox its credential
// can actually see — never beyond it
const sh = await req('POST', '/api/share', {
  address_ids: [a1.id], username: `guest326-${Date.now() % 100000}`, password: 'Guest-Local-1234',
  perms: ['read'], label: 's326',
}, cookie);
ok(sh.data?.ok === true, 'share credential created', JSON.stringify(sh.data).slice(0, 120));
const gl = await req('POST', '/api/auth/login', { username: sh.data?.share?.username ?? '', password: 'Guest-Local-1234' }, '');
const gcookie = cookieOf(gl);
ok(gl.data?.ok === true && gl.data?.user?.role === 'share', 'guest signs in', JSON.stringify(gl.data).slice(0, 100));
if (gcookie) {
  const gAll = await req('GET', '/api/auth/me', null, gcookie);
  ok(gAll.data?.unread === 3, 'guest user-wide unread = its shared world (3)', `got ${gAll.data?.unread}`);
  const gScoped = await req('GET', `/api/auth/me?address_id=${a1.id}`, null, gcookie);
  ok(gScoped.data?.unread === 3, 'guest scoped unread a1 = 3', `got ${gScoped.data?.unread}`);
  const gDenied = await req('GET', `/api/auth/me?address_id=${a2.id}`, null, gcookie);
  ok(gDenied.data?.unread === 3, 'guest denied scope falls back to its world (3)', `got ${gDenied.data?.unread}`);
}

// ---------- the honest download headers ----------
// real bytes: a valid MP3-ish frame stream + a Persian-named SVG (active type)
const mp3 = Buffer.from(Array.from({ length: 40 }, (_, i) => [0xff, 0xfb, 0x90, 0x00, i % 251, 0x33]).flat());
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="4" height="4"/></svg>');
d1([
  { sql: `INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, size, is_read, received_at, direction) VALUES ('em_d1', ?, ?, 'R', 'r@t.io', 'me@t.io', 'dl', '', 10, 0, ?, 'in')`, args: [a1.id, uid, now] },
  { sql: `INSERT INTO attachments (id, email_id, filename, content_type, size, content_b64, chunks, content_id) VALUES ('att_song', 'em_d1', 'voice-note.mp3', 'audio/mpeg', ?, ?, 0, NULL)`, args: [mp3.length, mp3.toString('base64')] },
  { sql: `INSERT INTO attachments (id, email_id, filename, content_type, size, content_b64, chunks, content_id) VALUES ('att_fa', 'em_d1', 'نام-فارسی.svg', 'image/svg+xml', ?, ?, 0, NULL)`, args: [svg.length, svg.toString('base64')] },
]);

const dl = await fetch(`${BASE}/api/emails/attachment/att_song?disp=attach`, { headers: { cookie } });
const dlBytes = Buffer.from(await dl.arrayBuffer());
ok(dl.status === 200, 'attach download 200');
ok(/attachment/.test(dl.headers.get('content-disposition') ?? ''), 'attach disposition');
ok(dl.headers.get('content-type') === 'application/octet-stream', 'attach content-type octet-stream');
ok(dlBytes.equals(mp3), 'attach bytes byte-exact', `${dlBytes.length} vs ${mp3.length}`);

const inline = await fetch(`${BASE}/api/emails/attachment/att_song?disp=inline`, { headers: { cookie } });
ok(inline.headers.get('content-type') === 'audio/mpeg' && /inline/.test(inline.headers.get('content-disposition') ?? ''), 'inline audio serves audio/mpeg inline');

// RFC 5987 — the Persian name rides UTF-8''…; the ascii twin stays clean
const faDl = await fetch(`${BASE}/api/emails/attachment/att_fa`, { headers: { cookie } });
const faCd = faDl.headers.get('content-disposition') ?? '';
ok(/filename\*=UTF-8''/.test(faCd) && /attachment/.test(faCd), 'persian name rides RFC 5987 as attachment', faCd.slice(0, 80));
// and the ACTIVE type (svg) can never render inline, even when asked
const svgInline = await fetch(`${BASE}/api/emails/attachment/att_fa?disp=inline`, { headers: { cookie } });
ok(svgInline.headers.get('content-type') === 'application/octet-stream' && /attachment/.test(svgInline.headers.get('content-disposition') ?? ''), 'svg never renders inline (active type neutralized)');

// single-range spot check (the player's seek window)
const r6 = await fetch(`${BASE}/api/emails/attachment/att_song`, { headers: { cookie, range: 'bytes=0-11' } });
const r6b = Buffer.from(await r6.arrayBuffer());
ok(r6.status === 206 && r6b.equals(mp3.subarray(0, 12)), 'range 0-11 = 206 exact slice');

// no-cookie download is refused — the client pipeline turns this into an
// honest toast instead of parking a useless file
const anon = await fetch(`${BASE}/api/emails/attachment/att_song`);
ok(anon.status === 401 && (anon.headers.get('content-type') ?? '').includes('json'), 'no-cookie download = 401 json (never a file)');

console.log(`\n${pass} pass · ${fail} fail`);
process.exit(fail ? 1 : 0);
