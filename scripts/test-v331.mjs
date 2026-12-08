#!/usr/bin/env node
// Cmail v3.3.1 — the honesty release E2E (fresh wrangler dev on :8787).
// Covers the four field reports at their roots:
//  1) the bell's badge counts each moment once (stream payload parsed +
//     boolean-typed; the client's known-id guard lives in the served code)
//  2) a real letter always rings (the quiet gate and its switch are gone;
//     the pipe waits for a truly active service worker)
//  3) the island is built from zero: the pill IS the closed island — the
//     expanded card does not EXIST (display:none) until it is opened
//  4) the version beside the logo is the build's own stamp (3.3.1)
// plus the cursor's new size dial (small / standard / large).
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
  return { status: res.status, data, setCookie: res.headers.get('set-cookie'), raw: res };
}
const cookieOf = (r) => r.setCookie ? r.setCookie.split(';')[0] : '';
const text = async (path) => (await fetch(BASE + path)).text();

// direct-D1 helper (the miniflare sqlite file), the way the 3.2.8 suite does it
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

// ---------- 0) boot: setup + admin ----------
console.log('\n== boot ==');
const status = await req('GET', '/api/setup/status');
ok(status.status === 200 && status.data?.version === '3.3.1', 'setup status reports 3.3.1 (the build stamp wins)', JSON.stringify(status.data?.version));
const init = await req('POST', '/api/setup/init', {});
ok(init.status === 200 && (init.data?.ok === true || init.data?.error === 'already_setup' || init.data?.error === 'already_done'), 'setup init', JSON.stringify(init.data));
SQLITE = findSqlite();
ok(!!SQLITE, 'local D1 sqlite located', SQLITE);

const reg = await req('POST', '/api/setup/admin', { username: 'erfan331', password: 'Test-Local-1234' });
let adminCookie = cookieOf(reg);
if (!adminCookie || reg.data?.ok !== true) {
  const lg = await req('POST', '/api/auth/login', { username: 'erfan331', password: 'Test-Local-1234' });
  adminCookie = cookieOf(lg);
  ok(lg.status === 200 && lg.data?.ok, 'admin signed in (already-setup DB)');
} else ok(true, 'admin created');

// ---------- 1) the served bundles carry the fixes ----------
console.log('\n== served source: the four fixes ==');
const playerSrc = await text('/assets/js/player.js?v=331');
ok(playerSrc.includes('island__pillx') && playerSrc.includes('island__face'), 'player: the pill carries its own X + face');
ok(!playerSrc.includes('island__clip'), 'player: the clip-row trick is gone');
ok(playerSrc.includes('setExpanded(!expanded)'), 'player: the pill tap toggles');
ok(playerSrc.includes("removeEventListener('pointerdown', offOut"), 'player: the outside press is unwired on close');

const css = await text('/assets/css/app.css?v=331');
ok(css.includes('width: max-content'), 'css: the island wrapper is content-sized');
ok(css.includes('.island.is-open .island__full { display: block'), 'css: the card exists only while open');
ok(!css.includes('grid-template-rows: 0fr'), 'css: the 0fr collapse trick is gone');
ok(!css.includes('island__clip'), 'css: no clip row anywhere');
ok(css.includes('island__pillx') && css.includes('islandCardIn') && css.includes('islandCardOut'), 'css: the pill + the card animations');
ok(css.includes('--cur-scale'), 'css: the cursor scale variable');

const notifySrc = await text('/assets/js/notify.js?v=331');
ok(!notifySrc.includes('bgOnly') && !notifySrc.includes('LS_BG'), 'notify: the quiet gate is gone');
ok(notifySrc.includes('serviceWorker.ready'), 'notify: the pipe waits for an active worker');
ok(!notifySrc.includes('force = false'), 'notify: no force bypass left');

const bellSrc = await text('/assets/js/bell.js?v=331');
ok(bellSrc.includes('const known = (data.events ?? []).some'), 'bell: the known-id guard guards the badge');

const cursorsSrc = await text('/assets/js/cursors.js?v=331');
ok(cursorsSrc.includes('CURSOR_SIZES') && cursorsSrc.includes('applyCursorSize'), 'cursors: the size dial exists');

const settingsSrc = await text('/assets/js/views/settings.js?v=331');
ok(settingsSrc.includes('cursorSizeT') && settingsSrc.includes('CURSOR_SIZES'), 'settings: the size dial row');
ok(!settingsSrc.includes('setBgOnly') && !settingsSrc.includes('bgOnly'), 'settings: the quiet switch row is gone');

const appSrc = await text('/assets/js/app.js?v=331');
ok(appSrc.includes('applyCursorSize'), 'app boot: the size dial lands before paint');

const indexHtml = await text('/index.html');
ok(indexHtml.includes('id="pb-ver">3.3.1<'), 'index: the version chip is stamped 3.3.1');

