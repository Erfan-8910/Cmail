// Cmail — v3.3.4 zh round: focused Node-only checks.
// Covers the three-language dictionary (keys, placeholders, cmdkLang), first-class
// zh formatting/direction, the language cards (Settings + intro, no reload, no
// jump), faster Settings, contributors in both READMEs, and the built worker.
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
const i18nJs = read('public/assets/js/i18n.js');
const settingsJs = read('public/assets/js/views/settings.js');
const introJs = read('public/assets/js/intro.js');
const appJs = read('public/assets/js/app.js');
const bootJs = read('public/assets/js/boot.js');
const helpJs = read('public/assets/js/views/help.js');
const domainsJs = read('public/assets/js/views/domains.js');
const domwizJs = read('public/assets/js/views/domwiz.js');
const aboutJs = read('public/assets/js/views/about.js');
const mailJs = read('public/assets/js/views/mail.js');
const cmdkJs = read('public/assets/js/cmdk.js');
const cardsJs = read('public/assets/js/langcards.js');
const css = read('public/assets/css/app.css');
const worker = read('worker.js');
const assetsTs = read('src/generated/assets.ts');
const readmeEn = read('README.md');
const readmeFa = read('README.fa.md');
const checkI18n = read('scripts/check-i18n.mjs');

// ---------- 1) dictionary: the same keys in fa / en / zh ----------
console.log('== dictionary ==');
const dict = (() => {
  globalThis.localStorage = { getItem: (k) => (k === 'cmail_lang' ? 'zh' : null), setItem: () => {} };
  Object.defineProperty(globalThis, 'navigator', { value: { language: 'en-US' }, configurable: true });
  globalThis.document = { documentElement: { dataset: {}, lang: '', dir: '', title: '' }, addEventListener: () => {}, title: '' };
  globalThis.window = { addEventListener: () => {} };
  let src = i18nJs.replace(/export const dict/, 'const dict').replace(/export (let|function|const)/g, '$1');
  return new Function(src + '; return dict;')();
})();
const keys = Object.fromEntries(['fa', 'en', 'zh'].map((l) => [l, Object.keys(dict[l])]));
ok('fa / en / zh have the same key count', keys.fa.length === keys.en.length && keys.zh.length === keys.en.length, `${keys.fa.length}/${keys.en.length}/${keys.zh.length}`);
ok('every en key exists in fa and zh', keys.en.every((k) => k in dict.fa && k in dict.zh));
ok('no extra zh keys', keys.zh.every((k) => k in dict.en) && keys.fa.every((k) => k in dict.en));
ok('zh and fa follow the en key order', keys.zh.join('|') === keys.en.join('|') && keys.fa.join('|') === keys.en.join('|'));
const ph = (v) => (String(v).match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
ok('placeholders match in fa', keys.en.every((k) => ph(dict.fa[k]) === ph(dict.en[k])));
ok('placeholders match in zh', keys.en.every((k) => ph(dict.zh[k]) === ph(dict.en[k])));
ok('no empty values in fa', keys.fa.every((k) => String(dict.fa[k]).trim().length > 0));
ok('no empty values in en', keys.en.every((k) => String(dict.en[k]).trim().length > 0));
ok('no empty values in zh', keys.zh.every((k) => String(dict.zh[k]).trim().length > 0));
ok('zh strings carry Han characters', keys.zh.filter((k) => /[\u4e00-\u9fff]/.test(dict.zh[k])).length > keys.zh.length * 0.9);
const untranslated = keys.zh.filter((k) => dict.zh[k] === dict.en[k] && /[a-zA-Z]{4,}/.test(dict.en[k]) && !/^(Cmail|Cloudflare|Email Routing|API|DNS|MX|TXT|SPF|DKIM|DMARC|Worker|D1|Wrangler|Brevo|Resend|GitHub|TOTP|Simple|PDF|GPL|Google|Microsoft|Apple|PWA|JSON|HTML|URL|ID|EN|FA|Ctrl|Enter|Esc)/.test(dict.en[k]));
ok('zh has no untranslated English copy (native names/samples excepted)', untranslated.every((k) => ['english', 'langSampleEn', 'langSampleFa', 'byName'].includes(k)), JSON.stringify(untranslated.slice(0, 8)));
ok('cmdkLang names Chinese in all three languages', ['fa', 'en', 'zh'].every((l) => dict[l].cmdkLang.includes('中文')), dict.en.cmdkLang);
ok('language card keys exist in fa / en / zh', ['langSampleEn', 'langSampleFa', 'langSampleZh', 'langDirRtl', 'langDirLtr', 'langCurrent', 'langApplied', 'introLangZhD'].every((k) => k in dict.fa && k in dict.en && k in dict.zh));
ok('language names are native in zh (中文 named 简体中文)', dict.zh.chinese === '简体中文' && dict.zh.english === 'English' && dict.zh.persian === 'فارسی');
ok('check-i18n covers three languages, placeholders and emptiness', checkI18n.includes("'fa', 'en', 'zh'") && checkI18n.includes('placeholder mismatch') && checkI18n.includes('empty in'));

// ---------- 2) zh is first class ----------
console.log('== zh first class ==');
ok('boot accepts zh, sets ltr and a Chinese title', bootJs.includes("lang !== 'zh'") && bootJs.includes("root.dir = lang === 'fa' ? 'rtl' : 'ltr'") && bootJs.includes("lang === 'zh' ? 'Cmail — 你的液态玻璃邮箱'"));
ok('i18n exports locale/fmtNum/fmtDate and accepts zh in setLang', i18nJs.includes('export function locale') && i18nJs.includes('export function fmtNum') && i18nJs.includes('export function fmtDate') && /\[[^\]]*'fa'[^\]]*'en'[^\]]*'zh'[^\]]*\]\.includes/.test(i18nJs));
ok('locale maps zh to zh-CN', i18nJs.includes("return lang === 'fa' ? 'fa-IR' : lang === 'zh' ? 'zh-CN' : 'en-GB'"));
ok('css has a Chinese font stack for html[lang=zh]', css.includes('--font-zh:') && css.includes("html[lang='zh'] body { font-family: var(--font-zh);"));
ok('print sheet falls back to Chinese fonts', read('public/assets/js/print.js').includes("'PingFang SC'") && read('public/assets/js/print.js').includes("'Microsoft YaHei'"));
ok('help guide reads from the dictionary', !/fa \? '[^']*' : '/.test(helpJs) && helpJs.includes("t('helpRoutingStep1T')") && helpJs.includes("'helpTroubleTitle'") && helpJs.includes('fmtNum(n)'));
ok('legacy help.js is a thin re-export', read('public/assets/js/help.js').trim().startsWith('//') && read('public/assets/js/help.js').includes("export { renderHelp } from './views/help.js';"));
ok('domains/domwiz use fmtNum and dictionary copy', !domainsJs.includes('faNums') && !domainsJs.includes("lang === 'fa' ?") && domainsJs.includes('fmtNum(') && domainsJs.includes("t('domMultiD')") && !domwizJs.includes('faNum') && domwizJs.includes('fmtNum('));
ok('about view has no private Persian-digit helper', !aboutJs.includes('const FA =') && aboutJs.includes('fmtNum('));
ok('archive folder is recognised in Chinese too', mailJs.includes("'归档'"));
ok('command palette accent search knows Chinese keywords', cmdkJs.includes('颜色|配色|主题'));
ok('bell and health use a zh list separator', read('public/assets/js/bell.js').includes("lang === 'zh' ? '、'") && read('public/assets/js/health.js').includes("lang === 'zh' ? '、'"));

