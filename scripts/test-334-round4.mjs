// Cmail — v3.3.4 field round 4: focused Node-only checks.
// Covers the steady top bar, the drawer above every layer, the un-clipped
// chips and toolbar, the calmer reader, per-file upload progress with
// cancel/retry, and swipe actions with a known result + Settings choices —
// at the source and the built-bundle level, with the percent mapping driven
// on real byte offsets.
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
const appJs = read('public/assets/js/app.js');
const mailJs = read('public/assets/js/views/mail.js');
const settingsJs = read('public/assets/js/views/settings.js');
const i18nJs = read('public/assets/js/i18n.js');
const worker = read('worker.js');
const r4 = css.slice(css.lastIndexOf('field round 4'));
const faPart = i18nJs.split('  en: {')[0];
const enPart = i18nJs.split('  en: {')[1];
const hasKey = (k) => faPart.includes(`${k}:`) && enPart.includes(`${k}:`);

// ---------- 1) the top bar: one fixed height, fixed slots ----------
console.log('== top bar ==');
ok('bar has one fixed height in three declarations', r4.includes('.pillbar { box-sizing: border-box; height: var(--pill-h); min-height: var(--pill-h); max-height: var(--pill-h); }'));
ok('bar labels never wrap and ellipsis instead', r4.includes('.pill-nav__t, .tab__t { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }'));
ok('version chip and counters keep stable slots', r4.includes('.pillbar__ver { min-width: 46px;') && r4.includes('font-variant-numeric: tabular-nums; white-space: nowrap; }') && r4.includes('.pill-nav .badge, .tab .badge { font-variant-numeric: tabular-nums;'));
ok('empty counters keep their space (visibility, not display)', r4.includes('.pill-nav .badge.is-off, .tab .badge.is-off { visibility: hidden; }'));
ok('phone bar has fixed edges and the gutter hack is gone there', r4.includes(':root { scrollbar-gutter: auto; }') && r4.includes('.pillbar { width: calc(100% - 16px); max-width: 560px; box-sizing: border-box; }'));
ok('shell builds once and later renders only sync content', appJs.includes('if (!shellPills.size || shellLang !== lang || shellRole !== (state.user?.role ?? \'\')) buildShell();') && appJs.includes('function buildShell()') && appJs.includes('function renderShell(page, authView)'));
ok('shell paints from the saved hint before the network answers', appJs.includes("localStorage.getItem('cmail_shell')") && appJs.includes('function saveShellHint()') && appJs.includes('renderShell(startPage || \'mail\', false);'));
ok('me and setup status run side by side', appJs.includes('const [meRes, setupRes] = await Promise.allSettled([') && appJs.includes("api.get('/api/auth/me')") && appJs.includes("api.get('/api/setup/status')"));
ok('a dead session clears the hopeful shell hint (boot and unauthorized)', appJs.split("localStorage.removeItem('cmail_shell')").length >= 3 && appJs.includes("window.addEventListener('cmail:unauthorized'"));
ok('the version chip prints the full version', appJs.includes("if (pbVer && state.setup?.version) pbVer.textContent = state.setup.version;"));
ok('no layout writes on scroll for the bar (no hide/show transform)', !r4.includes('.pillbar.is-hidden') && !r4.includes('.pillbar { transform: translateY(-'));