// ---------- 2) the live wire speaks the /bell shape ----------
console.log('\n== the stream payload shape ==');
const controller = new AbortController();
const streamRes = await fetch(BASE + '/api/admin/stream', {
  headers: { cookie: adminCookie, accept: 'text/event-stream' },
  signal: controller.signal,
});
ok(streamRes.status === 200 && (streamRes.headers.get('content-type') || '').includes('event-stream'), 'stream opens (admin only)');

// a moment written AFTER the stream connected — the wire must carry it
const at = Date.now();
d1([{ sql: "INSERT INTO events (id, kind, data, created_at) VALUES (?, ?, ?, ?)",
     p: ['evt_331shape', 'mail_in', JSON.stringify({ id: 'm_331shape', from: 'Ali <ali@test.local>', subject: 'v331 shape', addr: 'news331@test.local' }), at] }]);

let frame = null;
try {
  const reader = streamRes.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline && !frame) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const m = buf.match(/id: ([^\n]+)\ndata: (.+)\n\n/);
    if (m) frame = { id: m[1], data: JSON.parse(m[2]) };
  }
} catch { /* timeout — frame stays null */ }
controller.abort();

ok(!!frame, 'the wire delivered the fresh moment', 'timeout');
if (frame) {
  ok(frame.data.id === 'evt_331shape', 'the wire names the moment', frame.data.id);
  ok(typeof frame.data.data === 'object' && frame.data.data?.subject === 'v331 shape', 'the papers arrive PARSED (an object, not a string)', typeof frame.data.data);
  ok(typeof frame.data.seen === 'boolean', '`seen` arrives a real boolean', typeof frame.data.seen);
  ok(typeof frame.data.at === 'number' && frame.data.at > 0, '`at` rides as a number');
  // and the /bell feed speaks the SAME shape for the same moment
  const bell = await req('GET', '/api/admin/bell', null, adminCookie);
  const row = (bell.data?.events ?? []).find((e) => e.id === 'evt_331shape');
  ok(!!row, 'the /bell feed carries the moment');
  ok(row && typeof row.data === 'object' && typeof row.seen === 'boolean', 'both doors speak ONE shape');
}

// the badge math: the moment is unseen in the feed, exactly once
const bell2 = await req('GET', '/api/admin/bell', null, adminCookie);
const shapeRows = (bell2.data?.events ?? []).filter((e) => e.id === 'evt_331shape');
ok(shapeRows.length === 1 && !shapeRows[0].seen, 'the moment exists ONCE, unseen', JSON.stringify(shapeRows.length));
d1([{ sql: "DELETE FROM events WHERE id = 'evt_331shape'" }]);

// ---------- 3) the island + the cursor, live in a browser ----------
console.log('\n== the island, live ==');
const { chromium } = await import('playwright');
// a tiny valid wav (RIFF/PCM 8 kHz mono, ~100 silent samples), built here
const sr = 8000, n = 100;
const hdr = Buffer.alloc(44);
hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + n, 4); hdr.write('WAVE', 8);
hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22);
hdr.writeUInt32LE(sr, 24); hdr.writeUInt32LE(sr, 28); hdr.writeUInt16LE(1, 32); hdr.writeUInt16LE(8, 34);
hdr.write('data', 36); hdr.writeUInt32LE(n, 40);
const wav = 'data:audio/wav;base64,' + Buffer.concat([hdr, Buffer.alloc(n, 128)]).toString('base64');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'fa-IR' });
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(600);

const r1 = await page.evaluate(async (wav) => {
  const m = await import('/assets/js/player.js?v=t331');
  m.playTrack({
    url: wav, title: 'آهنگ ۳۳۱.mp3', subtitle: 'فرستندهٔ نامه',
    mail: { from: 'علی · ali@test.local', subject: 'نامهٔ ۳۳۱', date: Date.now() },
  });
  const el = document.getElementById('audio-island');
  const pill = el?.querySelector('.island__mini');
  const card = el?.querySelector('.island__full');
  return {
    exists: !!el,
    inClass: el?.classList.contains('is-in'),
    openAtArrival: el?.classList.contains('is-open'),
    pillW: pill ? Math.round(pill.getBoundingClientRect().width) : 0,
    islandW: el ? Math.round(el.getBoundingClientRect().width) : 0,
    cardDisplay: card ? getComputedStyle(card).display : null,
    pillX: !!el?.querySelector('.island__pillx'),
    miniTitle: el?.querySelector('.island__mini .island__title')?.textContent?.trim(),
    subject: el?.querySelector('.island__misubject')?.textContent?.trim(),
    stripHidden: el?.querySelector('.island__mailinfo')?.hidden,
  };
}, wav);
ok(r1.exists && r1.inClass, 'the island builds and rises');
ok(r1.openAtArrival === false, 'collapsed at arrival');
ok(r1.pillW > 80 && r1.pillW < 380, `the pill is content-sized (${r1.pillW}px — never the page)`);
ok(r1.islandW <= r1.pillW + 2, `the wrapper shrink-wraps the pill (${r1.islandW}px)`);
ok(r1.cardDisplay === 'none', 'THE FIX: the expanded card does not exist while closed');
ok(r1.pillX, 'the pill carries its own X');
ok(r1.miniTitle === 'آهنگ ۳۳۱.mp3', 'the pill names the track');
ok(r1.stripHidden === false && r1.subject === 'نامهٔ ۳۳۱', "the letter's papers ride along");

