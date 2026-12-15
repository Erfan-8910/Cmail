// Cmail — v3.3.2 functional round: the send section speaks the provider's language.
// Run against a FRESH wrangler dev on :8787 (local D1 wiped first).
// Prints PASS/FAIL per check; exits non-zero on any failure.
import { execSync } from 'node:child_process';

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

const PW = 'Send-Check-99';

// ---------- boot: schema, then admin ----------
const init = await req('POST', '/api/setup/init', null);
ok('schema init', init.data?.ok === true, JSON.stringify(init.data).slice(0, 120));
const create = await req('POST', '/api/setup/admin', { username: 'erfan', password: PW });
ok('setup/admin accepts the admin', create.data?.ok === true, JSON.stringify(create.data).slice(0, 100));
const lg = await req('POST', '/api/auth/login', { username: 'erfan', password: PW });
const ck = cookieOf(lg);
ok('login sets a session', !!ck, JSON.stringify(lg.data).slice(0, 80));

// ---------- the gate before anything is configured ----------
let sd = await req('GET', '/api/emails/sendable-domains', null, ck);
ok('sendable-domains answers empty on a fresh install',
  sd.status === 200 && Array.isArray(sd.data?.domains) && sd.data.domains.length === 0 && Array.isArray(sd.data?.senders),
  JSON.stringify(sd.data).slice(0, 120));
let st = await req('GET', '/api/setup/status');
ok('sending_ready false on a fresh install', st.data?.sending_ready === false, JSON.stringify(st.data?.sending_ready));

// ---------- save two identities (two providers, two sender emails) ----------
const put = await req('PUT', '/api/admin/settings', {
  sending_identities: [
    { provider: 'brevo', from_email: 'Hello@MyDomain.com', from_name: 'Cmail News', api_key: 'brevo-fake-key-0001' },
    { provider: 'resend', from_email: 'news@other.org', api_key: 're-fake-key-0002' },
  ],
}, ck);
ok('PUT sending_identities accepts the list', put.data?.ok === true, JSON.stringify(put.data).slice(0, 120));

const gs = await req('GET', '/api/admin/settings', null, ck);
const idents = gs.data?.settings?.sending_identities ?? [];
ok('admin GET returns two sanitized identities',
  idents.length === 2 && idents.every((i) => i.key_set === true && !('api_key' in i) && i.from_email === i.from_email.toLowerCase()),
  JSON.stringify(idents).slice(0, 160));
ok('legacy mirror follows the first identity',
  gs.data?.settings?.sending_provider === 'brevo' && gs.data?.settings?.sending_from_email === 'hello@mydomain.com',
  JSON.stringify({ p: gs.data?.settings?.sending_provider, f: gs.data?.settings?.sending_from_email }));

// the keys must ride SEALED at rest — the raw strings never touch D1
const raw = d1("SELECT value FROM settings WHERE key = 'sending_identities'");
const stored = raw[0]?.value ?? '';
ok('keys are sealed (AES v1) inside the stored rows', stored.includes('v1.') && !stored.includes('brevo-fake-key-0001') && !stored.includes('re-fake-key-0002'), stored.slice(0, 80));

st = await req('GET', '/api/setup/status');
ok('sending_ready true once a service exists', st.data?.sending_ready === true && st.data?.sending_provider === 'brevo' && st.data?.sending_from === 'hello@mydomain.com',
  JSON.stringify(st.data).slice(0, 140));

sd = await req('GET', '/api/emails/sendable-domains', null, ck);
ok('sendable-domains lists both registered domains',
  JSON.stringify(sd.data?.domains) === JSON.stringify(['mydomain.com', 'other.org']),
  JSON.stringify(sd.data).slice(0, 120));

// ---------- /send: the domain gate, from the composer's seat ----------
const uidRow = d1("SELECT id FROM users LIMIT 1")[0];
const t = Date.now();
d1(`INSERT INTO addresses (id, user_id, address, kind, created_at) VALUES ('addr_bad', '${uidRow.id}', 'ghost@nowhere.io', 'permanent', ${t}) ON CONFLICT(id) DO NOTHING`);
d1(`INSERT INTO addresses (id, user_id, address, kind, created_at) VALUES ('addr_ok', '${uidRow.id}', 'me@mydomain.com', 'permanent', ${t}) ON CONFLICT(id) DO NOTHING`);

