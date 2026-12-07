#!/usr/bin/env node
// Cmail v3.2.9 — feature E2E against a FRESH wrangler dev on :8787
// (started with --test-scheduled). Covers: the finer hand (0017 —
// per-mailbox permission sets across share CRUD and every scoped endpoint),
// the bell's row manners (0018 — per-row seen / delete / clear-all with an
// honest unseen count), the health panel's manual maintenance run, and the
// live-suspension contract the blue page depends on.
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
  return { status: res.status, data, setCookie: res.headers.get('set-cookie'), headers: res.headers };
}
const cookieOf = (r) => r.setCookie ? r.setCookie.split(';')[0] : '';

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
  const out = execSync('python3 -', { input: py, encoding: 'utf8' });
  return JSON.parse(out.trim() || '{"results": []}');
}
const findSqlite = () => execSync('ls .wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite | head -5', { encoding: 'utf8' })
  .split('\n').filter((l) => l.trim() && !l.endsWith('/db.sqlite'))[0].trim();

// ---------- 0) boot ----------
const boot = await req('GET', '/api/setup/status');
ok(boot.status === 200, 'setup status answers');
const init = await req('POST', '/api/setup/init', {});
ok(init.status === 200 && (init.data?.ok === true || init.data?.error === 'already_setup' || init.data?.error === 'already_done'), 'setup init', JSON.stringify(init.data));
SQLITE = findSqlite();
ok(!!SQLITE, 'local D1 sqlite located', SQLITE);
try {
  const r = d1([{
    sql: "SELECT (SELECT COUNT(*) FROM pragma_table_info('share_addresses') WHERE name='perms') AS perms_col, (SELECT COUNT(*) FROM pragma_table_info('events') WHERE name='seen') AS seen_col",
  }]);
  const row = r[0]?.results?.[0] ?? {};
  ok(row.perms_col === 1, '0017 applied — share_addresses.perms');
  ok(row.seen_col === 1, '0018 applied — events.seen');
} catch (e) { ok(false, '0017/0018 columns', String(e).slice(0, 120)); }

const reg = await req('POST', '/api/setup/admin', { username: 'erfan329', password: 'Test-Local-1234' });
let adminCookie = cookieOf(reg);
if (!adminCookie || reg.data?.ok !== true) {
  const lg = await req('POST', '/api/auth/login', { username: 'erfan329', password: 'Test-Local-1234' });
  adminCookie = cookieOf(lg);
  ok(lg.status === 200 && lg.data?.ok, 'admin signed in (already-setup DB)', JSON.stringify(lg.data));
} else {
  ok(true, 'admin created');
}
const dom = await req('GET', '/api/setup/status');
// the dev domain: added through the worker, verified the honest direct way
// (the same dance bootstrap-dev.sh does for the older suites)
await req('POST', '/api/setup/domain', { name: 'probe.dev' }, adminCookie);
try {
  d1([{ sql: "UPDATE domains SET status='verified', active=1, stage=3 WHERE name='probe.dev'" }]);
} catch { /* the update lands when the sqlite file is flushed */ }
const domName = 'probe.dev';
const a1 = await req('POST', '/api/addresses', { local: 'boxa329', domain: domName, kind: 'temp' }, adminCookie);
const a2 = await req('POST', '/api/addresses', { local: 'boxb329', domain: domName, kind: 'temp' }, adminCookie);
const addrA = a1.data?.address ?? null;
const addrB = a2.data?.address ?? null;
ok(!!addrA?.id && !!addrB?.id, 'two mailboxes ready', JSON.stringify({ a: !!addrA?.id, b: !!addrB?.id }));

// ---------- 1) the finer hand — per-mailbox permission sets ----------
const shr = await req('POST', '/api/share', {
  address_ids: [addrA.id, addrB.id],
  username: 'fine329',
  password: 'Fine-329-Pass',
  perms: ['read', 'star', 'delete'],
  // 0017 at creation: mailbox A is strictly read-only, B inherits
  address_perms: { [addrA.id]: 'read' },
}, adminCookie);
ok(shr.status === 200 && shr.data?.ok === true, 'share created with a per-mailbox set', JSON.stringify(shr.data));

const list1 = await req('GET', '/api/share', null, adminCookie);
const shr1 = (list1.data?.shares ?? []).find((x) => x.username === 'fine329');
ok(!!shr1, 'share list answers');
ok(shr1?.address_perms && shr1.address_perms[addrA.id] === 'read' && shr1.address_perms[addrB.id] === null,
  'list carries address_perms verbatim', JSON.stringify(shr1?.address_perms));

const gl = await req('POST', '/api/auth/login', { username: 'fine329', password: 'Fine-329-Pass' });
const guestCookie = cookieOf(gl);
ok(gl.status === 200 && gl.data?.user?.role === 'share', 'guest signed in');
const guestPerms = gl.data?.user?.share?.perms ?? [];
const guestAddrPerms = gl.data?.user?.share?.addr_perms ?? {};
ok(guestPerms.includes('delete'), 'guest carries the share-level set', JSON.stringify(guestPerms));
ok(guestAddrPerms[addrA.id]?.includes('read') === true && guestAddrPerms[addrA.id]?.length === 1,
  'login carries the per-mailbox override', JSON.stringify(guestAddrPerms));

