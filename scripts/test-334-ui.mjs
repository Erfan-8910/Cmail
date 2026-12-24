// Cmail — v3.3.4 UI/perf/bell fix round: focused Node-only checks.
// Covers the three field reports (top bar, layout jumps, bell) at the source
// and built-bundle level, plus the pre-paint boot script run in a VM.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} ${extra}`); }
}
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const css = read('public/assets/css/app.css');
const html = read('public/index.html');
const appJs = read('public/assets/js/app.js');
const mailJs = read('public/assets/js/views/mail.js');
const bellJs = read('public/assets/js/bell.js');
const uiJs = read('public/assets/js/ui.js');
const perfJs = read('public/assets/js/perf.js');
const bootJs = read('public/assets/js/boot.js');
const i18nJs = read('public/assets/js/i18n.js');

// ---------- 1) top bar: safe areas, targets, long names ----------
console.log('== top bar ==');
ok('root defines safe-area top and pill top', css.includes('--safe-top: env(safe-area-inset-top, 0px)') && css.includes('--pill-top: calc(14px + var(--safe-top))'));
ok('pillbar uses --pill-top and safe-area side padding', css.includes('top: var(--pill-top);') && css.includes('padding: 0 max(9px, env(safe-area-inset-left));'));
ok('mobile shell top includes the safe-area inset', css.includes('--shell-top: calc(66px + var(--safe-top))'));
ok('mobile view--full subtracts safe-area bottom for the tabbar', css.includes('66px - env(safe-area-inset-bottom, 0px)'));
ok('pillbar touch targets are 44px and avatar/search grow hit areas', css.includes('.pillbar .icon-btn { width: 44px; height: 44px; }') && css.includes('.pillbar .avatar { width: 38px; height: 38px;') && css.includes('.spot-pill::after') && css.includes('.avatar::after'));
ok('brand keeps a 44px hit height and width', css.includes('min-height: 44px; min-width: 44px;'));
ok('mobile hides the separator and keeps controls from squeezing', css.includes('.pillbar__sep { display: none; }') && css.includes('.pillbar__end { padding-inline-start: 0; gap: 2px; }'));
ok('account switcher long names truncate instead of overflowing', css.includes('.acct-menu__name { font-size: 14px; font-weight: 800; line-height: 1.35; overflow: hidden; text-overflow: ellipsis;') && css.includes('.acct-menu__sub > * { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis;'));
ok('glider resize is rAF-throttled', appJs.includes('let gliderRaf = 0;') && appJs.includes('cancelAnimationFrame(gliderRaf);'));

// ---------- 2) layout jumps ----------
console.log('\n== layout jumps ==');
ok('pre-paint boot script loads before the stylesheet', html.indexOf('assets/js/boot.js') > 0 && html.indexOf('assets/js/boot.js') < html.indexOf('assets/css/app.css'));
ok('mail view no longer nests a second .view wrapper', !mailJs.includes("class: 'view view--full'") && mailJs.includes("root.classList.add('view--full')"));
ok('loadbar animates with transform only (no inset-inline-start shift)', css.includes('@keyframes loadslide { from { transform: translateX(-110%); } to { transform: translateX(280%); } }') && css.includes('@keyframes loadslideRtl') && !css.includes('@keyframes loadslide { from { inset-inline-start'));
ok('acct-oval reserves its real height with a skeleton', mailJs.includes('acct-oval acct-oval--skel') && mailJs.includes("ovalEl.classList.remove('acct-oval--skel')"));
ok('inbox meta stays hidden until it has content and bars never shrink buttons', mailJs.includes("barMeta = h('span', { class: 'inbox-bar__meta', hidden: true });") && css.includes('.inbox-bar > .icon-btn, .inbox-bar .inbox-selbox, .inbox-bar .autodot { flex: none; }'));
ok('mobile rows are the intended two lines, not a 3-line column stack', css.includes('.email-row__mid { order: 4; flex-basis: 100%; flex-direction: row; align-items: baseline; gap: 5px; white-space: nowrap; }'));
ok('skeleton rows reserve the real mobile row height (78/84px)', css.includes('min-height: 78px; align-content: center;') && css.includes('min-height: 84px;'));
ok('list repaint anchors the visible row instead of a raw scrollTop', mailJs.includes('let anchorId = null;') && mailJs.includes('const off = ar.getBoundingClientRect().top - listScroll.getBoundingClientRect().top;'));
ok('idle pause only targets decorative ambient animation', css.includes("html[data-ambient='paused'] .bg-stage,") && css.includes("html[data-ambient='paused'] .autodot,") && !css.includes("html[data-ambient='paused'] *,"));
ok('reduced-motion still has its own calm block', css.includes('@media (prefers-reduced-motion: reduce)'));
ok('reader skeleton reserves its top bar too', mailJs.includes("h('span', { class: 'skel', style: { height: '34px', width: '104px', borderRadius: '999px' } })"));
ok('attachment images carry lazy + async decoding', mailJs.includes("decoding: 'async', width: '128', height: '76'") && mailJs.includes("loading: 'lazy', decoding: 'async', draggable: 'false'"));
ok('perf.js comment matches the decorative-only idle pause', perfJs.includes('decorative') && perfJs.includes('must never freeze at opacity 0'));

