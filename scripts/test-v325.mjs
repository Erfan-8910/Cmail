#!/usr/bin/env node
// Cmail v3.2.5 — feature E2E against a FRESH wrangler dev on :8787.
// Covers: search operators (from:/to:/subject:/is:/has:/before:/after:/folder:),
// LIKE escaping, the folder filter param, read-all, signatures/templates KV,
// ranged attachment reads (206/416 + byte-exact slices), Cc/Bcc validation,
// and the /me starred/noted counters.
// Run: fresh dev on :8787 → node scripts/test-v325.mjs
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

// direct-sqlite seeding (the same honest path v3.2.2 uses)
const SQLITE = execSync('ls .wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite | grep -v "/db.sqlite" | head -1', { encoding: 'utf8' }).trim();
function d1(sqlOrList, params = []) {
  const stmts = (Array.isArray(sqlOrList) ? sqlOrList : [sqlOrList]).map((s) => {
    if (typeof s === 'string') return { sql: s, args: params.map((p) => (typeof p === 'number' ? p : String(p))) };
    return { sql: s.sql, args: (s.args ?? []).map((p) => (typeof p === 'number' ? p : String(p))) };
  });
  const py = JSON.stringify(stmts.map((s) => ({ sql: s.sql, args: (s.args ?? []).map((p) => (typeof p === 'number' ? p : String(p))) })));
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

const DAY = 86_400_000;
const now = Date.now();

// ---------- boot ----------
const init = await req('POST', '/api/setup/init', null);
ok(init.data?.ok === true, 'schema init', JSON.stringify(init.data).slice(0, 100));
const cr = await req('POST', '/api/setup/admin', { username: 'erfan', password: 'Test-Local-1234' });
let cookie = cookieOf(cr);
ok(!!cookie, 'admin created');
const dom = await req('POST', '/api/setup/domain', { name: 'probe325.test' }, cookie);
ok(dom.status === 200 || dom.data?.error === 'domain_exists', 'domain registered', JSON.stringify(dom.data).slice(0, 80));
d1("UPDATE domains SET status='verified', active=1, stage=3 WHERE name='probe325.test'");
const addr = await req('POST', '/api/addresses', { local: 'box', domain: 'probe325.test', kind: 'permanent' }, cookie);
ok(addr.data?.ok === true, 'address created', JSON.stringify(addr.data).slice(0, 100));
const aid = addr.data?.address?.id;
const uid = d1("SELECT id FROM users WHERE username='erfan'")[0].results[0].id;

// ---------- seed letters ----------
const pngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAF0lEQVR4nGP8z8Dwn4EIwESMolGFlCsEAF1oAgOco1/0AAAAAElFTkSuQmCC';
const pngBytes = Buffer.from(pngB64, 'base64');
d1([
  { sql: "INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, text_body, size, is_read, starred, received_at, direction) VALUES ('em_a1', ?, ?, 'Alice', 'alice@example.com', 'box@probe325.test', 'Hello world', 'hey there', 'hey there', 100, 0, 1, ?, 'in')", args: [aid, uid, now] },
  { sql: "INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, text_body, size, is_read, starred, received_at, direction) VALUES ('em_a2', ?, ?, 'Bob', 'bob@example.com', 'box@probe325.test', 'Percent 100% test', 'escape me', 'escape me', 100, 1, 0, ?, 'in')", args: [aid, uid, now - 2 * DAY] },
  { sql: "INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, text_body, size, is_read, starred, received_at, direction) VALUES ('em_a3', ?, ?, 'Cara', 'cara@example.com', 'other@probe325.test', 'With file', 'has a png', 'has a png', 100, 0, 0, ?, 'in')", args: [aid, uid, now - 3_600_000] },
  { sql: "INSERT INTO attachments (id, email_id, filename, content_type, size, content_b64, chunks, content_id) VALUES ('att_a1', 'em_a3', 'dot.png', 'image/png', ?, ?, 0, NULL)", args: [pngBytes.length, pngB64] },
]);
const listQ = async (q, extra = '') => {
  const r = await req('GET', `/api/emails?address_id=${aid}&limit=50${q ? `&q=${encodeURIComponent(q)}` : ''}${extra}`, null, cookie);
  return (r.data?.emails ?? []).map((x) => x.id).sort();
};
const has = async (q, want, extra = '', tag = '') => {
  const ids = await listQ(q, extra);
  ok(JSON.stringify(ids) === JSON.stringify([...want].sort()), tag || `search ${q || '(all)'}`, `got [${ids}] want [${[...want].sort()}]`);
};

// ---------- search operators ----------
await has('', ['em_a1', 'em_a2', 'em_a3']);
await has('alice', ['em_a1']);
await has('from:bob', ['em_a2']);
await has('to:other', ['em_a3']);
await has('subject:hello', ['em_a1']);
await has('100%', ['em_a2'], '', 'escaping: literal 100% matches one letter');
await has('is:unread', ['em_a1', 'em_a3']);
await has('is:read', ['em_a2']);
await has('is:starred', ['em_a1']);
await has('has:attachment', ['em_a3']);
await has(`before:${new Date(now - DAY).toISOString().slice(0, 10)}`, ['em_a2']);
await has(`after:${new Date(now - DAY).toISOString().slice(0, 10)}`, ['em_a1', 'em_a3']);
await has('from:bob is:read', ['em_a2'], '', 'operators compose (from: + is:read)');
await has('is:draft', [], '', 'unknown is: value matches nothing honestly');

// ---------- folder filter ----------
const fld = await req('POST', '/api/mail-folders', { address_id: aid, name: 'Ops' }, cookie);
ok(fld.data?.ok === true, 'folder created', JSON.stringify(fld.data).slice(0, 80));
const fid = fld.data?.folder?.id;
await req('POST', '/api/emails/bulk', { ids: ['em_a3'], action: 'move', folder_id: fid }, cookie);
await has('', ['em_a3'], `&folder=${fid}`, 'server folder= filter (only the filed letter)');
await has('', ['em_a1', 'em_a2', 'em_a3'], '', 'without folder= the full box returns');

// ---------- read-all ----------
const ra = await req('POST', '/api/emails/read-all', { address_id: aid }, cookie);
ok(ra.data?.ok === true && (ra.data?.updated ?? 0) >= 2, 'read-all sweeps the unread', JSON.stringify(ra.data).slice(0, 80));
await has('is:unread', [], '', 'after read-all nothing is unread');
const me = await req('GET', '/api/auth/me', null, cookie);
ok(typeof me.data?.starred === 'number' && typeof me.data?.noted === 'number', '/me carries starred/noted counters', JSON.stringify({ s: me.data?.starred, n: me.data?.noted }));
ok(me.data?.unread === 0, '/me unread is 0 after the sweep');

// ---------- signatures ----------
const sigPut = await req('PUT', '/api/emails/signatures', { address_id: aid, text: '— Erfan, sent from Cmail' }, cookie);
ok(sigPut.data?.ok === true && sigPut.data?.signatures?.[aid] === '— Erfan, sent from Cmail', 'signature saved');
const sigGet = await req('GET', '/api/emails/signatures', null, cookie);
ok(sigGet.data?.signatures?.[aid]?.includes('Cmail'), 'signature reads back');
const sigForeign = await req('PUT', '/api/emails/signatures', { address_id: 'adr_nope', text: 'x' }, cookie);
ok(sigForeign.status === 404, 'foreign address signature refused');

// ---------- templates ----------
const t1 = await req('PUT', '/api/emails/templates', { name: 'Welcome', subject: 'Welcome aboard', body: 'Hello and welcome!' }, cookie);
ok(t1.data?.ok === true && (t1.data?.templates ?? []).some((x) => x.name === 'Welcome'), 'template saved');
const tid = (t1.data?.templates ?? []).find((x) => x.name === 'Welcome')?.id;
const t2 = await req('GET', '/api/emails/templates', null, cookie);
ok((t2.data?.templates ?? []).length === 1, 'template list reads back');
const t3 = await req('DELETE', `/api/emails/templates/${tid}`, null, cookie);
ok(t3.data?.ok === true && (t3.data?.templates ?? []).length === 0, 'template deleted');

// ---------- ranged attachment reads ----------
const full = await fetch(`${BASE}/api/emails/attachment/att_a1`, { headers: { cookie } });
const fullBuf = Buffer.from(await full.arrayBuffer());
ok(full.status === 200 && fullBuf.length === pngBytes.length && full.headers.get('accept-ranges') === 'bytes', 'full read + accept-ranges', `${full.status} ${fullBuf.length}`);
const r1 = await fetch(`${BASE}/api/emails/attachment/att_a1`, { headers: { cookie, range: 'bytes=0-9' } });
const b1 = Buffer.from(await r1.arrayBuffer());
ok(r1.status === 206 && b1.length === 10 && r1.headers.get('content-range') === `bytes 0-9/${pngBytes.length}` && b1.equals(fullBuf.subarray(0, 10)), 'range 0-9 is byte-exact', `${r1.status} ${b1.length}`);
const r2 = await fetch(`${BASE}/api/emails/attachment/att_a1`, { headers: { cookie, range: `bytes=10-${pngBytes.length - 1}` } });
const b2 = Buffer.from(await r2.arrayBuffer());
ok(r2.status === 206 && b2.equals(fullBuf.subarray(10)), 'range tail is byte-exact');
const r3 = await fetch(`${BASE}/api/emails/attachment/att_a1`, { headers: { cookie, range: `bytes=${pngBytes.length}-` } });
ok(r3.status === 416, 'out-of-bounds range → 416', String(r3.status));
const r4 = await fetch(`${BASE}/api/emails/attachment/att_a1`, { headers: { cookie, range: `bytes=-6` } });
const b4 = Buffer.from(await r4.arrayBuffer());
ok(r4.status === 206 && b4.equals(fullBuf.subarray(pngBytes.length - 6)), 'suffix range is byte-exact');

// ---------- Cc/Bcc validation rides to the provider gate ----------
const badCc = await req('POST', '/api/emails/send', { to: 'x@example.com', subject: 's', text: 't', cc: 'not-an-email' }, cookie);
ok(badCc.status === 400 && badCc.data?.error === 'invalid_recipient', 'invalid cc refused at validation', JSON.stringify(badCc.data));
const goodCc = await req('POST', '/api/emails/send', { from_address_id: aid, to: 'x@example.com', subject: 's', text: 't', cc: 'y@example.com, z@example.com', bcc: 'w@example.com' }, cookie);
ok(goodCc.status === 409 && goodCc.data?.error === 'sending_not_configured', 'valid cc/bcc passes validation, reaches the provider gate', JSON.stringify(goodCc.data));

// ---------- permissions ----------
const noAuth = await req('GET', '/api/emails/signatures');
ok(noAuth.status === 401, 'signatures are not anonymous');

// ---------- deterministic domain diagnostics (rules over real rows) ----------
d1([
  "INSERT OR IGNORE INTO domains (id, name, label, active, catch_all, status, stage, created_at) VALUES ('dom_d1','draft.test','D',0,0,'draft',1,strftime('%s','now')*1000)",
  "INSERT OR IGNORE INTO domains (id, name, label, active, catch_all, status, stage, created_at) VALUES ('dom_d2','verifying.test','V',0,0,'verifying',2,strftime('%s','now')*1000)",
  "INSERT OR IGNORE INTO domains (id, name, label, active, catch_all, status, stage, created_at) VALUES ('dom_d3','inactive.test','I',0,0,'verified',3,strftime('%s','now')*1000)",
  "INSERT OR IGNORE INTO domains (id, name, label, active, catch_all, status, stage, created_at) VALUES ('dom_d4','unverified.test','U',0,0,'unverified',3,strftime('%s','now')*1000)",
  "INSERT OR IGNORE INTO domains (id, name, label, active, catch_all, status, stage, created_at) VALUES ('dom_d5','nomailbox.test','N',1,0,'verified',3,strftime('%s','now')*1000)",
]);
const probeDom = d1("SELECT id FROM domains WHERE name='probe325.test'")[0].results[0].id;
const codes = async (domId) => ((await req('GET', `/api/addresses/domains/${domId}/diagnostics`, null, cookie)).data?.items ?? []).map((x) => x.code);
const expectCodes = async (domId, want, tag) => {
  const got = await codes(domId);
  ok(JSON.stringify(got) === JSON.stringify(want), tag, `got [${got}] want [${want}]`);
};
const domByName = (n) => d1(`SELECT id FROM domains WHERE name='${n}'`)[0].results[0].id;
await expectCodes(domByName('draft.test'), ['diagDraft'], 'diag: draft domain');
await expectCodes(domByName('verifying.test'), ['diagVerifying'], 'diag: verifying domain');
await expectCodes(domByName('inactive.test'), ['diagInactive'], 'diag: verified but inactive');
await expectCodes(domByName('unverified.test'), ['diagNotActive'], 'diag: unverified and inactive');
await expectCodes(domByName('nomailbox.test'), ['diagNoMailboxes'], 'diag: live but no mailbox');
await expectCodes(probeDom, ['diagNoMailYet'], 'diag: live+mailbox, no mail yet (with the exact address fix)');
d1("UPDATE addresses SET last_mail_at = ? WHERE id = ?", [now, aid]);
await expectCodes(probeDom, ['diagHealthyToday'], 'diag: fresh arrival → healthy today');
d1("UPDATE addresses SET last_mail_at = ? WHERE id = ?", [now - 3 * DAY, aid]);
await expectCodes(probeDom, ['diagStale'], 'diag: 3 days silent → stale');

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