// ---------- 2) drawer, z-order, nothing clipped ----------
console.log('\n== drawer, z-order, clipping ==');
ok('drawer state is set by one helper on body and mail', mailJs.includes('function setDrawer(open)') && mailJs.includes("document.body.classList.toggle('has-drawer', on)") && mailJs.includes("grid.classList.toggle('show-sidebar', on)"));
ok('open drawer lifts the column above bar, banners, FAB and tabbar', r4.includes('body.has-drawer #app { z-index: 200; }') && r4.includes('body.has-drawer .toasts { z-index: 190; }'));
ok('bar, tabbar, island, FAB, bell and account menu fade under the open drawer', ['body.has-drawer .pillbar,', 'body.has-drawer .tabbar,', 'body.has-drawer .compose-fab,', 'body.has-drawer .bell-panel,', 'body.has-drawer .acct-menu { opacity: 0 !important; pointer-events: none !important; }'].every((s) => r4.includes(s)));
ok('drawer is full height, on screen and scrolls inside', r4.includes('width: min(340px, 88vw); height: 100%; height: 100dvh; max-height: 100dvh;') && r4.includes('body.has-drawer { padding-bottom: 16px; }') === false && r4.includes('.mail__sidebar .mail__scroll { overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; }'));
ok('scrim sits above banners and below the drawer', r4.includes('.mail__scrim { z-index: 95;') && r4.includes('body.has-drawer #app { z-index: 200; }'));
ok('drawer closes on scrim tap, folder pick, route change and inbox switch', mailJs.includes("class: 'mail__scrim', onclick: () => setDrawer(false)") && mailJs.includes('drawBar(); setDrawer(false); vibrate(5); }') && mailJs.includes('if (!opts.keepClosed) setDrawer(false);') && appJs.includes("document.body.classList.remove('has-drawer', 'app-full')"));
ok('phone backdrop scroll is locked while the drawer is open', r4.includes('body.app-full { overflow: hidden; overscroll-behavior: none; }') && mailJs.includes("document.body.classList.add('app-full')"));
ok('filter chips are a 2x2 grid on phones and never overflow', r4.includes('display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;') && r4.includes('overflow: visible; scroll-snap-type: none;') && r4.includes('.mail-filter__t { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }'));
ok('sort key moved out of the chips row into the inbox toolbar', mailJs.includes("class: 'icon-btn mail-sortbtn'") && mailJs.includes("sortBtn.classList.add('mail-sortbtn')") === false && r4.includes('.inbox-bar .mail-sortbtn {') && r4.includes('.inbox-bar .mail-sortbtn__t, .inbox-bar .mail-sortbtn__chev { display: none; }'));
ok('toolbar counts shrink with an ellipsis, hidden warm part at 340', r4.includes('.inbox-bar__count, .inbox-bar__warm { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }') && r4.includes('@media (max-width: 340px) { .inbox-bar__warm { display: none; }') && mailJs.includes("h('span', { class: 'inbox-bar__count' }"));
ok('the list leaves room so the last row clears the FAB', r4.includes('.inbox-card__list { padding-bottom: 76px; }'));

// ---------- 3) inbox rows: steady heights, smooth scroll ----------
console.log('\n== inbox rows ==');
ok('rows are layout/paint contained so a row never reflows the list', r4.includes('.email-row { contain: layout paint style; }'));
ok('phone rows and their swipe shells share one height token', r4.includes('.swipe-row { height: var(--row-h); }') && r4.includes('.swipe-row .email-row { height: var(--row-h); }'));
ok('row stagger and flash moved to the swipe shell', r4.includes('.inbox-card__list.animate-in .swipe-row { animation: rowIn') && r4.includes('.swipe-row.is-new .email-row { animation: newMailFlash') && mailJs.includes("class: 'swipe-row"));
ok('row text is bidi-safe and timestamps line up', r4.includes('.email-row__subj { unicode-bidi: plaintext; }') && r4.includes('.email-row__time { font-variant-numeric: tabular-nums; }'));
ok('important flag has its own visible mark', mailJs.includes("flag-imp") && r4.includes('.email-row__flags .flag-imp { color: var(--warn); }'));

// ---------- 4) reader: calm width, sticky action pill ----------
console.log('\n== reader ==');
ok('reader is capped at a comfortable width', r4.includes('.reader { max-width: 900px; }') && r4.includes('.reader__card .mail-frame { width: 100%; max-width: 760px;') && r4.includes('.reader__card .viewer__plain { max-width: 760px;'));
ok('reader toolbar is a sticky glass pill with nowrap buttons', r4.includes('.reader__top {\n  position: sticky;') && r4.includes('-webkit-backdrop-filter: blur(16px) saturate(1.4); backdrop-filter: blur(16px) saturate(1.4);') && r4.includes('.reader__top .btn { flex: none; min-height: 34px; white-space: nowrap; }') && r4.includes('.reader__top .btn.is-on { color: var(--warn); }'));
ok('reader header and body padding tighten on phones', r4.includes('.reader__card .viewer__head { padding: 16px 14px 10px; }') && r4.includes('.reader__card .viewer__body { padding: 4px 10px 14px; }'));
ok('lite mode drops the reader blur', r4.includes("html[data-lite='1'] .reader__top { -webkit-backdrop-filter: none; backdrop-filter: none; background: var(--panel-2); }"));