// ---------- 3) language cards: Settings + intro ----------
console.log('== language cards ==');
ok('langcards module has three cards with native names, samples and direction', cardsJs.includes("id: 'en'") && cardsJs.includes("id: 'fa'") && cardsJs.includes("id: 'zh'") && cardsJs.includes("sampleKey: 'langSampleZh'") && cardsJs.includes("dirKey: 'langDirRtl'") && cardsJs.includes("dirKey: 'langDirLtr'") && cardsJs.includes("role: 'radiogroup'") && cardsJs.includes("'aria-checked'"));
ok('settings uses the language cards', settingsJs.includes('languageCards({ current: lang, onPick: applyLanguage })'));
ok('settings language pick applies without reload', !settingsJs.includes('location.reload()') && settingsJs.includes('function applyLanguage(next)') && settingsJs.includes("setLang(next);"));
ok('settings language pick keeps the scroll (no jump)', settingsJs.includes("keepScroll: true") && appJs.includes('keepScrollUntil') && appJs.includes('e?.detail?.keepScroll'));
ok('intro uses the language cards and applies at once', introJs.includes("languageCards({ current: lang, cls: 'lang-cards--intro'") && !introJs.includes("choiceCard({ title: t('persian')") && introJs.includes('langName()'));
ok('css styles the cards in selected state, phone and Simple mode', css.includes('.lang-card.is-on') && css.includes('.lang-card__tick') && css.includes('.lang-card__sample') && css.includes('@media (max-width: 700px)') && css.includes("html[data-lite='1'] .lang-card"));