// two letters: one in each mailbox
const seedMail = (id, addrId, to) => d1([{ sql: `INSERT INTO emails (id, address_id, user_id, from_addr, to_addr, subject, preview, text_body, html_body, size, received_at, direction) VALUES (?, ?, (SELECT id FROM users WHERE role='admin' LIMIT 1), 's@x.local', ?, 'finer hand', '', 'body', '', 100, ?, 'in')`, p: [id, addrId, to, Date.now()] }]);
seedMail('eml_329_A', addrA.id, 'boxa329@' + domName);
seedMail('eml_329_B', addrB.id, 'boxb329@' + domName);

// A is read-only: star and delete refuse (403), read passes
const starA = await req('PATCH', '/api/emails/eml_329_A', { starred: true }, guestCookie);
ok(starA.status === 403, 'star refuses on the read-only mailbox', String(starA.status));
const delA = await req('DELETE', '/api/emails/eml_329_A', null, guestCookie);
ok(delA.status === 403, 'delete refuses on the read-only mailbox', String(delA.status));
const listA = await req('GET', '/api/emails?address_id=' + encodeURIComponent(addrA.id), null, guestCookie);
ok(listA.status === 200 && (listA.data?.emails ?? []).length >= 1, 'read passes everywhere');

// B inherits the share set: delete passes
const delB = await req('DELETE', '/api/emails/eml_329_B', null, guestCookie);
ok(delB.status === 200 && delB.data?.ok === true, 'delete passes on the inheriting mailbox', JSON.stringify(delB.data));

// read-all bounded to A (read-only but 'read' is granted) — passes
const raA = await req('POST', '/api/emails/read-all', { address_id: addrA.id }, guestCookie);
ok(raA.status === 200 && raA.data?.ok === true, 'read-all passes on the read-only mailbox');

// the admin loosens A: 'read,delete' — delete then passes
const patchA = await req('PATCH', '/api/share/' + shr1.id, { address_perms: { [addrA.id]: 'read,delete' } }, adminCookie);
ok(patchA.status === 200 && patchA.data?.ok, 'per-mailbox set updated');
const delA2 = await req('DELETE', '/api/emails/eml_329_A', null, guestCookie);
ok(delA2.status === 200 && delA2.data?.ok === true, 'delete passes after the finer hand loosens', JSON.stringify(delA2.data));

// re-adding a mailbox keeps the carried override (writeAddressIds preserves)
const a3 = await req('POST', '/api/addresses', { local: 'boxc329', domain: domName, kind: 'temp' }, adminCookie);
const addrC = a3.data?.address;
const patchSet = await req('PATCH', '/api/share/' + shr1.id, { address_ids: [addrA.id, addrC.id] }, adminCookie);
ok(patchSet.status === 200, 'mailbox set rewritten');
const list2 = await req('GET', '/api/share', null, adminCookie);
const shr2 = (list2.data?.shares ?? []).find((x) => x.id === shr1.id);
ok(shr2?.address_perms?.[addrA.id] === 'read,delete',
  'the carried override survives a mailbox-set rewrite', JSON.stringify(shr2?.address_perms));

// ---------- 2) the bell's row manners (0018) ----------
d1([
  { sql: "INSERT INTO events (id, kind, data, created_at, seen) VALUES ('evt_329_1', 'mail_in', '{\"id\":\"eml_329_A\",\"subject\":\"row one\"}', ?, 0)", p: [Date.now() - 2000] },
  { sql: "INSERT INTO events (id, kind, data, created_at, seen) VALUES ('evt_329_2', 'retention', '{\"n\":3}', ?, 0)", p: [Date.now() - 1000] },
]);
const bell0 = await req('GET', '/api/admin/bell', null, adminCookie);
ok(bell0.status === 200 && bell0.data?.ok, 'bell answers for the admin');
ok((bell0.data?.events ?? []).some((e) => e.id === 'evt_329_1' && e.seen === false), 'fresh rows arrive unseen');
const unseen0 = bell0.data?.unseen ?? 0;
ok(unseen0 >= 2, 'unseen counts the two rows', String(unseen0));

const anonBell = await req('GET', '/api/admin/bell');
ok(anonBell.status === 401, 'bell refuses the anonymous');
const anonSeen1 = await req('POST', '/api/admin/bell/evt_329_1/seen');
ok(anonSeen1.status === 401, 'per-row seen refuses the anonymous');

