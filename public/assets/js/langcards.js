// Cmail — the three-language picker cards (Settings → Appearance and the intro)
// One card per language: native name, a short native sample line, a clear
// selected state, and the reading direction. Tapping applies at once.
import { t } from './i18n.js';
import { h, icon } from './ui.js';

export const LANGUAGES = [
  { id: 'en', nameKey: 'english', sampleKey: 'langSampleEn', dir: 'ltr', dirKey: 'langDirLtr', glyph: 'EN' },
  { id: 'fa', nameKey: 'persian', sampleKey: 'langSampleFa', dir: 'rtl', dirKey: 'langDirRtl', glyph: 'فا' },
  { id: 'zh', nameKey: 'chinese', sampleKey: 'langSampleZh', dir: 'ltr', dirKey: 'langDirLtr', glyph: '中' },
];

export function languageCards({ current, onPick, cls = '' }) {
  const wrap = h('div', { class: `lang-cards ${cls}`.trim(), role: 'radiogroup', 'aria-label': t('lookLangT') });
  for (const l of LANGUAGES) {
    const on = current === l.id;
    wrap.append(h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(on),
      class: `lang-card ${on ? 'is-on' : ''}`, 'data-lang': l.id,
      onclick: () => { if (!on) onPick?.(l.id); },
    },
      h('span', { class: 'lang-card__head' },
        h('span', { class: 'lang-card__glyph', 'aria-hidden': 'true' }, l.glyph),
        h('span', { class: 'lang-card__name', lang: l.id, dir: l.dir }, t(l.nameKey)),
        h('span', { class: 'lang-card__tick', 'aria-hidden': 'true' }, icon('check'))),
      h('span', { class: 'lang-card__sample', lang: l.id, dir: l.dir }, t(l.sampleKey)),
      h('span', { class: 'lang-card__meta' },
        h('span', { class: 'lang-card__dir' }, icon('globe'), t(l.dirKey)),
        h('span', { class: 'lang-card__state' }, t('langCurrent')))));
  }
  return wrap;
}