// ---------- boot.js in a VM ----------
console.log('\n== boot.js (pre-paint) ==');
function runBoot({ saved = {}, language = 'en-US', reduced = false } = {}) {
  const store = new Map(Object.entries(saved));
  const document = { documentElement: { dataset: {}, lang: 'fa', dir: 'rtl' }, title: '' };
  const navigator = { language, deviceMemory: 8, hardwareConcurrency: 8, connection: {} };
  const window = { matchMedia: () => ({ matches: reduced }) };
  vm.runInNewContext(bootJs, {
    window, document, navigator,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
  });
  return { lang: document.documentElement.lang, dir: document.documentElement.dir, dataset: document.documentElement.dataset, title: document.title };
}
{
  const r = runBoot({ saved: { cmail_lang: 'en', cmail_theme: 'light', cmail_accent: 'purple', cmail_lite: '0' } });
  ok('boot applies saved English + LTR before paint', r.lang === 'en' && r.dir === 'ltr');
  ok('boot applies saved theme + accent + full-glass ambient before paint', r.dataset.theme === 'light' && r.dataset.accent === 'purple' && r.dataset.lite === undefined && r.dataset.ambient === 'on');
}
{
  const r = runBoot({ saved: { cmail_theme: 'dark', cmail_accent: 'ocean', cmail_lite: '0' }, language: 'fa-IR' });
  ok('boot picks Persian + RTL from the browser language', r.lang === 'fa' && r.dir === 'rtl');
  ok('boot folds legacy accent names and keeps the saved dark theme', r.dataset.accent === 'blue' && r.dataset.theme === 'dark');
}
{
  const r = runBoot({ saved: {}, reduced: true });
  ok('boot detects reduced motion and starts Simple mode with no blurred first frame', r.dataset.lite === '1' && r.dataset.ambient === 'off');
  ok('Simple mode opens in Daylight when no theme was saved', r.dataset.theme === 'light');
}

