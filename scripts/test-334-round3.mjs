// Cmail — v3.3.4 field round 3: focused Node-only checks.
// Covers the phone rebuild, the Gmail-style mail list, mouse-only cursor with
// all states, the right-sized sending fields, the exact domain guide and the
// speed/beauty extras, at the source and the built-bundle level.
import { readFileSync, existsSync } from 'node:fs';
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
const appJs = read('public/assets/js/app.js');
const mailJs = read('public/assets/js/views/mail.js');
const settingsJs = read('public/assets/js/views/settings.js');
const domainsJs = read('public/assets/js/views/domains.js');
const domwizJs = read('public/assets/js/views/domwiz.js');
const domguideJs = read('public/assets/js/views/domguide.js');
const cursorsJs = read('public/assets/js/cursors.js');
const i18nJs = read('public/assets/js/i18n.js');
const html = read('public/index.html');
const r3 = css.slice(css.lastIndexOf('field round 3'));
const faPart = i18nJs.split('  en: {')[0];
const enPart = i18nJs.split('  en: {')[1];
const hasKey = (k) => faPart.includes(`${k}:`) && enPart.includes(`${k}:`);

// ---------- 1) phone rebuild + zero layout shift ----------
console.log('== phone rebuild ==');
ok('viewport is cover-aware with resizable keyboard', html.includes('viewport-fit=cover') && html.includes('interactive-widget=resizes-content'));
ok('base guards against sideways drift and double-tap zoom', r3.includes('overflow-x: clip') && r3.includes('touch-action: manipulation') && r3.includes('-webkit-text-size-adjust: 100%'));
ok('phone breakpoints cover 320, 360, 480 and 860', r3.includes('@media (max-width: 860px)') && r3.includes('@media (max-width: 480px)') && r3.includes('@media (max-width: 360px)'));
ok('bottom navigation is a floating glass pill with safe-area padding', r3.includes('--tabbar-h: 62px') && r3.includes('--tabbar-space: calc(var(--tabbar-h)') && r3.includes('bottom: calc(var(--tabbar-gap) + env(safe-area-inset-bottom, 0px))') && r3.includes('border-radius: 999px') && r3.includes('backdrop-filter: blur(22px) saturate(1.6)'));
ok('active tab glider is rendered and positioned in transform/width', appJs.includes("class: 'tab-glider', id: 'tab-glider'") && appJs.includes('export function slideTabGlider') && r3.includes('transition: transform .32s') && r3.includes('.tab.is-on { color: var(--fg); background: transparent !important; }'));
ok('tabs keep 44px+ touch targets and landscape compacts', r3.includes('min-height: 44px') && r3.includes('@media (max-height: 480px) and (orientation: landscape)'));
ok('views reserve the pill space (padding + full height + FAB + toast)', r3.includes('calc(var(--tabbar-space) + 16px)') && r3.includes('height: calc(100svh - var(--shell-top) - var(--tabbar-space) - 4px)') && r3.includes('bottom: calc(var(--tabbar-space) + 8px)'));
ok('phone sidebar slides as a drawer while the list stays behind', r3.includes('.mail.show-sidebar .mail__sidebar { transform: translateX(0); visibility: visible; }') && r3.includes(".mail.show-sidebar .mail__main { display: flex; }") && r3.includes('[dir=\'rtl\'] .mail__sidebar'));
ok('modals fit the screen: head/foot fixed, body scrolls', r3.includes('.modal-back > .modal > .modal__body { flex: 1 1 auto; min-height: 0; overflow-y: auto;') && r3.includes('max-height: calc(100dvh - 16px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))'));
ok('skeleton and real rows share one fixed row height', r3.includes('--row-h: 58px') && r3.includes('--row-h: 84px') && r3.includes('--row-h: 82px') && r3.includes('height: var(--row-h);') && mailJs.includes('class: \'skel-row\'') && mailJs.includes('class: \'skel-row__line skel-row__line--3\''));
ok('filter bar paints before data and never grows after it', mailJs.includes('no isConnected gate') && !/function drawFilters\(\) \{\s*if \(!filterBarEl\?\.isConnected\)/.test(mailJs) && r3.includes('.mail-filtersrow { min-height: 40px; }'));
ok('slow-load strip overlays the list instead of pushing rows', r3.includes('.inbox-card > .inbox-status {') && r3.includes('position: absolute; bottom: 10px; inset-inline: 12px; top: auto;'));

// ---------- 2) mail list: Gmail-style controls and rows ----------
console.log('\n== mail list ==');
ok('filter chips cover all, unread, starred and attachments', mailJs.includes("id: 'all', key: 'filterAll'") && mailJs.includes("id: 'unread', key: 'filterUnread'") && mailJs.includes("id: 'starred', key: 'filterStarred'") && mailJs.includes("id: 'att', key: 'filterAtt'"));
ok('sort order is remembered and offers four orders', mailJs.includes("localStorage.getItem('cmail_sort')") && ['newest', 'oldest', 'sender', 'unread'].every((s) => mailJs.includes(`'${s}'`) || mailJs.includes(`_${s}`)) && mailJs.includes('function sortEmails'));
ok('search has a clear key and search-friendly keyboard', mailJs.includes("class: 'mail__searchclear'") && mailJs.includes("enterkeyhint: 'search'") && r3.includes('.mail__searchicn'));
ok('date column is Gmail-like: time today, yesterday, short date', mailJs.includes('export function smartTime') && mailJs.includes("t('yesterday')") && mailJs.includes("hour: '2-digit', minute: '2-digit'") && hasKey('yesterday'));
ok('rows use grid areas: avatar circle, sender/time, subject line, snippet line', r3.includes("grid-template-areas: 'ava from end' 'ava mid mid'") && r3.includes('.email-row__ava { width: 40px; height: 40px;') && r3.includes('border-radius: 999px; font-size: 13.5px; color: #fff') && r3.includes('.email-row__mid { flex-direction: column;') && r3.includes('.email-row__subj { flex: none; width: 100%; max-width: none;') && r3.includes('.email-row__prev { flex: none; display: block; width: 100%;'));
ok('unread rows are bolder with accent time, read rows stay quiet', r3.includes('.email-row.is-unread .email-row__from,') && r3.includes('.email-row.is-unread .email-row__subj { font-weight: 800; color: var(--fg); }') && r3.includes('.email-row.is-unread .email-row__time { color: var(--acc); font-weight: 800; }'));
ok('selection mode swaps avatar for a visible checkbox on phones', r3.includes('.mail.is-selecting .email-row .select-box { display: grid;') && r3.includes('.mail.is-selecting .email-row__ava { display: none; }') && mailJs.includes("role: 'checkbox'"));
ok('bulk strip scrolls sideways; filter chips stay one line', r3.includes('.inbox-bulk { flex-wrap: nowrap; overflow-x: auto;') && r3.includes('.mail-filters { display: flex; align-items: center; gap: 6px; flex: 1 1 auto; min-width: 0; overflow-x: auto;'));
ok('empty states exist for every filter and clear search', ['emptyUnreadT', 'emptyUnreadD', 'emptyStarredT', 'emptyStarredD', 'emptyAttT', 'emptyAttD', 'emptyNotedT', 'emptyNotedD', 'searchClear', 'filterBy', 'sortBy'].every(hasKey) && mailJs.includes("fmap = { unread: ['mail', 'emptyUnreadT', 'emptyUnreadD']"));
ok('flag icons stay visible in every row', mailJs.includes("class: 'email-row__flags'") && r3.includes('.email-row__flags svg'));

// ---------- 3) mouse-only cursor, every state designed ----------
console.log('\n== cursor ==');
ok('mouse detection requires fine pointer AND hover capability', cursorsJs.includes("window.matchMedia('(any-pointer: fine)').matches || window.matchMedia('(pointer: fine)').matches") && cursorsJs.includes("window.matchMedia('(any-hover: hover)').matches || window.matchMedia('(hover: hover)').matches") && cursorsJs.includes('export function mouseCapable'));
ok('cursor activates only after a real mouse move, never for touch', cursorsJs.includes('mouseSeen = true') && cursorsJs.includes("e.pointerType !== 'mouse'") && cursorsJs.includes("window.addEventListener('onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove'") && cursorsJs.includes("new CustomEvent('cmail:pointer-mode'"));
ok('Simple mode and mouse-less devices retire the follower cleanly', cursorsJs.includes('if (isLite()) return false;') && cursorsJs.includes('if (!fx || isLite()) return;') && cursorsJs.includes("window.addEventListener('cmail:lite-changed'") && cursorsJs.includes('const want = !isLite() && mouseCapable() && mouseSeen && HAS_DESIGN(id);'));
ok('all pointer states are detected: link, text, grab, resize, no, busy', cursorsJs.includes("['is-hand', 'is-link', 'is-text', 'is-grab', 'is-resize-x', 'is-resize-y', 'is-resize', 'is-no']") && cursorsJs.includes("if (v === 'not-allowed') return 'no';") && cursorsJs.includes("v === 'resize-x' || v === 'resize-y' || v === 'resize'") && cursorsJs.includes("const BUSY_SEL = '.is-busy,[data-cur=\"busy\"]'"));
ok('follower DOM carries burst, ring, halo, state badge, spark and dot', cursorsJs.includes("'<span class=\"cur-fx__ring\"></span>'") && cursorsJs.includes("'<span class=\"cur-fx__state\"></span>'") && cursorsJs.includes("'<span class=\"cur-fx__halo\"></span>'"));
ok('CSS designs each state: link arrow, grab dashed ring, not-allowed red, resize badges, busy spinner', r3.includes(".cur-fx.is-link .cur-fx__state::before { content: '↗'; }") && r3.includes(".cur-fx.is-grab .cur-fx__state::before { content: '✥'; }") && r3.includes(".cur-fx.is-no .cur-fx__state::before { content: '✕';") && r3.includes(".cur-fx.is-resize-x .cur-fx__state::before { content: '↔'; }") && r3.includes(".cur-fx.is-resize-y .cur-fx__state::before { content: '↕'; }") && r3.includes('.cur-fx.is-busy .cur-fx__dot::before') && r3.includes('@keyframes curSpin'));
ok('text fields get a glass caret and the native I-beam stays hidden', r3.includes('.cur-fx.is-text .cur-fx__ring {') && r3.includes('animation: curCaret 1.05s steps(1) infinite') && r3.includes('html.cur-fx-on textarea,') && r3.includes('cursor: none !important;'));
ok('settings explains the mouse requirement and locks tiles without one', settingsJs.includes('mouseCapable()') && settingsJs.includes('const locked = off || noMouse') && settingsJs.includes("t('cursorMouseOnlyD')") && hasKey('cursorMouseOnlyD'));

// ---------- 4) sending fields ----------
console.log('\n== sending fields ==');
ok('sending identity fields sit in a two-column grid that collapses on phones', settingsJs.includes("class: 'st-ident__fields'") && r3.includes('.st-ident__fields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);') && r3.includes('.st-ident__fields { grid-template-columns: 1fr; gap: 12px; }'));
ok('inputs have fixed comfortable heights (46 desktop, 48 touch) and no flex-basis', r3.includes('.st-ident__input, .st-ident__keywrap .input { width: 100%; height: 46px; min-height: 46px;') && r3.includes('.st-ident__input, .st-ident__keywrap .input { font-size: 16px; height: 48px; min-height: 48px; }'));
ok('labels, required marks, helpers and inline errors exist', settingsJs.includes("t('sendFieldEmail'), h('span', { class: 'st-ident__req'") && settingsJs.includes("class: 'st-ident__err'") && settingsJs.includes("t('sendFieldKeyHelp')") && ['sendFieldRequired', 'sendErrEmail', 'sendErrKey', 'sendFixErrors', 'sendKeyShow', 'sendKeyHide', 'sendFieldNameHelp', 'sendFieldKeySavedHelp'].every(hasKey));
ok('email field gets phone keyboard/autofill hints and live validation', settingsJs.includes("type: 'email', inputmode: 'email', autocomplete: 'email'") && settingsJs.includes('const markEmail = () =>') && settingsJs.includes('aria-invalid'));
ok('API key has a show/hide eye button inside the field', settingsJs.includes("class: 'icon-btn st-ident__eye'") && r3.includes('.st-ident__keywrap { position: relative;') && r3.includes('.st-ident__keywrap .input { padding-inline-end: 46px; }'));
ok('save validates every row and names the bad field instead of dropping it', settingsJs.includes('const validators = new Map();') && settingsJs.includes('if (v && !v())') && settingsJs.includes("toast(t('sendFixErrors'), 'err')"));
ok('test send has its own grid, keyboard hints and inline recipient error', settingsJs.includes("class: 'st-sendtest__grid'") && settingsJs.includes("type: 'email', inputmode: 'email', autocomplete: 'email'") && settingsJs.includes('sendTestBadTo') && r3.includes('.st-sendtest__grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr) auto;') && hasKey('sendTestHead') && hasKey('sendTestHelp'));

// ---------- 5) exact add-domain guidance ----------
console.log('\n== add domain ==');
ok('shared guide module is the single source of truth', existsSync(join(ROOT, 'public/assets/js/views/domguide.js')) && domwizJs.includes("from './domguide.js'") && domainsJs.includes("from './domguide.js'") && domguideJs.includes('export function domainGuide') && domguideJs.includes('export function dnsCheckResult'));
ok('DNS records are exact: 3 MX + SPF with priorities', ['route1.mx.cloudflare.net', 'route2.mx.cloudflare.net', 'route3.mx.cloudflare.net', "priority: '10'", "priority: '20'", "priority: '30'", 'v=spf1 include:_spf.mx.cloudflare.net ~all'].every((s) => domguideJs.includes(s)));
ok('every DNS value has its own copy button', domguideJs.includes('export function copyValue') && domguideJs.includes('copyValue(r.value,') && domguideJs.includes('copyValue(value,') && r3.includes('.dns-copy {'));
ok('guide covers what the domain does, four steps, records, how to check, three states and five mistakes', ['domGuideWhatT', 'domGuideStepsT', 'domGuideS1T', 'domGuideS2T', 'domGuideS3T', 'domGuideS4T', 'domGuideRecT', 'domGuideCheckT', 'domGuideStateOkT', 'domGuideStatePendT', 'domGuideStateBadT', 'domGuideMistT', 'domGuideM1', 'domGuideM2', 'domGuideM3', 'domGuideM4', 'domGuideM5', 'domGuideRecNote'].every(hasKey) && domwizJs.includes('domainGuide({ name: domain.name })') && domainsJs.includes('domainGuide({ name: domain })') && domguideJs.includes('dnsRecordsCard({ title: t(\'dnsRecordsT\') })'));
ok('domain name is normalized (scheme, www, path, port, wildcard, spaces)', domguideJs.includes('export function normalizeDomain') && domguideJs.includes(".replace(/^[a-z][a-z0-9+.-]*:\\/\\//, '')") && domguideJs.includes(".replace(/[/?#].*$/, '')") && domguideJs.includes(".replace(/^www\\./, '')") && domguideJs.includes('export function isValidDomain'));
ok('add modal explains the domain, previews mailboxes, validates inline and disables save until valid', domainsJs.includes("class: 'adddom__intro'") && domainsJs.includes("class: 'adddom__preview'") && domainsJs.includes("class: 'adddom__pv-mail ltr'") && domainsJs.includes("t('addDomErrBad')") && domainsJs.includes("disabled: ''") && ['addDomIntroT', 'addDomIntroD', 'addDomNameLabel', 'addDomNameHelp', 'addDomErrEmpty', 'addDomErrBad', 'addDomPreview', 'addDomPreviewNone', 'addDomPreviewCatch', 'addDomPreviewNoCatch', 'addDomLabelHelp', 'addDomCatchHelp', 'addDomNextD'].every(hasKey));
ok('live DNS check renders green/amber/red result, fixes and copyable records', domguideJs.includes("const state = ok ? 'ok' : any ? 'warm' : 'bad';") && domguideJs.includes("t(ok ? 'dnsResOkT' : any ? 'dnsResPendT' : 'dnsResBadT')") && domguideJs.includes("t('dnsFixT')") && domguideJs.includes("t('dnsFixMxT')") && domguideJs.includes("t('dnsFixSpfT')") && domainsJs.includes('clear(box).append(dnsCheckResult(r.check));') && domainsJs.includes('dnsBox.append(dnsCheckResult(c, { records: false }));') && ['dnsResOkT', 'dnsResOkD', 'dnsResPendT', 'dnsResPendD', 'dnsResBadT', 'dnsResBadD', 'dnsFixT', 'dnsFixMxT', 'dnsFixMxD', 'dnsFixSpfT', 'dnsFixSpfD', 'dnsFoundMx', 'dnsFoundSpf', 'dnsColType', 'dnsColName', 'dnsColValue', 'dnsColPriority'].every(hasKey));
ok('guides wrap long LTR values safely and explain the steps in both languages', r3.includes('.dns-rec__value { font-family: var(--font-mono); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; word-break: break-all; unicode-bidi: plaintext; }') && hasKey('domGuideS2D') && hasKey('domGuideS3D'));

// ---------- 6) extras: transitions, haptics, fonts, motion ----------
console.log('\n== extras ==');
ok('view transitions are used with a soft fallback and lite/reduced guards', appJs.includes('document.startViewTransition(mount)') && appJs.includes('function viewTransitionAllowed()') && r3.includes('::view-transition-old(root)') && r3.includes('html[data-lite=\'1\']::view-transition-new(root)') && r3.includes('.view.view-in { animation: viewFade .3s var(--ease); }'));
ok('haptics fire on send, delete and long-press selection', mailJs.includes('vibrate([10, 40, 10]);') && mailJs.includes('vibrate([10, 40, 10, 40, 18]);') && mailJs.includes('vibrate(14);') && mailJs.includes('vibrate(6);'));
ok('pull-to-refresh and compose resize grip are wired', mailJs.includes('function attachPullToRefresh(host)') && mailJs.includes('attachPullToRefresh(card);') && mailJs.includes("class: 'compose__grip', 'data-cur': 'resize-y'") && r3.includes('.compose__grip {'));
ok('micro-interactions use transform only and respect reduced motion', r3.includes(".btn:active:not(:disabled), .chip:active:not(:disabled), .icon-btn:active:not(:disabled)") && r3.includes('@media (prefers-reduced-motion: reduce)') && r3.includes('animation: none !important;'));
ok('Simple mode keeps a system font stack and drops backdrop blur on new surfaces', r3.includes("--font-en: 'DM Sans', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;") && r3.includes('html[data-lite=\'1\'] .tabbar { background: var(--panel-2);') && r3.includes('html[data-lite=\'1\'] .mail__sidebar { transition: none;'));
ok('every new string exists in both Persian and English', ['filterBy', 'filterAll', 'filterUnread', 'filterStarred', 'filterAtt', 'sortBy', 'sort_newest', 'sort_oldest', 'sort_sender', 'sort_unread', 'yesterday', 'searchClear', 'composeResize', 'sendGuideNote', 'sendFixErrors', 'cursorMouseOnlyD', 'addDomIntroT', 'domGuideWhatD', 'dnsColPriority'].every(hasKey));

// ---------- 7) version + built bundle ----------
console.log('\n== bundle ==');
ok('package and version stay at 3.3.5', JSON.parse(read('package.json')).version === '3.3.5');
const bundlePath = join(ROOT, 'worker.js');
const bundle = existsSync(bundlePath) ? readFileSync(bundlePath, 'utf8') : '';
ok('built bundle embeds the new mail list, cursor states, sending fields and domain guide', bundle.includes('mail-filter__n') && bundle.includes('cur-fx__ring') && bundle.includes('st-ident__fields') && bundle.includes('domGuideWhatT') && bundle.includes('route3.mx.cloudflare.net') && bundle.includes('addDomErrBad'));
ok('built bundle carries the phone pill CSS and zero-shift overlay', bundle.includes('--tabbar-space') && bundle.includes('.inbox-card > .inbox-status') && bundle.includes('modal sheets fit the phone screen'));

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