const r2 = await page.evaluate(() => {
  const el = document.getElementById('audio-island');
  el.querySelector('.island__mini').click();
  const card = el.querySelector('.island__full');
  return {
    openNow: el.classList.contains('is-open'),
    cardDisplayNow: getComputedStyle(card).display,
    cardW: Math.round(card.getBoundingClientRect().width),
  };
});
ok(r2.openNow && r2.cardDisplayNow === 'block', 'the pill tap opens the card the same tick');
ok(r2.cardW >= 300 && r2.cardW <= 440, `the card is a bounded panel (${r2.cardW}px)`);

const r3 = await page.evaluate(async () => {
  const el = document.getElementById('audio-island');
  el.querySelector('.island__chevron').click();
  const card = el.querySelector('.island__full');
  const openAfterChevron = el.classList.contains('is-open');
  // the one graceful breath out (≤ 230 ms), then the card unmounts
  await new Promise((r) => setTimeout(r, 320));
  return {
    openAfterChevron,
    cardDisplayAfter: getComputedStyle(card).display,
    cardStillThere: el.contains(card) && card.offsetParent !== null,
  };
});
ok(r3.openAfterChevron === false, 'the chevron returns the pill the same tick');
ok(r3.cardDisplayAfter === 'none', 'after the closing breath, the card is gone');

const r4 = await page.evaluate(async () => {
  const el = document.getElementById('audio-island');
  // expand again, then press OUTSIDE the island — the card stands down
  el.querySelector('.island__mini').click();
  const openNow = el.classList.contains('is-open');
  await new Promise((r) => setTimeout(r, 80)); // the listener rides its own tick
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  const openAfterOutside = el.classList.contains('is-open');
  await new Promise((r) => setTimeout(r, 320));
  const card = el.querySelector('.island__full');
  return {
    openNow,
    openAfterOutside,
    cardAfterOutside: card ? getComputedStyle(card).display : 'removed',
  };
});
ok(r4.openNow && r4.openAfterOutside === false, 'a press outside collapses the island');
ok(r4.cardAfterOutside === 'none' || r4.cardAfterOutside === 'removed', 'and the card unmounts after its breath');

const r5 = await page.evaluate(() => {
  const el = document.getElementById('audio-island');
  el.querySelector('.island__pillx').click();
  return !document.getElementById('audio-island');
});
ok(r5, "the pill's own X retires the island");

console.log('\n== the cursor size dial, live ==');
const c1 = await page.evaluate(async () => {
  const m = await import('/assets/js/cursors.js?v=t331');
  m.applyCursorSize('large');
  const savedScale = document.documentElement.style.getPropertyValue('--cur-scale').trim();
  const lsLarge = localStorage.getItem('cmail_cursor_size');
  m.applyCursor('orb');
  await new Promise((r) => setTimeout(r, 50));
  const dot = document.querySelector('.cur-fx__dot');
  const big = dot ? Math.round(dot.getBoundingClientRect().width) : 0;
  m.applyCursorSize('small');
  const small = dot ? Math.round(dot.getBoundingClientRect().width) : 0;
  const sizes = m.CURSOR_SIZES.map((s) => s.id);
  return { savedScale, lsLarge, big, small, sizes, on: document.documentElement.classList.contains('cur-fx-on') };
});
ok(c1.savedScale === '1.3' && c1.lsLarge === 'large', 'large lands on <html> and persists', JSON.stringify({ s: c1.savedScale, ls: c1.lsLarge }));
ok(c1.on, 'the design applies (the 3.3.0 rule still holds)');
ok(c1.big >= 32 && c1.big <= 36, `large measures ~34px (26 × 1.3) — got ${c1.big}px`);
ok(c1.small >= 18 && c1.small <= 22, `small measures ~20px (26 × 0.78) — got ${c1.small}px`);
ok(c1.sizes.join(',') === 'small,standard,large', 'one standard range: small · standard · large');
await page.evaluate(() => localStorage.removeItem('cmail_cursor_size'));

await browser.close();

console.log(`\nv3.3.1 suite: ${pass} passed · ${fail} failed`);
process.exit(fail ? 1 : 0);