// ---------- 3) bell ----------
console.log('\n== bell ==');
ok('bell baseline is initialised from the first snapshot regardless of notifications',
  bellJs.includes('knownIds = new Set(snapshot.map((e) => e.id));') && /const first = knownIds === null;[\s\S]*?if \(first\) \{[\s\S]*?knownIds = new Set/.test(bellJs) && !bellJs.includes('if (!notifyEnabled() || !data?.events?.length) return;'));
ok('early live events are kept for the first snapshot merge', bellJs.includes('earlyEvents') && bellJs.includes('earlyEvents.filter((e) => !snapIds.has(e.id))'));
ok('stale poll snapshots merge live arrivals instead of dropping them', bellJs.includes('e._live && !snapIds.has(e.id)') && bellJs.includes('const merged = [...extras, ...snapshot]'));
ok('panel is registered as an overlay closer (closes on navigation)', uiJs.includes('export function registerOverlayCloser(fn)') && bellJs.includes('registerOverlayCloser(closePanel)'));
ok('panel repositions on resize instead of closing', bellJs.includes("window.addEventListener('resize', onResize, { passive: true })") && !bellJs.includes("addEventListener('resize', closePanel"));
ok('panel has Escape close and live aria region', bellJs.includes("if (e.key === 'Escape') closePanel();") && bellJs.includes("'aria-live': 'polite'"));
ok('bell actions are optimistic with rollback + error toast', bellJs.includes('toast(t(\'bellActionFailed\'), \'err\')') && bellJs.includes('data.unseen = prevUnseen') && bellJs.includes('data.events = prev.events'));
ok('panel has loading, offline and retry states', bellJs.includes('bell-row--skel') && bellJs.includes('bell-panel__offline') && bellJs.includes('bell-panel__state') && bellJs.includes("t('bellOffline')"));
ok('SSE reconnect has CLOSED backoff and an online reset', bellJs.includes('scheduleStreamRetry') && bellJs.includes('cur.readyState === 2') && bellJs.includes("window.addEventListener('online'"));
ok('row height double padding is fixed (row 0, main 8px)', css.includes('.bell-row { display: flex; align-items: stretch; gap: 0; padding: 0;') && css.includes('padding: 8px 10px; border: 0; background: none; cursor: pointer;'));
ok('bell row tools are 36px (40px on touch)', css.includes('width: 36px; height: 36px; border-radius: 10px;') && css.includes('.bell-row__tool { width: 40px; height: 40px; }'));
ok('bell panel head wraps cleanly and busy state is visible', css.includes('.bell-panel__head { flex-wrap: wrap; row-gap: 8px; }') && css.includes('.bell-panel.is-busy .bell-row__tool'));
ok('both languages carry the new bell error/offline strings', ['bellOffline', 'bellLoading', 'bellActionFailed'].every((k) => i18nJs.split('  en: {')[0].includes(`${k}:`) && i18nJs.split('  en: {')[1].includes(`${k}:`)));

// ---------- 4) round 2: notifications tab, intro, compose, cursors, loading ----------
console.log('\n== field round 2 ==');
const settingsJs = read('public/assets/js/views/settings.js');
const introJs = read('public/assets/js/intro.js');
const cursorsJs = read('public/assets/js/cursors.js');

ok('notifications pane no longer references the undefined bgRow (Settings deep link opens)',
  !settingsJs.includes('bgRow') && settingsJs.includes('async function notificationsPane()') && settingsJs.includes("t('notifCardTitle')"));
ok('notifications deep link sets the active settings tab from the route argument',
  settingsJs.includes("['health', 'appearance', 'notifications', 'security', 'general', 'sending', 'share'].includes(arg)) settingsTab = arg;"));
ok('settings panes load in parallel where the data is independent',
  (settingsJs.match(/Promise\.all\(/g) || []).length >= 2 && settingsJs.includes("api.get('/api/admin/settings')") && settingsJs.includes("api.get('/api/admin/overview')"));
ok('settings never collapses to an empty column while a pane loads (skeleton + dimmed old cards)',
  settingsJs.includes("const body = h('div', { class: 'settings-body' })") && settingsJs.includes('function paneSkeleton()') && settingsJs.includes("body.classList.add('is-loading')") && settingsJs.includes("body.classList.remove('is-loading')") && !/clear\(body\);\s*descEl\.textContent/.test(settingsJs) && css.includes('.settings-body.is-loading') && css.includes('.settings-body { min-height: 280px;'));
ok('first-run intro covers language, theme, display mode, accent and cursor with a live preview',
  existsSync(join(ROOT, 'public/assets/js/intro.js')) && introJs.includes("const DONE_KEY = 'cmail_intro_done'") && introJs.includes('function stepWelcome()') && introJs.includes('function stepPrefs()') && introJs.includes('function stepDone()') && introJs.includes('intro-preview') && ['lang', 'theme', 'mode', 'accent', 'cursor'].every((k) => introJs.includes(k)));
ok('intro shows once on first run and can be replayed from Settings → Appearance',
  appJs.includes("if (!localStorage.getItem('cmail_intro_done'))") && appJs.includes('showIntro()') && settingsJs.includes('function introCard()') && settingsJs.includes("showIntro({ replay: true })") && settingsJs.includes('introCard(),'));
ok('intro saves its choices live through the same theme/accent setters as the app',
  appJs.includes('window.__cmailSetTheme = setTheme') && appJs.includes('window.__cmailSetAccent = setAccent') && introJs.includes('__cmailSetTheme') && introJs.includes('__cmailSetAccent'));
ok('intro is keyboard-safe (focus trap + Escape skip) and updates document direction live',
  introJs.includes('Escape') && /focus|Tab/.test(introJs) && introJs.includes('setLang(') && introJs.includes("dispatchEvent(new CustomEvent('cmail:rerender')"));
ok('compose is a bounded flex sheet with a non-scrolling footer above all menus',
  css.includes('.modal-back { z-index: 240; }') && css.includes('.modal-back .modal.modal--compose {') && css.includes('max-height: min(88dvh, 780px);') && css.includes('.modal-back .modal--compose .modal__foot { flex: none; margin: 0; padding: 0; display: block; }') && css.includes('.compose__foot {') && css.includes('flex-wrap: nowrap;'));
ok('compose fields are compact and never overlap (To row wrapper, body grows 130–300px)',
  mailJs.includes("class: 'compose__v compose__toRow'") && css.includes('.compose__toRow { flex-wrap: nowrap; }') && css.includes('min-height: 150px; max-height: 300px;') && css.includes('min-height: 130px; max-height: 30dvh;'));
ok('compose FAB is fixed above the tabbar and menus on every width',
  css.includes('.compose-fab {\n  position: fixed !important; z-index: 86;') && css.includes('bottom: calc(78px + env(safe-area-inset-bottom, 0px));') && css.includes('@media (min-width: 861px) { .compose-fab { bottom: 26px; } }'));
ok('cursor wardrobe has 11 designs including the four new cool ones',
  ['bolt:', 'ghost:', 'rocket:', 'crown:'].every((k) => cursorsJs.includes(k)) && cursorsJs.includes('export const CURSORS') && cursorsJs.includes('export const CURSOR_SIZES'));
ok('custom cursor follows the raw pointer event and never waits for rAF',
  cursorsJs.includes("'pointerrawupdate'") && !cursorsJs.includes('requestAnimationFrame(syncFollower)') && cursorsJs.includes("classList.toggle('is-busy'"));
ok('custom cursor is injected into same-origin email iframes and hides on frame enter',
  cursorsJs.includes("st.id = 'cm-cursor-frame'") && cursorsJs.includes("frame.addEventListener('mouseenter', hideFx)") && cursorsJs.includes('export { dressFrame }') && mailJs.includes('dressFrame(f)'));
ok('Simple mode removes the custom cursor, frames and controls, and reacts live to mode changes',
  cursorsJs.includes('isLite') && cursorsJs.includes("window.addEventListener('cmail:lite-changed'") && perfJs.includes("new CustomEvent('cmail:lite-changed'") && settingsJs.includes('const off = isLite()') && settingsJs.includes('const locked = off || noMouse') && settingsJs.includes('disabled: locked') && css.includes("html[data-lite='1'] .cur-fx {"));
ok('every new intro and cursor string exists in both Persian and English',
  ['introWelcomeT', 'introModeSimpleD', 'introCursorD', 'introReplay', 'introDoneT', 'cursorBolt', 'cursorGhost', 'cursorRocket', 'cursorCrown'].every((k) => i18nJs.split('  en: {')[0].includes(`${k}:`) && i18nJs.split('  en: {')[1].includes(`${k}:`)));

// ---------- built bundle ----------
console.log('\n== built bundle ==');
const bundlePath = join(ROOT, 'worker.js');
const bundle = existsSync(bundlePath) ? readFileSync(bundlePath, 'utf8') : '';
ok('bundle embeds boot.js, the view fix, the bell fix and the new strings',
  bundle.includes('boot.js') && bundle.includes('root.classList.add(\'view--full\')') && bundle.includes('registerOverlayCloser') && bundle.includes('bellOffline'));
ok('bundle carries the transform-only loadbar keyframes', bundle.includes('@keyframes loadslideRtl'));
ok('bundle embeds the intro, the new cursor wardrobe, frame injection and the notifications fix',
  bundle.includes('cmail_intro_done') && bundle.includes('cm-cursor-frame') && bundle.includes('cursorBolt') && bundle.includes('.compose-fab {\n  position: fixed !important; z-index: 86;') && !bundle.includes('bgRow'));
ok('package stays at version 3.3.5', JSON.parse(read('package.json')).version === '3.3.5');

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
