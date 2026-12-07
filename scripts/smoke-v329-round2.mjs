// Cmail v3.2.9 — visual smoke for the fix round (cursor follower, island, notify copy).
// Boots a real Chromium, emulates a fine pointer, walks the login screen and the
// cursor wardrobe states; prints PASS/FAIL per check.
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} ${extra}`); }
};

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  locale: 'fa-IR',
});
const page = await ctx.newPage();
await page.emulateMedia({ media: 'screen' });
await page.addInitScript(() => {
  // the honest emulation: headless reports a coarse pointer — patch
  // matchMedia in place, keeping the real MediaQueryList object intact
  // (spreading it into a plain object breaks Playwright's own internals)
  const orig = window.matchMedia.bind(window);
  window.matchMedia = (q) => {
    const m = orig(q);
    if (q.includes('pointer: fine')) {
      try { Object.defineProperty(m, 'matches', { get: () => true, configurable: true }); }
      catch { m.matches = true; }
    }
    return m;
  };
});
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.setItem('cmail_cursor', 'orb'));
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);

// 1 — the follower exists, wears the design, the document steps aside
ok('html carries cur-fx-on', await page.evaluate(() => document.documentElement.classList.contains('cur-fx-on')));
ok('the follower is on the page', await page.evaluate(() => !!document.querySelector('.cur-fx')));
ok('design is orb', await page.evaluate(() => document.querySelector('.cur-fx')?.dataset.design === 'orb'));
ok('glyph is drawn', await page.evaluate(() => (document.querySelector('.cur-fx__dot svg')?.innerHTML || '').includes('circle')));

// 2 — the pointer path: move → visible, hover a button → halo, down → press
await page.mouse.move(200, 300);
await page.waitForTimeout(120);
ok('follower follows the pointer', await page.evaluate(() => {
  const fx = document.querySelector('.cur-fx');
  return fx?.classList.contains('is-in') && fx.style.transform.includes('200');
}));
const pt = await page.evaluate(() => {
  const el = [...document.querySelectorAll('button, a, [role="button"]')]
    .find((x) => x.offsetParent !== null && x.getBoundingClientRect().width > 4);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
});
if (pt) {
  await page.mouse.move(pt.x, pt.y);
  await page.waitForTimeout(160);
  ok('halo over a pressable', await page.evaluate(() => document.querySelector('.cur-fx')?.classList.contains('is-hand')));
  await page.mouse.down();
  await page.waitForTimeout(90);
  ok('press burst state', await page.evaluate(() => document.querySelector('.cur-fx')?.classList.contains('is-press')));
  await page.mouse.up();
} else ok('halo/press smoke (no pressable found)', false, 'no button on the page');

// 3 — text field: the native I-beam returns, the follower steps aside
const inp = await page.$('input, textarea');
if (inp) {
  const ib = await inp.boundingBox();
  if (ib) {
    await page.mouse.move(ib.x + ib.width / 2, ib.y + ib.height / 2);
    await page.waitForTimeout(160);
    ok('follower steps aside over text fields', await page.evaluate(() => document.querySelector('.cur-fx')?.classList.contains('is-text')));
    ok('native text cursor on the field', await inp.evaluate((el) => getComputedStyle(el).cursor === 'text'));
  } else ok('text field smoke (no box)', true);
} else ok('text field smoke (none on page)', true);

// 4 — default clears everything
await page.evaluate(() => localStorage.setItem('cmail_cursor', 'default'));
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(800);
ok('default returns the native pointer', await page.evaluate(() =>
  !document.documentElement.classList.contains('cur-fx-on') && !document.querySelector('.cur-fx')));

// 5 — no page errors through the whole walk (a 401 from /api/auth/me before
// sign-in is the app speaking honestly, not a defect)
const real = errors.filter((e) => !/401/.test(e) || !/Failed to load resource/.test(e));
ok('zero page errors', real.length === 0, real.slice(0, 3).join(' | '));

await browser.close();
console.log(`\nvisual smoke: ${pass} passed · ${fail} failed`);
process.exit(fail ? 1 : 0);