const badSend = await req('POST', '/api/emails/send', {
  from_address_id: 'addr_bad', to: 'friend@example.com', subject: 'x', text: 'hello',
}, ck);
ok('a mailbox on an unregistered domain is refused BEFORE the provider — with the honest sentence',
  badSend.status === 400 && badSend.data?.error === 'domain_not_sending' && badSend.data?.detail === 'mydomain.com, other.org',
  JSON.stringify(badSend.data).slice(0, 160));

// a registered-domain mailbox passes the gate and reaches the provider; the
// fake key earns an honest send_failed (502) — never a fake success
const goodSend = await req('POST', '/api/emails/send', {
  from_address_id: 'addr_ok', to: 'friend@example.com', subject: 'gate test', text: 'hello from the gate',
}, ck);
ok('a registered-domain mailbox passes the gate and hits the provider (send_failed 502 on the fake key)',
  goodSend.status === 502 && goodSend.data?.error === 'send_failed',
  JSON.stringify(goodSend.data).slice(0, 160));

// ---------- the API check ----------
const chk = await req('POST', '/api/admin/send-check', {
  provider: 'brevo', from_email: 'hello@mydomain.com', api_key: 'brevo-fake-key-0001',
}, ck);
const c0 = chk.data?.check ?? {};
ok('send-check answers ok:true with a check object', chk.status === 200 && chk.data?.ok === true && typeof c0 === 'object',
  JSON.stringify(chk.data).slice(0, 160));
if (c0.ran) {
  ok('send-check: the fake key is honestly rejected by the provider', c0.key_valid === false && !c0.registered,
    JSON.stringify(c0).slice(0, 160));
} else {
  console.log('NOTE  send-check could not reach the provider from this sandbox (network detail kept honestly)');
  ok('send-check reports the failure honestly with a detail', typeof c0.detail === 'string' && c0.detail.length > 0, JSON.stringify(c0).slice(0, 160));
}

// an identity the server already stores: check rides the stored sealed key
const chk2 = await req('POST', '/api/admin/send-check', { from_email: 'hello@mydomain.com' }, ck);
ok('send-check resolves a stored identity by sender email', chk2.status === 200 && chk2.data?.check?.provider === 'brevo',
  JSON.stringify(chk2.data).slice(0, 120));

// ---------- the legacy write folds into the identity store ----------
const leg = await req('PUT', '/api/admin/settings', {
  sending_provider: 'resend',
  sending_api_key: 'legacy-wizard-key-3',
  sending_from_email: 'wizard@legacy.dev',
  sending_from_name: 'Wizard',
}, ck);
ok('legacy settings PUT accepted (wizard path)', leg.data?.ok === true, JSON.stringify(leg.data).slice(0, 80));
const gs2 = await req('GET', '/api/admin/settings', null, ck);
const idents2 = gs2.data?.settings?.sending_identities ?? [];
ok('the wizard write folds into the identity list (three services now)',
  idents2.length === 3 && idents2.some((i) => i.from_email === 'wizard@legacy.dev' && i.provider === 'resend'),
  JSON.stringify(idents2).slice(0, 200));

// ---------- emptying the list empties the gate too ----------
const empty = await req('PUT', '/api/admin/settings', { sending_identities: [] }, ck);
ok('empty list accepted', empty.data?.ok === true, JSON.stringify(empty.data).slice(0, 80));
const gs3 = await req('GET', '/api/admin/settings', null, ck);
ok('an empty list mirrors none into the legacy provider',
  gs3.data?.settings?.sending_provider === 'none' && (gs3.data?.settings?.sending_identities ?? []).length === 0,
  JSON.stringify({ p: gs3.data?.settings?.sending_provider }).slice(0, 80));
const sd2 = await req('GET', '/api/emails/sendable-domains', null, ck);
ok('sendable-domains empty again', sd2.data?.domains?.length === 0, JSON.stringify(sd2.data).slice(0, 80));

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
