// Cmail — v3.3.3 functional round: the sending room guides, names its
// services, and hands every letter its honest paperwork.
// Run against a FRESH wrangler dev on :8787 (local D1 wiped first).
// Prints PASS/FAIL per check; exits non-zero on any failure.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} ${extra}`); }
}

async function req(method, path, body, useCookie) {
  const fire = () => fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(useCookie ? { cookie: useCookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let res;
  try { res = await fire(); }
  catch (e) {
    if (String(e?.cause ?? e).includes('other side closed')) res = await fire();
    else throw e;
  }
  let data = null;
  try { data = await res.json(); } catch { /* non-json */ }
  return { status: res.status, data, headers: res.headers, setCookie: res.headers.get('set-cookie') };
}

function d1(sql) {
  const out = execSync(`npx wrangler d1 execute cmail-db --local --json --command "${sql.replace(/\$/g, '\\$')}"`, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  const j = JSON.parse(out.slice(out.indexOf('[')));
  return j?.[0]?.results ?? [];
}

function cookieOf(r) { return r.setCookie ? r.setCookie.split(';')[0] : ''; }

const PW = 'Via-Picker-99';

// ---------- boot: schema, then admin ----------
const init = await req('POST', '/api/setup/init', null);
ok('schema init', init.data?.ok === true, JSON.stringify(init.data).slice(0, 120));
const create = await req('POST', '/api/setup/admin', { username: 'erfan', password: PW });
ok('setup/admin accepts the admin', create.data?.ok === true, JSON.stringify(create.data).slice(0, 100));
const lg = await req('POST', '/api/auth/login', { username: 'erfan', password: PW });
const ck = cookieOf(lg);
ok('login sets a session', !!ck, JSON.stringify(lg.data).slice(0, 80));

// ---------- the deliverability paperwork is really in the bundle ----------
const bundle = readFileSync('worker.js', 'utf8');
ok('the bundle carries the Message-ID header builder', bundle.includes('Message-ID'), '');
ok('the bundle carries the X-Mailer mark', bundle.includes('X-Mailer'), '');
ok('the bundle stamps 3.3.3', bundle.includes('3.3.3'), '');

// ---------- three identities, two on the SAME domain (the picker's case) ----------
const put = await req('PUT', '/api/admin/settings', {
  sending_identities: [
    { provider: 'brevo', from_email: 'hello@mydomain.com', from_name: 'Cmail News', api_key: 'brevo-fake-key-0001' },
    { provider: 'brevo', from_email: 'news@mydomain.com', from_name: 'Cmail Digest', api_key: 'brevo-fake-key-0002' },
    { provider: 'resend', from_email: 'news@other.org', api_key: 're-fake-key-0003' },
  ],
}, ck);
ok('PUT sending_identities accepts three identities', put.data?.ok === true, JSON.stringify(put.data).slice(0, 120));

const sd = await req('GET', '/api/emails/sendable-domains', null, ck);
ok('sendable-domains answers the two domains', JSON.stringify(sd.data?.domains) === JSON.stringify(['mydomain.com', 'other.org']),
  JSON.stringify(sd.data).slice(0, 140));
const senders = sd.data?.senders ?? [];
ok('sendable-domains senders carry their ids (3 faces, no keys)',
  senders.length === 3 && senders.every((x) => typeof x.id === 'string' && x.id && !('api_key' in x)),
  JSON.stringify(senders).slice(0, 200));
const sameDom = senders.filter((x) => x.from_email.endsWith('@mydomain.com'));
ok('both mydomain.com senders are listed for the picker', sameDom.length === 2, JSON.stringify(sameDom));

// ---------- /send with an EXPLICIT identity ----------
const uidRow = d1("SELECT id FROM users LIMIT 1")[0];
const t = Date.now();
d1(`INSERT INTO addresses (id, user_id, address, kind, created_at) VALUES ('addr_bad', '${uidRow.id}', 'ghost@nowhere.io', 'permanent', ${t}) ON CONFLICT(id) DO NOTHING`);
d1(`INSERT INTO addresses (id, user_id, address, kind, created_at) VALUES ('addr_ok', '${uidRow.id}', 'me@mydomain.com', 'permanent', ${t}) ON CONFLICT(id) DO NOTHING`);

const badSend = await req('POST', '/api/emails/send', {
  from_address_id: 'addr_bad', to: 'friend@example.com', subject: 'x', text: 'hello',
}, ck);
ok('a mailbox on an unregistered domain is refused BEFORE the provider',
  badSend.status === 400 && badSend.data?.error === 'domain_not_sending' && badSend.data?.detail === 'mydomain.com, other.org',
  JSON.stringify(badSend.data).slice(0, 160));

// the id of a DIFFERENT-domain identity must never carry mydomain's letter —
// and a stale id falls back to the domain match, never to a cross-domain send
const otherId = senders.find((x) => x.from_email.endsWith('@other.org'))?.id;
const crossSend = await req('POST', '/api/emails/send', {
  from_address_id: 'addr_ok', identity_id: otherId, to: 'friend@example.com', subject: 'cross', text: 'no cross',
}, ck);
ok('an other-domain identity_id is refused for this mailbox',
  crossSend.status === 400 && crossSend.data?.error === 'domain_not_sending',
  JSON.stringify(crossSend.data).slice(0, 160));

const staleSend = await req('POST', '/api/emails/send', {
  from_address_id: 'addr_ok', identity_id: 'ident_missing_forever', to: 'friend@example.com', subject: 'stale', text: 'stale id falls back',
}, ck);
ok('a stale identity_id falls back to the domain match and still reaches the provider (502 on the fake key)',
  staleSend.status === 502 && staleSend.data?.error === 'send_failed',
  JSON.stringify(staleSend.data).slice(0, 160));

const goodSend = await req('POST', '/api/emails/send', {
  from_address_id: 'addr_ok', to: 'friend@example.com', subject: 'via test', text: 'hello from the via row',
}, ck);
ok('a registered-domain mailbox passes the gate and hits the provider (send_failed 502 on the fake key)',
  goodSend.status === 502 && goodSend.data?.error === 'send_failed',
  JSON.stringify(goodSend.data).slice(0, 160));

// ---------- the API check still answers for a fresh (unsaved) identity ----------
const chk = await req('POST', '/api/admin/send-check', {
  provider: 'brevo', from_email: 'hello@mydomain.com', api_key: 'brevo-fake-key-0001',
}, ck);
const c0 = chk.data?.check ?? {};
ok('send-check answers ok:true with a check object', chk.status === 200 && chk.data?.ok === true && typeof c0 === 'object',
  JSON.stringify(chk.data).slice(0, 160));

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
