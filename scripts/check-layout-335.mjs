// Cmail — v3.3.5 responsive layout sweep.
// Drives a real browser through every width × both orientations where the
// viewport is wider than tall, three languages, both themes and Simple mode
// (320–1920). Fails on horizontal overflow, top-bar overlap with the content,
// clipped mail-row text or rows that move when a letter is selected.
//
// Needs Playwright with Chromium available (local or global). Usage:
//   BASE_URL=http://127.0.0.1:8787 CMO_EMAIL=... CMO_PASS=... node scripts/check-layout-335.mjs
//   BASE_URL=https://cmail-demo-... CMO_EMAIL=erfan CMO_PASS=... node scripts/check-layout-335.mjs
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const EMAIL = process.env.CMO_EMAIL || '';
const PASS = process.env.CMO_PASS || '';
const WIDTHS = [320, 360, 390, 412, 430, 768, 1024, 1280, 1440, 1920];
const HEIGHTS = { 320: 700, 360: 780, 390: 844, 412: 915, 430: 932, 768: 1024, 1024: 768, 1280: 800, 1440: 900, 1920: 1080 };
const LANGS = ['fa', 'en', 'zh'];
const THEMES = ['dark', 'light'];
const LITES = ['0', '1'];

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  try {
    const g = process.env.PLAYWRIGHT_PATH || '/usr/lib/node_modules/playwright/index.mjs';
    ({ chromium } = await import(g));
  } catch {
    console.error('Playwright is not installed here. Install it (npm i -D playwright && npx playwright install chromium) or run this sweep through the preview browser.');
    process.exit(2);
  }
}

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
let failures = 0;
const bad = (m) => { failures++; console.log(`FAIL  ${m}`); };

// sign in once (if credentials are given)
await page.goto(BASE + '/#/login', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(700);
if (EMAIL && PASS && await page.locator('input[type="password"], input[name="password"]').count()) {
  const inputs = page.locator('form input, .auth-card input');
  const user = page.locator('input[name="username"], input[name="email"], input[type="text"]').first();
  if (await user.count()) await user.fill(EMAIL);
  const pw = page.locator('input[type="password"]').first();
  if (await pw.count()) await pw.fill(PASS);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1600);
}

for (const lang of LANGS) {
  for (const theme of THEMES) {
    for (const lite of LITES) {
      await page.evaluate(([lang, theme, lite]) => {
        localStorage.setItem('cmail_lang', lang);
        localStorage.setItem('cmail_theme', theme);
        localStorage.setItem('cmail_lite', lite);
        localStorage.setItem('cmail_acct', '');
      }, [lang, theme, lite]);
      for (const w of WIDTHS) {
        const h = HEIGHTS[w] || 900;
        for (const orient of ['portrait', 'landscape']) {
          const vw = orient === 'portrait' ? w : Math.max(w, Math.round(h * 1.25));
          const vh = orient === 'portrait' ? h : Math.min(h, w);
          await page.setViewportSize({ width: vw, height: vh });
          await page.goto(BASE + '/#/mail', { waitUntil: 'domcontentloaded' });
          await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
          await page.waitForSelector('.inbox-card', { timeout: 8000 }).catch(() => {});
          await page.waitForTimeout(350);
          const m = await page.evaluate(() => {
            const de = document.documentElement;
            const bar = document.querySelector('.pillbar')?.getBoundingClientRect();
            const main = (document.querySelector('.mail__main') || document.querySelector('.inbox-card'))?.getBoundingClientRect();
            const rows = [...document.querySelectorAll('.email-row')].slice(0, 6);
            let clip = 0;
            for (const r of rows) {
              const rr = r.getBoundingClientRect();
              const ava = r.querySelector('.email-row__ava, .select-box')?.getBoundingClientRect();
              for (const el of r.querySelectorAll('.email-row__from, .email-row__subj, .email-row__prev, .email-row__time')) {
                const b = el.getBoundingClientRect();
                if (!b.width) continue;
                const rtl = getComputedStyle(document.documentElement).direction === 'rtl';
                if (ava && ava.width) {
                  const overlapsY = b.bottom > ava.top + 2 && b.top < ava.bottom - 2;
                  const under = rtl ? b.right > ava.left + 1 && b.left < ava.right : b.left < ava.right - 1 && b.right > ava.left;
                  if (overlapsY && under) clip++;
                }
                if (b.left < rr.left - 1 || b.right > rr.right + 1) clip++;
              }
            }
            return {
              overflowX: de.scrollWidth - de.clientWidth,
              barBottom: bar ? bar.bottom : 0,
              mainTop: main ? main.top : 0,
              hasAlert: document.body.classList.contains('has-alert'),
              rows: rows.length, clip,
              lite: de.dataset.lite, theme: de.dataset.theme, lang: de.lang || de.getAttribute('lang'),
            };
          });
          const tag = `${lang}/${theme}/lite=${lite} ${vw}x${vh}`;
          if (m.overflowX > 1) bad(`${tag}: horizontal overflow ${m.overflowX}px`);
          if (m.rows && m.mainTop < m.barBottom - 6) bad(`${tag}: content under the top bar (mainTop ${Math.round(m.mainTop)} < bar ${Math.round(m.barBottom)})`);
          if (m.clip) bad(`${tag}: ${m.clip} row text overlaps avatar/edge`);
          // selection must not move the list or the page
          if (orient === 'portrait' && m.rows && (w === 320 || w === 390 || w === 1440)) {
            const before = await page.evaluate(() => {
              const l = document.querySelector('.inbox-card__list');
              const r = document.querySelector('.email-row');
              return { st: l?.scrollTop ?? 0, top: l?.getBoundingClientRect().top ?? 0, h: r?.getBoundingClientRect().height ?? 0, y: r?.getBoundingClientRect().top ?? 0 };
            });
            const box = page.locator('.email-row .select-box, .email-row .email-row__ava').first();
            if (await box.count()) await box.click({ position: { x: 4, y: 4 } }).catch(() => {});
            await page.waitForTimeout(260);
            const after = await page.evaluate(() => {
              const l = document.querySelector('.inbox-card__list');
              const r = document.querySelector('.email-row');
              return { st: l?.scrollTop ?? 0, top: l?.getBoundingClientRect().top ?? 0, h: r?.getBoundingClientRect().height ?? 0, y: r?.getBoundingClientRect().top ?? 0, bulk: !document.querySelector('.inbox-bulk')?.classList.contains('hidden') };
            });
            if (after.top !== before.top || after.y !== before.y || after.st !== before.st || after.h !== before.h) bad(`${tag}: selection moved the list (${JSON.stringify({ before, after })})`);
            if (after.bulk) {
              await page.locator('.inbox-bulk [data-act="clear"]').click().catch(() => {});
              await page.waitForTimeout(160);
              const cleared = await page.evaluate(() => ({
                bulkHidden: document.querySelector('.inbox-bulk')?.classList.contains('hidden'),
                selected: document.querySelectorAll('.email-row.is-selected').length,
                selecting: document.querySelector('.mail')?.classList.contains('is-selecting'),
              }));
              if (!cleared.bulkHidden || cleared.selected || cleared.selecting) bad(`${tag}: clear selection left state behind ${JSON.stringify(cleared)}`);
            }
          }
        }
        console.log(`ok    ${lang}/${theme}/lite=${lite} ${w}px`);
      }
    }
  }
}

await browser.close();
console.log(`\n=== layout sweep: ${failures} failure(s) ===`);
process.exit(failures ? 1 : 0);