// ---------- 5) compose: real per-file upload percent, cancel, retry ----------
console.log('\n== compose uploads ==');
ok('attachments are sent with one XHR that carries real upload progress', mailJs.includes('function sendViaXhr(payload)') && mailJs.includes('const x = new XMLHttpRequest();') && mailJs.includes('x.upload.onprogress = (e) => { if (e.lengthComputable) tick(e.loaded); };'));
ok('each file maps its own content_b64 span to a percent', mailJs.includes('const needle = `"content_b64":"${a.b64}"`;') && mailJs.includes('spans.push({ a, start: idx, end: idx + needle.length });') && mailJs.includes('const pct = Math.max(0, Math.min(100, ((loaded - sp.start) / span) * 100));'));
ok('chip shows a progress bar and a percent per file', mailJs.includes("class: 'att-chip__fill'") && mailJs.includes("class: 'att-chip__pct mono'") && r4.includes('.att-chip__rail') && r4.includes('.att-chip__fill') && r4.includes('.att-chip__pct'));
ok('send is disabled while the live upload runs and the button names the percent', mailJs.includes('if (sending) return;   // the send waits for the live upload to finish') && mailJs.includes('btn.disabled = true;') && mailJs.includes("if (l) l.textContent = all;") && mailJs.includes("const all = `${Math.round((loaded / Math.max(1, bodyStr.length)) * 100)}%`;"));
ok('the busy send key never carries a spinner or rotating ring', !mailJs.includes("btn.append(h('span', { class: 'spin spin--inline' }, icon('refresh')), h('span', {}, t('sending')))") && mailJs.includes("class: 'compose__sendrail'") && mailJs.includes("class: 'compose__sendpct'") && mailJs.includes("class: 'compose__sendfill'"));
ok('the percent slot is fixed-width, tabular and still in both places', r4.includes('.compose__sendpct {\n  display: inline-block; flex: none; inline-size: 4.5ch; text-align: center;\n  font-variant-numeric: tabular-nums; direction: ltr; unicode-bidi: isolate;\n  white-space: nowrap;\n}') && r4.includes('.att-chip__pct {\n  display: inline-block; flex: none; inline-size: 36px; min-width: 36px;\n  text-align: center; direction: ltr; unicode-bidi: isolate;\n}') && r4.includes('.compose__sendpct, .att-chip__pct { animation: none !important; transform: none !important; }'));
ok('the still send rail fills with the overall percent', mailJs.includes("const f = btn.querySelector('.compose__sendfill');") && mailJs.includes('if (f) f.style.width = all;') && r4.includes('.compose__sendfill {\n  display: block; block-size: 100%; inline-size: 0; border-radius: 99px;'));
ok('cancel aborts the XHR and removes the cancelled file from the list', mailJs.includes('a._cancelled = true; try { xhr?.abort(); } catch') && mailJs.includes("if (aborted) for (let i = atts.length - 1; i >= 0; i--) if (atts[i]._cancelled) atts.splice(i, 1);") && mailJs.includes('x.onabort = () =>'));
ok('a failed upload shows an honest error state and a retry key', mailJs.includes("t('attachUploadFail')") && mailJs.includes("onclick: () => retryUpload()") && mailJs.includes('function retryUpload()') && r4.includes('.att-chip--new.is-error') && hasKey('attachUploadFail') && hasKey('retry'));
ok('error state and retry button never wrap the chip wider than its column', r4.includes('.att-chip--new { max-width: min(280px, 100%);') && r4.includes('.att-chip__retry { flex: none; align-self: center;'));
ok('compose send label never spills', css.includes('.compose__send span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }'));

// drive the span mapping itself on like-shaped byte offsets
{
  const a1 = { b64: 'data:application/octet-stream;base64,' + 'A'.repeat(400) };
  const a2 = { b64: 'data:application/octet-stream;base64,' + 'B'.repeat(200) };
  const bodyStr = JSON.stringify({ from_address_id: 'adr_x', to: ['a@b.c'], subject: 's', text: 't', attachments: [{ filename: 'a.bin', content_type: 'application/octet-stream', content_b64: a1.b64 }, { filename: 'b.bin', content_type: 'application/octet-stream', content_b64: a2.b64 }] });
  const spans = []; let pos = 0;
  for (const a of [a1, a2]) {
    const needle = `"content_b64":"${a.b64}"`;
    let idx = bodyStr.indexOf(needle, pos);
    if (idx < 0) idx = pos;
    spans.push({ a, start: idx, end: idx + needle.length });
    pos = idx + needle.length;
  }
  const pctAt = (loaded) => spans.map((sp) => Math.max(0, Math.min(100, ((loaded - sp.start) / Math.max(1, sp.end - sp.start)) * 100)));
  const mid1 = pctAt((spans[0].start + spans[0].end) / 2);
  const mid2 = pctAt((spans[1].start + spans[1].end) / 2);
  ok('percent mapping: at file 1 mid, file 1 is ~50% and file 2 still 0%', Math.abs(mid1[0] - 50) < 1 && mid1[1] === 0);
  ok('percent mapping: at file 2 mid, file 1 is 100% and file 2 is ~50%', mid2[0] === 100 && Math.abs(mid2[1] - 50) < 1);
  ok('percent mapping: at end of body both files are 100%', pctAt(bodyStr.length).every((p) => p === 100));
  ok('the mapping needles exist verbatim in body order', spans[0].start >= 0 && spans[1].start > spans[0].end && spans[1].end === bodyStr.lastIndexOf('"content_b64"') + spans[1].end - spans[1].start);
}

