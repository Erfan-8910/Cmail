// Cmail — i18n parity check (node scripts/check-i18n.mjs)
// Three languages: fa, en, zh. Fails (exit 1) when any language is missing a
// key, has an extra key, carries an empty value, or uses different {placeholders}.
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
const ph = (v) => (String(v).match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
let bad = 0;
for (const l of langs) {
  const miss = keys.en.filter((k) => !keys[l].includes(k));
  const extra = keys[l].filter((k) => !keys.en.includes(k));
  if (miss.length || extra.length) bad++;
  console.log(`missing in ${l}:`, JSON.stringify(miss), '· extra in', l + ':', JSON.stringify(extra));
  const empty = keys[l].filter((k) => !String(dict[l][k] ?? '').trim());
  if (empty.length) { bad++; console.log(`empty in ${l}:`, JSON.stringify(empty)); }
  const phBad = keys[l].filter((k) => keys.en.includes(k) && ph(dict[l][k]) !== ph(dict.en[k]));
  if (phBad.length) {
    bad++;
    console.log(`placeholder mismatch in ${l}:`, JSON.stringify(phBad.map((k) => `${k} [${ph(dict[l][k])} vs ${ph(dict.en[k])}]`)));
  }
  if (keys[l].join('|') !== keys.en.join('|')) console.log(`note: key order differs in ${l}`);
}
process.exit(bad ? 1 : 0);