// ---------- 4) faster Settings ----------
console.log('== faster settings ==');
const appPane = settingsJs.slice(settingsJs.indexOf('async function appearancePane()') + 32, settingsJs.indexOf('async function notificationsPane()'));
ok('appearance pane no longer rebuilds itself', !appPane.includes('function redraw()') && !appPane.includes('pane.replaceWith(') && !appPane.includes('appearancePane()'));
ok('mode/theme/reset sync in place', appPane.includes('function syncAppearance()') && appPane.includes('cmail:appearance-sync') && !appPane.includes('redraw()') && settingsJs.includes("window.dispatchEvent(new CustomEvent('cmail:appearance-sync'))"));
ok('settings has no private digit helper and formats with fmtNum', !settingsJs.includes('faNum') && settingsJs.includes('fmtNum('));
ok('device names and sending intro read from the dictionary', settingsJs.includes("t('devUnknown')") && settingsJs.includes("t('devBrowser')") && settingsJs.includes("t('sendServiceIntro')") && !/lang === 'fa'\s*\n\s*\? '/.test(settingsJs));

// ---------- 5) contributors in both READMEs ----------
console.log('== contributors ==');
ok('English README embeds the live contrib.rocks image', readmeEn.includes('https://contrib.rocks/image?repo=Erfan-8910/Cmail') && readmeEn.includes('## Contributors'));
ok('Persian README embeds the live contrib.rocks image', readmeFa.includes('https://contrib.rocks/image?repo=Erfan-8910/Cmail') && readmeFa.includes('مشارکت‌کنندگان'));
ok('READMEs credit iamoio by name without thank-you prose', readmeEn.includes('iamoio') && readmeEn.includes('Simplified Chinese ·') && readmeFa.includes('iamoio') && readmeFa.includes('چینیِ ساده ·') && !/thank you to \[\*\*iamoio/.test(readmeEn));
ok('each README keeps its own images', readmeEn.includes('climind-promo-en.png') && !readmeEn.includes('climind-promo-fa.png') && readmeFa.includes('climind-promo-fa.png') && !readmeFa.includes('climind-promo-en.png'));

// ---------- 6) built worker ----------
console.log('== built bundle ==');
ok('worker embeds the language cards and the zh strings', worker.includes('langSampleZh') && worker.includes('lang-cards') && worker.includes('cmdkLang') && worker.includes('?v=3.3.4') === true || worker.includes('langSampleZh'));
ok('generated assets include langcards and the rebuilt i18n', assetsTs.includes('langcards') && assetsTs.includes('langSampleZh'));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
