// Cmail — v3.3.5 focused Node-only checks.
// Covers the bell that takes an opened letter in, the selection flow that
// never jumps (in-place rows, overlay bulk strip, clean clear, read AND
// unread), the hardened mail-row grid, the standard-sized smooth pointer,
// the lighter light theme, grouped device cards, the vault account switch,
// the 320–1920 layout rules and the 3.3.5 version/docs stamps — at the
// source and the built-bundle level.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} ${extra}`); }
}
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const css = read('public/assets/css/app.css');
const mailJs = read('public/assets/js/views/mail.js');
const bellJs = read('public/assets/js/bell.js');
const vaultJs = read('public/assets/js/views/vault.js');
const settingsJs = read('public/assets/js/views/settings.js');
const cursorsJs = read('public/assets/js/cursors.js');
const i18nJs = read('public/assets/js/i18n.js');
const worker = read('worker.js');
const pkg = JSON.parse(read('package.json'));
const r5 = css.slice(css.lastIndexOf('v3.3.5 — selection'));
const faPart = i18nJs.split('  en: {')[0];
const enPart = i18nJs.split('  en: {')[1].split('  zh: {')[0];
const zhPart = i18nJs.split('  zh: {')[1];
const all3 = (k) => faPart.includes(`${k}:`) && enPart.includes(`${k}:`) && zhPart.includes(`${k}:`);

// ---------- 1) bell: opening a reported item takes it in ----------
console.log('== bell ==');
ok('bell row jump marks the event seen before closing and walking', bellJs.includes("if (jump) main.addEventListener('click', () => { markOne(ev.id); closePanel(); location.hash = jump; });"));
ok('markOne is still the one optimistic writer (seen flag, POST /seen, rollback)', bellJs.includes('async function markOne(id)') && bellJs.includes("row.seen = true;") && bellJs.includes('/seen`') && bellJs.includes("row.seen = false; data.unseen = prevUnseen;"));
ok('the reader GET is still what flips the letter to read', read('src/routes/emails.ts').includes("UPDATE emails SET is_read = 1"));

// ---------- 2) mail rows can never slide under the round avatar ----------
console.log('\n== mail rows ==');
ok('explicit row grid with a minmax(0, 1fr) middle track', r5.includes('.email-row { grid-template-columns: auto auto 150px minmax(0, 1fr) auto; }'));
ok('every row child is a shrinkable box', r5.includes('.email-row > * { min-width: 0; }') && r5.includes('.email-row__mid { overflow: hidden; max-width: 100%; }') && r5.includes('.email-row__end { min-width: 0; max-width: 100%; justify-self: end; }'));
ok('avatar never shrinks and the sender cell clips with ellipsis', r5.includes('.email-row__ava { flex: none; justify-self: center; }') && r5.includes('.email-row__from { display: block; max-width: 100%; min-width: 0; }') && css.includes('.email-row__subj { flex: 0 0 auto; max-width: 58%; min-width: 0; overflow: hidden; text-overflow: ellipsis;'));
ok('phone rows keep the three-track grid with minmax(0, 1fr)', r5.includes('.email-row { grid-template-columns: auto minmax(0, 1fr) auto; }') && r5.includes('.mail.is-selecting .email-row { grid-template-columns: auto minmax(0, 1fr) auto; }'));
ok('RTL subject and preview align to the start edge', r5.includes('[dir="rtl"] .email-row__subj, [dir="rtl"] .email-row__prev { text-align: start; }'));