// ---------- 6) swipe actions + Settings choices ----------
console.log('\n== swipe actions ==');
ok('swipe pref reads both directions with sane defaults and reacts live', mailJs.includes("const SWIPE_DEFAULT = { left: 'delete', right: 'archive' };") && mailJs.includes("window.addEventListener('cmail:swipe-changed'") && mailJs.includes('function swipePref('));
ok('row follows the finger with a clamped offset and threshold', mailJs.includes('const SWIPE_THRESHOLD = 64;') && mailJs.includes('dx = Math.max(-140, Math.min(140, mx * 0.9));') && mailJs.includes('row.style.transform = `translateX(${dx}px)`;'));
ok('action icon and label show before release and arm at the threshold', mailJs.includes('function swipeLayer(') && mailJs.includes("layer.classList.toggle('is-ready', pass);") && r4.includes('.swipe-row.is-swiping .swipe-act { opacity: 1; }') && r4.includes('.swipe-act.is-ready .swipe-act__icn'));
ok('snap back on cancel, vertical scroll and touch cancel', mailJs.includes('const snapBack = () => {') && mailJs.includes("row.classList.remove('is-swiping', 'is-armed');") && mailJs.includes("row.addEventListener('touchcancel', () => { dx = 0; snapBack(); }, { passive: true });"));
ok('a vertical drag never arms the swipe', mailJs.includes('if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.25) {'));
ok('only the touched row moves; a second row is ignored while one is active', mailJs.includes('let activeSwipe = null;') && mailJs.includes('if (activeSwipe && activeSwipe.row !== row) { settle(); return; }') && mailJs.includes('if (activeSwipe && activeSwipe.row !== row) { activeSwipe.close(); }') && mailJs.includes('if (done || !activeSwipe || activeSwipe.row !== row) return;'));
ok('a fired swipe cannot fire twice', mailJs.includes('if (done) return;') && mailJs.includes('done = true;'));
ok('delete keeps the undo window and the toast says what happened', mailJs.includes("confirmEmailDelete(1, em.address_id, () => optimisticDelete(em))") && hasKey('swipeDoneRead') && hasKey('swipeDoneUnread') && hasKey('swipeDoneStar') && hasKey('swipeDoneImportant') && hasKey('swipeDoneMove'));
ok('archive and move go through the folder machinery', mailJs.includes('async function archiveMail(em, quiet = false)') && mailJs.includes('await archiveMail(em, true);') && mailJs.includes('await swipePatch(em, { folder_id: f.id });'));
ok('important is stored per user and drawn on the row', mailJs.includes('const IMP_KEY = () => `cmail_important_${state.user?.id ?? \'anon\'}`;') && mailJs.includes('function impSetOne(') && mailJs.includes("row.classList.add('is-important');"));
ok('swipe shells sit over their action layers', r4.includes('.swipe-row { position: relative; overflow: hidden; }') && r4.includes('.swipe-row .email-row { position: relative; z-index: 2; }') && r4.includes('.swipe-act--danger .swipe-act__icn') && r4.includes('.swipe-act--warn .swipe-act__t'));
ok('Settings has a swipe card with two pickers and a live preview', settingsJs.includes('function swipeCard()') && settingsJs.includes("h('div', { class: 'swipe-prev', 'aria-hidden': 'true' },") && settingsJs.includes('const buildSelect = (side, value) =>') && settingsJs.includes("localStorage.setItem(`cmail_swipe_${side}`, value);") && settingsJs.includes("window.dispatchEvent(new CustomEvent('cmail:swipe-changed'));") && settingsJs.includes('appearancePane'));
ok('choices cover archive, delete, read/unread, star, important and folders', ['archive', 'delete', 'read', 'unread', 'star', 'important'].every((id) => settingsJs.includes(`{ id: '${id}',`)) && settingsJs.includes('folder:${f.id}') && settingsJs.includes('swipe-picker') && r4.includes('.swipe-picker { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));'));
ok('every swipe and swipe-settings string exists in both languages', ['swipeTitle', 'swipeDesc', 'swipeLeft', 'swipeRight', 'swipePreview', 'swipeMove', 'swipeImportant', 'swipeSaved', 'swipeDoneRead', 'swipeDoneUnread', 'swipeDoneStar', 'swipeDoneImportant', 'swipeDoneMove', 'swipeNoFolder'].every(hasKey));

// ---------- 7) the built worker carries it all ----------
console.log('\n== bundle ==');
ok('bundle embeds the round 4 CSS marker and the drawer lift', worker.includes('field round 4') && worker.includes('body.has-drawer #app { z-index: 200; }'));
ok('bundle embeds the XHR upload meter and the swipe helper', worker.includes('function sendViaXhr(payload)') && worker.includes('x.upload.onprogress') && worker.includes('const SWIPE_THRESHOLD = 64;') && worker.includes('function swipeCard()'));
ok('package version stays 3.3.5', JSON.parse(read('package.json')).version === '3.3.5');

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
