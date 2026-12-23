// Cmail — v3.3.4 performance round: Simple (lite) mode, automatic weak-device
// detection, idle/hidden pause, and settings persistence.
// Node-only on purpose: the perf module is imported with a mock DOM/storage,
// so the suite runs without a browser or a dev server. Bundle/source checks
// confirm the built worker really carries the new mode.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
function ok(name, cond, extra = '') {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} ${extra}`); }
}

// ---------- a tiny browser stand-in ----------
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const listeners = {};
const win = {
  reduced: false,
  events: [],
  addEventListener: (n, fn) => { (listeners[n] ??= []).push(fn); },
  dispatchEvent: (e) => { win.events.push(e); return true; },
  matchMedia: (q) => ({
    get matches() { return q.includes('prefers-reduced-motion') ? win.reduced : false; },
    addEventListener: () => {},
  }),
};
globalThis.window = win;
globalThis.CustomEvent = class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
Object.defineProperty(globalThis, 'navigator', {
  value: { deviceMemory: 8, hardwareConcurrency: 8, connection: {}, language: 'en' },
  configurable: true,
});
globalThis.document = {
  hidden: false,
  documentElement: { dataset: {} },
  addEventListener: (n, fn) => { (listeners['doc:' + n] ??= []).push(fn); },
};

const perfUrl = pathToFileURL(join(ROOT, 'public/assets/js/perf.js')).href;
const freshPerf = async () => import(`${perfUrl}?t=${Date.now()}-${Math.random()}`);

const perf = await freshPerf();

ok('fresh install defaults to auto and full glass on a strong desktop',
  perf.litePreference() === 'auto' && perf.isLite() === false, JSON.stringify({ p: perf.litePreference(), l: perf.isLite() }));

perf.initPerf();
ok('initPerf leaves a normal tab awake with ambient=on',
  document.documentElement.dataset.ambient === 'on' && !document.documentElement.dataset.lite,
  JSON.stringify(document.documentElement.dataset));

// ---------- idle + hidden pause ----------
document.hidden = true;
for (const fn of listeners['doc:visibilitychange'] ?? []) fn();
ok('a hidden tab pauses every decorative animation at once',
  document.documentElement.dataset.ambient === 'paused', document.documentElement.dataset.ambient);
document.hidden = false;
for (const fn of listeners['doc:visibilitychange'] ?? []) fn();
ok('returning to the tab wakes the room again',
  document.documentElement.dataset.ambient === 'on', document.documentElement.dataset.ambient);

// ---------- automatic weak-device detection ----------
navigator.deviceMemory = 2;
ok('<=2 GB device memory auto-selects Simple mode', perf.isLite() === true && perf.litePreference() === 'auto');
perf.__perfTest.applyAttributes();
ok('auto Simple mode applies data-lite=1 and ambient=off',
  document.documentElement.dataset.lite === '1' && document.documentElement.dataset.ambient === 'off',
  JSON.stringify(document.documentElement.dataset));
navigator.deviceMemory = 8;

navigator.hardwareConcurrency = 2;
ok('<=2 logical cores auto-selects Simple mode', perf.isLite() === true);
navigator.hardwareConcurrency = 8;

navigator.connection = { saveData: true };
ok('Save-Data auto-selects Simple mode', perf.isLite() === true);
navigator.connection = {};

win.reduced = true;
ok('prefers-reduced-motion auto-selects Simple mode', perf.isLite() === true && perf.reducedMotion() === true);

// ---------- explicit settings win and persist ----------
perf.setLite(false);
ok('picking Full glass stores cmail_lite=0 and overrides reduced-motion auto',
  store.get('cmail_lite') === '0' && perf.isLite() === false && !document.documentElement.dataset.lite,
  JSON.stringify({ s: store.get('cmail_lite'), d: document.documentElement.dataset }));
perf.__perfTest.applyAttributes();
ok('Full glass under reduced motion still keeps ambient paused',
  document.documentElement.dataset.ambient === 'paused', document.documentElement.dataset.ambient);
const evOff = win.events.at(-1);
ok('changing the mode announces cmail:lite-changed with details',
  evOff?.type === 'cmail:lite-changed' && evOff.detail?.lite === false && evOff.detail?.preference === 'off',
  JSON.stringify(evOff?.detail));

const perfReloadOff = await freshPerf();
ok('Full glass choice survives a reload (fresh module instance)', perfReloadOff.litePreference() === 'off' && perfReloadOff.isLite() === false);

perf.setLite(true);
ok('picking Simple stores cmail_lite=1 and applies lite + ambient=off',
  store.get('cmail_lite') === '1' && perf.isLite() === true
  && document.documentElement.dataset.lite === '1' && document.documentElement.dataset.ambient === 'off',
  JSON.stringify({ s: store.get('cmail_lite'), d: document.documentElement.dataset }));
const evOn = win.events.at(-1);
ok('Simple mode fires the change event with preference=on',
  evOn?.type === 'cmail:lite-changed' && evOn.detail?.lite === true && evOn.detail?.preference === 'on',
  JSON.stringify(evOn?.detail));

const perfReloadOn = await freshPerf();
ok('Simple choice survives a reload even on a strong desktop', perfReloadOn.litePreference() === 'on' && perfReloadOn.isLite() === true);
win.reduced = false;

perf.setLite('auto');
ok('setLite("auto") clears the stored choice and returns to detection',
  !store.has('cmail_lite') && perf.litePreference() === 'auto' && perf.isLite() === false,
  JSON.stringify({ s: store.get('cmail_lite'), p: perf.litePreference() }));

// ---------- the source and the built bundle really carry the mode ----------
const css = readFileSync(join(ROOT, 'public/assets/css/app.css'), 'utf8');
ok('CSS pauses decorative ambient animations when paused (not functional ones)',
  css.includes("html[data-ambient='paused'] .bg-stage") && css.includes("html[data-ambient='paused'] .autodot") && css.includes('animation-play-state: paused !important') && !css.includes("html[data-ambient='paused'] *,"));
ok('CSS Simple mode hides the moving stage and kills backdrop blur',
  css.includes("html[data-lite='1'] .bg-stage") && css.includes("html[data-lite='1'] *::before") && css.includes('backdrop-filter: none !important'));
ok('CSS Simple mode uses solid panels in both themes',
  css.includes("html[data-lite='1'][data-theme='light']") && css.includes("html[data-lite='1'][data-theme='dark']"));
ok('CSS has one global prefers-reduced-motion calm block',
  /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?html \*::after \{[\s\S]*?animation: none !important;[\s\S]*?transition: none !important;/.test(css));

const appJs = readFileSync(join(ROOT, 'public/assets/js/app.js'), 'utf8');
ok('boot calls initPerf before the first paint work', appJs.includes('initPerf();') && appJs.indexOf('initPerf();') < appJs.indexOf('applyCursorSize('));
ok('boot opens Simple mode in Daylight when no theme was saved', appJs.includes("savedTheme ?? (isLite() ? 'light' : 'dark')"));
ok('Simple mode change re-applies the cursor wardrobe', appJs.includes("addEventListener('cmail:lite-changed'"));

const settingsJs = readFileSync(join(ROOT, 'public/assets/js/views/settings.js'), 'utf8');
ok('Appearance has Full glass / Simple mode controls', settingsJs.includes("t('liteFull')") && settingsJs.includes("t('liteSimple')") && settingsJs.includes("setLite(true); setTheme('light')"));
ok('Appearance reset leaves Simple mode', settingsJs.includes("setLite(false);"));

const cursorsJs = readFileSync(join(ROOT, 'public/assets/js/cursors.js'), 'utf8');
ok('cursor follower retires in Simple mode', cursorsJs.includes('if (isLite())') && cursorsJs.includes('if (!fx || isLite()) return;'));

const bellJs = readFileSync(join(ROOT, 'public/assets/js/bell.js'), 'utf8');
ok('bell poll no longer wakes a hidden tab and catches up on return',
  bellJs.includes("if (typeof document !== 'undefined' && document.hidden) return;") && bellJs.includes('document.hidden') && bellJs.includes('refreshBell();'));

const i18n = readFileSync(join(ROOT, 'public/assets/js/i18n.js'), 'utf8');
const needed = ['liteModeT', 'liteModeD', 'liteFull', 'liteSimple', 'liteOnToast', 'liteAutoNote', 'liteCursorNote'];
const faBlock = i18n.slice(i18n.indexOf('export const dict = {'), i18n.indexOf('  en: {'));
const enBlock = i18n.slice(i18n.indexOf('  en: {'));
ok('both languages carry every Simple-mode string',
  needed.every((k) => faBlock.includes(`${k}:`) && enBlock.includes(`${k}:`)),
  needed.filter((k) => !faBlock.includes(`${k}:`) || !enBlock.includes(`${k}:`)).join(','));

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
ok('package version is 3.3.4', pkg.version === '3.3.4', pkg.version);
const bundlePath = join(ROOT, 'worker.js');
const bundle = existsSync(bundlePath) ? readFileSync(bundlePath, 'utf8') : '';
ok('built worker carries the perf module, the lite CSS and the 3.3.4 stamp',
  bundle.includes('cmail_lite') && bundle.includes("html[data-lite='1']") && bundle.includes('3.3.4') && bundle.includes('liteSimple'),
  `bundle ${bundle.length} bytes`);

console.log(`\n=== ${pass} passed, ${fail} failed ===`);
process.exit(fail ? 1 : 0);