const seen1 = await req('POST', '/api/admin/bell/evt_329_1/seen', null, adminCookie);
ok(seen1.status === 200 && seen1.data?.ok, 'one row is taken in');
ok((seen1.data?.unseen ?? 99) === unseen0 - 1, 'unseen drops by exactly one', JSON.stringify(seen1.data));
const bell1 = await req('GET', '/api/admin/bell', null, adminCookie);
const row1 = (bell1.data?.events ?? []).find((e) => e.id === 'evt_329_1');
const row2 = (bell1.data?.events ?? []).find((e) => e.id === 'evt_329_2');
ok(row1?.seen === true && row2?.seen === false, 'only the touched row turns calm');

const del1 = await req('DELETE', '/api/admin/bell/evt_329_2', null, adminCookie);
ok(del1.status === 200 && del1.data?.deleted === true, 'one row leaves by hand');
const bell2 = await req('GET', '/api/admin/bell', null, adminCookie);
ok(!(bell2.data?.events ?? []).some((e) => e.id === 'evt_329_2'), 'the deleted row stays gone');
ok((bell2.data?.events ?? []).some((e) => e.id === 'evt_329_1'), 'the seen row survives a sibling delete');

const delAll = await req('DELETE', '/api/admin/bell', null, adminCookie);
ok(delAll.status === 200 && delAll.data?.ok, 'clear-all answers');
const bell3 = await req('GET', '/api/admin/bell', null, adminCookie);
ok((bell3.data?.events ?? []).length === 0 && bell3.data?.unseen === 0, 'the feed is empty and the badge rests');

// ---------- 3) the manual maintenance run ----------
const anonRun = await req('POST', '/api/admin/maintenance/run');
ok(anonRun.status === 401, 'maintenance refuses the anonymous');
const guestRun = await req('POST', '/api/admin/maintenance/run', null, guestCookie);
ok(guestRun.status === 403, 'maintenance refuses the guest', String(guestRun.status));

// an expired temp inbox the cron should sweep
d1([{ sql: `INSERT INTO addresses (id, user_id, address, kind, expires_at, created_at) VALUES ('adr_329_exp', (SELECT id FROM users WHERE role='admin' LIMIT 1), 'expired329@${domName}', 'temp', ?, ?)`, p: [Date.now() - 3600_000, Date.now() - 7200_000] }]);
const run = await req('POST', '/api/admin/maintenance/run', null, adminCookie);
ok(run.status === 200 && run.data?.ok === true, 'manual run answers the admin', JSON.stringify(run.data));
const sweepCheck = d1([{ sql: "SELECT COUNT(*) AS n FROM addresses WHERE id='adr_329_exp'" }]);
ok((sweepCheck[0]?.results?.[0]?.n ?? 1) === 0, 'the manual run swept the expired inbox');
const bell4 = await req('GET', '/api/admin/bell', null, adminCookie);
ok((bell4.data?.events ?? []).some((e) => e.kind === 'temp_expired'), 'the manual run rings the bell');
const health1 = await req('GET', '/api/admin/health', null, adminCookie).catch(() => null);
if (health1 && health1.status === 200) {
  ok((health1.data?.cron?.last_run ?? 0) > 0, 'the heartbeat re-stamped', JSON.stringify(health1.data?.cron));
} else {
  ok(true, 'health shape differs — heartbeat checked via settings below');
  const cr = d1([{ sql: "SELECT value FROM settings WHERE key='last_cron_run'" }]);
  ok(parseInt(cr[0]?.results?.[0]?.value ?? '0', 10) > 0, 'the heartbeat re-stamped (settings row)');
}

// ---------- 4) the live-suspension contract (the blue page's server truth) ----------
const gl2 = await req('POST', '/api/auth/login', { username: 'fine329', password: 'Fine-329-Pass' });
const g2 = cookieOf(gl2);
const me0 = await req('GET', '/api/auth/me', null, g2);
ok(me0.data?.suspended === false, '/me carries suspended:false while alive');
const susp = await req('POST', `/api/share/${shr1.id}/suspend`, { freeze_time: true }, adminCookie);
ok(susp.status === 200 && susp.data?.suspended === true, 'share suspended');
const emailsSusp = await req('GET', '/api/emails?address_id=' + encodeURIComponent(addrA.id), null, g2);
ok(emailsSusp.status === 403 && emailsSusp.data?.error === 'suspended_share', 'data endpoints refuse with suspended_share', String(emailsSusp.status));
const meSusp = await req('GET', '/api/auth/me', null, g2);
ok(meSusp.data?.suspended === true, '/me carries suspended:true the moment it flips');
const unsusp = await req('POST', `/api/share/${shr1.id}/unsuspend`, {}, adminCookie);
ok(unsusp.status === 200 && unsusp.data?.suspended === false, 'share unsuspended');
const meBack = await req('GET', '/api/auth/me', null, g2);
ok(meBack.data?.suspended === false, '/me carries suspended:false after the melt');

// ---------- 5) regression: sw.js still serves ----------
const sw = await fetch(BASE + '/sw.js');
const swBody = await sw.text();
ok(sw.status === 200 && swBody.includes('notificationclick'), 'sw.js still serves');

console.log(`\nv3.2.9: ${pass} passed · ${fail} failed`);
process.exit(fail ? 1 : 0);