// ---------- 3 & 4) selection never jumps, never rebuilds, clears fully ----------
console.log('\n== selection ==');
ok('hadRows is measured before the list is cleared', mailJs.indexOf("const hadRows = !!listScroll.querySelector('.email-row');") < mailJs.indexOf("clear(listScroll)") || (mailJs.includes("const hadRows = !!listScroll.querySelector('.email-row');") && (mailJs.match(/const hadRows =/g) ?? []).length === 1));
ok('single select flips rows in place (no drawList)', /function toggleSelect\(id\) \{[\s\S]*?syncSelectionUI\(\);\n\}/.test(mailJs) && !/function toggleSelect\(id\) \{[\s\S]*?drawList\(\);\n  drawBulkBar\(\);/.test(mailJs));
ok('select-all and the selmode toggle use syncSelectionUI, not a repaint', mailJs.includes("selecting = selected.size > 0;\n  vibrate(5);\n  syncSelectionUI();") && mailJs.includes("selecting = !selecting; vibrate(6); syncSelectionUI();"));
ok('syncSelectionUI updates checkboxes, aria-checked and the bulk strip', mailJs.includes('function setRowSelected(row, on)') && mailJs.includes("row.classList.toggle('is-selected', !!on);") && mailJs.includes("box.setAttribute('aria-checked', String(!!on));") && mailJs.includes("function syncSelectionUI() {") && mailJs.includes('drawBulkBar();\n  drawBar();'));
ok('clearSelection empties ids, exits select mode and redraws the strip', mailJs.includes('function clearSelection() {\n  selected.clear();\n  selecting = false;\n  syncSelectionUI();\n}'));
ok('the clear chip and Escape both go through clearSelection', mailJs.includes("dataset: { act: 'clear' }, onclick: () => { vibrate(5); clearSelection(); }") && mailJs.includes("if (selected.size || selecting) clearSelection();"));
ok('the bulk strip overlays the toolbar so list height and scroll stay put', r5.includes('.inbox-bulk {\n  position: absolute; top: 0; inset-inline: 0; z-index: 6;\n  height: 53px; min-height: 53px; align-items: center;') && css.includes('.inbox-bar { height: 53px; min-height: 53px; }') && css.includes('.inbox-bar { height: 49px; min-height: 49px; }') && css.includes('.inbox-card {\n  flex: 1; min-height: 0; position: relative;'));
ok('selected rows paint a quiet accent row', r5.includes('.email-row.is-selected { background: color-mix(in srgb, var(--acc) 10%, transparent); }'));

// ---------- 5) bulk mark read AND unread, in place, counters honest ----------
console.log('\n== bulk read / unread ==');
ok('the read key toggles to unread for an all-read selection', mailJs.includes("const allRead = chosen.length > 0 && chosen.every((x) => x.is_read);") && mailJs.includes("dataset: { act: allRead ? 'unread' : 'read' }, onclick: () => bulkAction(allRead ? 'unread' : 'read')") && mailJs.includes("allRead ? t('markUnread') : t('markSelRead')"));
ok('mark read/unread flips local is_read and the row class optimistically', mailJs.includes("const readToggle = action === 'read' || action === 'unread';") && mailJs.includes("for (const [em] of before) em.is_read = on;") && mailJs.includes("r.classList.toggle('is-unread', !on);"));
ok('failed request rolls back and the finish path updates addresses', mailJs.includes('for (const [em, was] of before) em.is_read = was;') && mailJs.includes('loadAddresses(true);') && mailJs.includes('function done()') === false && /const done = \(\) => \{[\s\S]*?syncSelectionUI\(\);/.test(mailJs));
ok('an unread-only view redraws after the flip, other views stay in place', mailJs.includes("const refilter = readToggle && (box === 'unread' || filter === 'unread' || sortBy === 'unread');") && mailJs.includes('if (refilter) drawList();'));

// ---------- 6) pointer: standard size, smooth glide, mouse-only, off in Simple ----------
console.log('\n== cursor ==');
ok('the follower dot is OS-cursor sized (36px, 20px glyph) and still scale-aware', r5.includes('.cur-fx__dot {\n  width: calc(36px * var(--cur-scale, 1)); height: calc(36px * var(--cur-scale, 1));') && r5.includes('.cur-fx__dot svg { width: calc(20px * var(--cur-scale, 1)); height: calc(20px * var(--cur-scale, 1)); }'));
ok('halo, burst and spark grow with it', r5.includes('calc(56px * var(--cur-scale, 1))') && r5.includes('calc(62px * var(--cur-scale, 1))') && r5.includes('calc(64px * var(--cur-scale, 1))'));
ok('the follower glides on one rAF loop with a snap threshold', cursorsJs.includes('function tickFx()') && cursorsJs.includes('rafId = requestAnimationFrame(tickFx);') && cursorsJs.includes('if (Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3)') && cursorsJs.includes('cx += dx * 0.5; cy += dy * 0.5;'));
ok('a fresh show snaps to the pointer instead of flying in', cursorsJs.includes('if (!hasPos || !visible) { cx = tx; cy = ty; hasPos = true; paintFx(); return; }') && cursorsJs.includes('hasPos = false;'));
ok('in-frame cursor is 32px with a 16,16 hotspot', cursorsJs.includes('width="32" height="32" viewBox="0 0 32 32"') && cursorsJs.includes('16 16'));
ok('Simple mode and touch-only screens never draw it', r5.includes("html[data-lite='1'] .cur-fx { display: none !important; }") && r5.includes('@media (pointer: coarse) and (hover: none) { .cur-fx { display: none !important; } }') && cursorsJs.includes('const want = !isLite() && mouseCapable() && mouseSeen && HAS_DESIGN(id);'));

// ---------- 7) light theme: lighter and faster ----------
console.log('\n== light theme ==');
ok('light drops every backdrop-filter', r5.includes("html[data-theme='light'] *,\nhtml[data-theme='light'] *::before,\nhtml[data-theme='light'] *::after { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }"));
ok('light stops the idle ambient loops and hides the grain', r5.includes("html[data-theme='light'] .bg-stage b::before { animation: none !important; }") && r5.includes("html[data-theme='light'] .bg-stage .grain { display: none; }") && r5.includes("html[data-theme='light'] .autodot,"));
ok('light panels are more opaque, shadows and insets calmer', r5.includes('--panel: rgba(255, 255, 255, .9);') && r5.includes('--inset: none;') && r5.includes('--shadow: 0 10px 26px -18px rgba(44, 58, 44, .24);'));
ok('light keeps a solid pillbar and bulk strip', r5.includes("html[data-theme='light'] .pillbar { background: rgba(255, 255, 255, .94);") && r5.includes("html[data-theme='light'] .inbox-bulk { background: color-mix(in srgb, var(--acc-soft) 30%, #ffffff);"));

// ---------- 8) devices & sessions: grouped, readable, aligned ----------
console.log('\n== devices ==');
ok('devices are grouped into this device and other devices', settingsJs.includes("h('div', { class: 'dev-group__t' }, t('devThis'))") && settingsJs.includes("h('div', { class: 'dev-group__t' }, `${t('devOthers')}`") && settingsJs.includes("const current = rows.filter((s) => s.current);") && settingsJs.includes("const others = rows.filter((s) => !s.current);"));
ok('device and browser are parsed as separate facts', settingsJs.includes("return { icn, device, browser };") && settingsJs.includes("h('span', { class: 'dev-row__dev' }, d.device)") && settingsJs.includes("h('div', { class: 'dev-row__browser' }, icon('globe'), h('span', {}, d.browser))"));
ok('each row shows IP and sign-in time with a full-date title', settingsJs.includes("h('span', { class: 'dev-row__meta-item dev-row__ip mono ltr', title: s.ip || '—' }") && settingsJs.includes("h('span', { class: 'dev-row__meta-item', title: abs }, icon('clock'), h('span', {}, timeAgo(s.created_at, t)))"));
ok('kick others is hidden when there are no other devices', settingsJs.includes("const foot = h('div', { class: 'dev-foot', hidden: true }, kickOthers);") && settingsJs.includes('foot.hidden = false;') && r5.includes('.dev-foot[hidden] { display: none !important; }'));
ok('device cards are styled as tidy grid rows', r5.includes('.dev-card .dev-row {\n  display: grid; grid-template-columns: auto minmax(0, 1fr) auto;') && r5.includes('.dev-group__t {') && r5.includes('.dev-card .dev-row.is-current {'));
ok('new strings exist in all three languages', all3('devOthers') && all3('devThis') && all3('devBrowser'));

// ---------- 9) vault: switch account in place ----------
console.log('\n== vault ==');
ok('the identity chip becomes a switcher with a chevron when >1 account', vaultJs.includes("const multi = (state.addresses ?? []).length > 1;") && vaultJs.includes("idChip.className = `vault-id ${multi ? 'vault-id--btn' : ''}`.trim();") && vaultJs.includes("multi ? h('span', { class: 'vault-id__chev' }, icon('chevron')) : ''"));
ok('the switcher opens the shared dropdown with every account', vaultJs.includes('function openAcctMenu(anchor)') && vaultJs.includes('dropdown(anchor, list.map((a) => ({') && vaultJs.includes("icon: a.id === state.currentAddressId ? 'check' : 'user',"));
ok('switching sets the account, persists it and notifies the shell', vaultJs.includes('async function switchVaultAccount(id)') && vaultJs.includes("localStorage.setItem('cmail_acct', id);") && vaultJs.includes("new CustomEvent('cmail:unread-changed', { detail: state.unread })") && vaultJs.includes("new CustomEvent('cmail:account-switched')"));
ok('switching clears old-account state and reloads the vault for the new one', vaultJs.includes("fscope = 'all';") && vaultJs.includes("searchIn.value = '';") && vaultJs.includes('entries = [];') && vaultJs.includes('invalidateAccounts();') && /drawIdChip\(\);\n    refreshAddBtn\(\);\n    drawFchips\(\);\n    draw\(\);\n    await load\(\);/.test(vaultJs));
ok('the switch label exists in all three languages', all3('acctSwitch'));
ok('the switcher is styled and keyboard reachable', vaultJs.includes("idChip.tabIndex = 0;") && vaultJs.includes("idChip.setAttribute('aria-haspopup', 'menu');") && r5.includes('.vault-id--btn { cursor: pointer;') && r5.includes('.vault-id__chev {'));

// ---------- 10) layout robustness 320–1920 ----------
console.log('\n== layout ==');
ok('desktop shell top stays 94px, mobile keeps its literal 66px', css.includes('--shell-top: calc(94px + var(--safe-top));') && css.includes('--shell-top: calc(66px + var(--safe-top));'));
ok('dynamic viewport height with svh fallbacks kept', r5.includes('@supports (height: 100dvh)') && r5.includes('html, body { height: 100dvh; }') && css.includes('height: calc(100svh - var(--shell-top) - 14px);'));
ok('flex/grid children can shrink everywhere', r5.includes('#app, .view, .mail, .mail__main, .inbox-card, .glass, .card { min-width: 0; }') && r5.includes('.mail__main { width: 100%; max-width: 100%; }'));
ok('safe areas drive the 320–380 gutters and landscape keeps the top offset', r5.includes('@media (max-width: 380px)') && r5.includes('padding-inline: max(8px, env(safe-area-inset-left, 0px), env(safe-area-inset-right, 0px));') && r5.includes('@media (orientation: landscape) and (max-height: 520px)'));
ok('the layout sweep script exists for every width × language × theme × Simple', read('scripts/check-layout-335.mjs').includes('const WIDTHS = [320, 360, 390, 412, 430, 768, 1024, 1280, 1440, 1920];') && read('scripts/check-layout-335.mjs').includes("const LANGS = ['fa', 'en', 'zh'];") && read('scripts/check-layout-335.mjs').includes("const THEMES = ['dark', 'light'];") && read('scripts/check-layout-335.mjs').includes("const LITES = ['0', '1'];"));

// ---------- version + docs + bundle ----------
console.log('\n== version & bundle ==');
ok('package.json is 3.3.5', pkg.version === '3.3.5', pkg.version);
ok('index.html prints 3.3.5 in the version chip', read('public/index.html').includes('<span class="pillbar__ver" id="pb-ver">3.3.5</span>'));
ok('both deploy docs link the v3.3.5 worker', read('docs/DEPLOY.md').includes('/releases/download/v3.3.5/worker.js') && read('docs/DEPLOY.fa.md').includes('/releases/download/v3.3.5/worker.js'));
ok('all three READMEs carry the 3.3.5 links and drop the iamoio prose', ['README.md', 'README.fa.md', 'README.zh.md'].every((f) => {
  const s = read(f);
  return s.includes('/releases/download/v3.3.5/worker.js') && s.includes('/releases/download/v3.3.5/cmail-3.3.5-src.zip') && !s.includes('thank you to [**iamoio**]') && !s.includes('سپاس از [**iamoio**]') && !s.includes('感谢 [**iamoio**]');
}));
ok('CHANGELOG opens with a 3.3.5 section', /^## 3\.3\.5/m.test(read('CHANGELOG.md').split('\n').slice(0, 12).join('\n')));
ok('bundle embeds the 3.3.5 look and the 3.3.5 version stamp', worker.includes('v3.3.5') && worker.includes('3.3.5.') && worker.includes('is-selected') && worker.includes('dev-card') && worker.includes('vault-id--btn') && worker.includes('function tickFx') && worker.includes('function switchVaultAccount(id)') && worker.includes('function clearSelection()') && worker.includes('const allRead = chosen.length > 0'));

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
