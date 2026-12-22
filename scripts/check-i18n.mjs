// Cmail — i18n parity check (node scripts/check-i18n.mjs)
import { readFileSync } from 'node:fs';

globalThis.localStorage = { getItem: () => null, setItem: () => {} };
Object.defineProperty(globalThis, 'navigator', { value: { language: 'fa' }, configurable: true });
globalThis.document = { documentElement: { dataset: {} }, addEventListener: () => {} };
globalThis.window = { addEventListener: () => {} };

let src = readFileSync(new URL('../public/assets/js/i18n.js', import.meta.url), 'utf8');
// strip ESM keywords, keep assignments
src = src.replace(/export const dict/, 'const dict').replace(/export (let|function|const)/g, '$1');
// remove the trailing applyLang side-effects if any DOM access sneaks in
const fn = new Function(src + '; return dict;');
const dict = fn();
const langs = ['fa', 'en', 'zh'];
const keys = Object.fromEntries(langs.map((l) => [l, Object.keys(dict[l] ?? {})]));
console.log(langs.map((l) => `${l}: ${keys[l].length}`).join(' · '));
let bad = 0;
for (const l of langs) {
  const miss = keys.en.filter((k) => !keys[l].includes(k));
  const extra = keys[l].filter((k) => !keys.en.includes(k));
  if (miss.length || extra.length) bad++;
  console.log(`missing in ${l}:`, JSON.stringify(miss), '· extra in', l + ':', JSON.stringify(extra));
}
process.exit(bad ? 1 : 0);
