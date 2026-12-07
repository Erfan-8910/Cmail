// Cmail v3.2.9 — island functional smoke: playTrack with the letter's papers,
// the morph open/collapse, and the strip's honesty when no letter facts exist.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:8787';
const WAV = 'data:audio/wav;base64,' + readFileSync('/tmp/wav.b64', 'utf8').trim();
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name} ${extra}`); }
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, locale: 'fa-IR' });
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);

// the island module walks in directly — its own imports resolve relative
const res = await page.evaluate(async (wav) => {
  const m = await import('/assets/js/player.js?v=smoke');
  m.playTrack({
    url: wav,
    title: 'آهنگِ آزمایشی.mp3',
    subtitle: 'فرستندهٔ نامه',
    mail: { from: 'علی · ali@example.com', subject: 'فایل صوتی کنفرانس', date: 1793400000000 },
  });
  const el = document.getElementById('audio-island');
  const pick = (s) => el?.querySelector(s)?.textContent?.trim() ?? null;
  return {
    exists: !!el,
    inClass: el?.classList.contains('is-in'),
    openBefore: el?.classList.contains('is-open'),
    mini: pick('.island__mini .island__title'),
    stripHidden: el?.querySelector('.island__mailinfo')?.hidden,
    subject: pick('.island__misubject'),
    from: pick('.island__mifrom'),
    dateTxt: pick('.island__midate'),
  };
}, WAV);
ok('island builds and rises', res.exists && res.inClass);
ok('collapsed at arrival (a pill, not a window)', !res.openBefore);
ok('mini face carries the track name', res.mini === 'آهنگِ آزمایشی.mp3');
ok('mailinfo strip lands with the letter', res.stripHidden === false);
ok('strip names the subject', res.subject === 'فایل صوتی کنفرانس');
ok('strip names the sender', res.from === 'علی · ali@example.com');
ok('strip shows the date', /^[\d۰-۹]/.test(res.dateTxt || ''), `got: ${res.dateTxt}`);

// tap the pill → the full player; tap the chevron → back to the pill
const open = await page.evaluate(() => {
  const el = document.getElementById('audio-island');
  el.querySelector('.island__mini').click();
  return el.classList.contains('is-open');
});
await page.waitForTimeout(500);
ok('mini tap morphs to the full player', open);
const collapse = await page.evaluate(() => {
  const el = document.getElementById('audio-island');
  el.querySelector('.island__chevron').click();
  return !el.classList.contains('is-open');
});
ok('chevron returns the pill', collapse);

// no letter facts → the strip steps away honestly
const honest = await page.evaluate(async (wav) => {
  const m = await import('/assets/js/player.js?v=smoke');
  m.playTrack({ url: wav, title: 'بدون نامه', subtitle: '' });
  const el = document.getElementById('audio-island');
  return el?.querySelector('.island__mailinfo')?.hidden === true;
}, WAV);
ok('no letter facts, no strip', honest);

await page.evaluate(async () => { (await import('/assets/js/player.js?v=smoke')).closePlayer(); });
ok('closePlayer retires the island', await page.evaluate(() => !document.getElementById('audio-island')));

await browser.close();
console.log(`\nisland smoke: ${pass} passed · ${fail} failed`);
process.exit(fail ? 1 : 0);
