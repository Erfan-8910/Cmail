// Cmail — first-run intro (v3.3.4 field round 2)
// Shown once on first launch (localStorage cmail_intro_done) and reachable
// again from Settings → Appearance. Three friendly steps: welcome, live
// preferences (language, theme, display mode, accent, pointer) with full
// explanations and a real preview, then a ready summary. Every choice
// applies at once using the same setters the Settings view uses.
import { t, lang, setLang } from './i18n.js';
import { h, clear, icon } from './ui.js';
import { CURSORS, CURSOR_SIZES, currentCursor, applyCursor, currentCursorSize, applyCursorSize, cursorPreview, HAS_DESIGN } from './cursors.js';
import { isLite, setLite } from './perf.js';

const DONE_KEY = 'cmail_intro_done';
const STEPS = 3;

const PALETTES = [
  { key: 'green', light: '#b4cda3', deep: '#4f8f60' },
  { key: 'blue', light: '#9ec8dd', deep: '#3f7f9e' },
  { key: 'purple', light: '#c2a7e2', deep: '#7e5fa6' },
  { key: 'amber', light: '#eec27e', deep: '#a06a24' },
  { key: 'rose', light: '#f0b6c4', deep: '#bf5470' },
  { key: 'cyan', light: '#8fd8d2', deep: '#2f8f8a' },
  { key: 'orange', light: '#f0b084', deep: '#c06a2a' },
  { key: 'lime', light: '#cfe39a', deep: '#7ba03a' },
  { key: 'teal', light: '#9ad4c0', deep: '#2e8570' },
  { key: 'indigo', light: '#aab3ee', deep: '#5560c0' },
  { key: 'slate', light: '#b3c0cf', deep: '#5d7285' },
  { key: 'crimson', light: '#eda9a4', deep: '#bb4a42' },
];

function paletteLabel(key) {
  const map = {
    green: 'paletteGreen', blue: 'paletteBlue', purple: 'palettePurple', amber: 'paletteAmber',
    rose: 'paletteRose', cyan: 'paletteCyan', orange: 'paletteOrange', lime: 'paletteLime',
    teal: 'paletteTeal', indigo: 'paletteIndigo', slate: 'paletteSlate', crimson: 'paletteCrimson',
  };
  return t(map[key] ?? 'paletteGreen');
}

function applyTheme(mode) {
  if (typeof window.__cmailSetTheme === 'function') { window.__cmailSetTheme(mode); return; }
  document.documentElement.dataset.theme = mode;
  try { localStorage.setItem('cmail_theme', mode); } catch { /* private */ }
}

function applyAccent(key) {
  if (typeof window.__cmailSetAccent === 'function') { window.__cmailSetAccent(key); return; }
  document.documentElement.dataset.accent = key;
  try { localStorage.setItem('cmail_accent', key); } catch { /* private */ }
}

let openRoot = null;

export function showIntro({ replay = false } = {}) {
  if (typeof document === 'undefined' || openRoot) return;
  const startLang = lang;
  let step = replay ? 1 : 0;

  const root = h('div', { class: 'intro-back', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'intro-title' });
  openRoot = root;
  document.documentElement.classList.add('intro-open');

  const orbs = h('div', { class: 'intro__orbs', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
  const panel = h('div', { class: 'intro__panel', tabindex: '-1' });
  root.append(orbs, panel);
  document.body.append(root);
  requestAnimationFrame(() => root.classList.add('is-in'));

  function close() {
    if (!openRoot) return;
    openRoot = null;
    try { localStorage.setItem(DONE_KEY, '1'); } catch { /* private */ }
    document.removeEventListener('keydown', onKey);
    document.documentElement.classList.remove('intro-open');
    root.classList.remove('is-in');
    root.classList.add('is-out');
    setTimeout(() => root.remove(), 240);
    if (replay || lang !== startLang) {
      // repaint the app behind the intro with the chosen language / theme
      setTimeout(() => window.dispatchEvent(new CustomEvent('cmail:rerender')), 20);
    }
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const items = [...root.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  document.addEventListener('keydown', onKey);

  // ---------- shared pieces ----------
  function previewCard() {
    const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    const accent = document.documentElement.dataset.accent || 'green';
    const lite = isLite();
    const mode = lite ? t('liteSimple') : t('liteFull');
    const pal = PALETTES.find((p) => p.key === accent) ?? PALETTES[0];

    const bar = h('div', { class: 'intro-mock__bar' },
      h('span', { class: 'intro-mock__logo' }, icon('mail')),
      h('span', { class: 'intro-mock__pill is-on' }, icon('inbox'), t('navMail')),
      h('span', { class: 'intro-mock__pill' }, icon('key'), t('navVault')),
      h('span', { class: 'intro-mock__grow' }),
      h('span', { class: 'intro-mock__dot' }),
      h('span', { class: 'intro-mock__dot' }));

    const side = h('div', { class: 'intro-mock__side' },
      h('span', { class: 'intro-mock__side-row is-on' }, h('i'), t('navMail')),
      h('span', { class: 'intro-mock__side-row' }, h('i'), t('navAddresses')),
      h('span', { class: 'intro-mock__side-row' }, h('i'), t('navVault')));

    const card1 = h('div', { class: 'intro-mock__card is-glow' },
      h('span', { class: 'intro-mock__ava' }, 'C'),
      h('div', { class: 'intro-mock__txt' },
        h('b', {}, t('introPreviewMail')),
        h('span', {}, t('introPreviewSub'))),
      h('span', { class: 'intro-mock__badge' }, '2'));

    const card2 = h('div', { class: 'intro-mock__card' },
      h('span', { class: 'intro-mock__ava is-b' }, 'M'),
      h('div', { class: 'intro-mock__txt' },
        h('b', {}, t('introFeat2T')),
        h('span', {}, t('introPreviewSub'))),
      h('span', { class: 'intro-mock__badge is-soft' }, '1'));

    const actions = h('div', { class: 'intro-mock__actions' },
      h('span', { class: 'intro-mock__btn is-primary' }, icon('send'), t('introPreviewBtn')),
      h('span', { class: 'intro-mock__btn' }, icon('search')));

    const main = h('div', { class: 'intro-mock__main' }, card1, card2, actions);
    const mock = h('div', { class: 'intro-mock', 'aria-hidden': 'true' },
      bar, h('div', { class: 'intro-mock__body' }, side, main));

    const chips = h('div', { class: 'intro-preview__chips' },
      h('span', { class: 'intro-prev-chip' }, icon('globe'), lang === 'fa' ? t('persian') : t('english')),
      h('span', { class: 'intro-prev-chip' }, icon(theme === 'dark' ? 'moon' : 'sun'), theme === 'dark' ? t('dark') : t('light')),
      h('span', { class: 'intro-prev-chip' }, icon(lite ? 'leaf' : 'spark'), mode),
      h('span', { class: 'intro-prev-chip' },
        h('i', { class: 'intro-prev-chip__sw', style: { background: `linear-gradient(125deg, ${pal.light}, ${pal.deep})` } }),
        paletteLabel(accent)));

    return h('aside', { class: 'intro-preview', 'aria-label': t('introPreviewT') },
      h('div', { class: 'intro-preview__head' },
        h('div', {},
          h('div', { class: 'intro-preview__eyebrow' }, icon('spark'), t('introPreviewT')),
          h('div', { class: 'intro-preview__sub' }, t('introPreviewD'))),
        h('span', { class: 'intro-preview__live' }, h('i'), t('introPreviewT'))),
      mock, chips);
  }

  function choiceCard({ title, desc, active, onclick, iconName, swatch, extraClass = '', disabled = false }) {
    return h('button', {
      type: 'button',
      class: `intro-choice ${active ? 'is-on' : ''} ${extraClass}`,
      'aria-pressed': String(!!active),
      disabled: disabled ? '' : null,
      onclick: () => { if (!disabled) onclick?.(); },
    },
      swatch ? h('span', { class: 'intro-choice__sw', style: { background: swatch } }, active ? icon('check') : '') : (iconName ? h('span', { class: 'intro-choice__icn' }, icon(iconName)) : ''),
      h('span', { class: 'intro-choice__txt' }, h('b', {}, title), h('span', {}, desc)),
      active ? h('span', { class: 'intro-choice__tick' }, icon('check')) : null);
  }

  // ---------- steps ----------
  function stepWelcome() {
    const feats = [
      { icn: 'spark', t: 'introFeat1T', d: 'introFeat1D' },
      { icn: 'shield', t: 'introFeat2T', d: 'introFeat2D' },
      { icn: 'globe', t: 'introFeat3T', d: 'introFeat3D' },
    ];
    return h('div', { class: 'intro__hero' },
      h('div', { class: 'intro__welcome' },
        h('div', { class: 'intro__badge' }, h('img', { src: 'assets/img/icon-white.png', alt: '', width: '28', height: '28' }), 'Cmail'),
        h('h1', { class: 'intro__title', id: 'intro-title' }, t('introWelcomeT')),
        h('p', { class: 'intro__lead' }, t('introWelcomeD')),
        h('div', { class: 'intro__feats' },
          feats.map((f) => h('div', { class: 'intro-feat' },
            h('span', { class: 'intro-feat__icn' }, icon(f.icn)),
            h('div', {}, h('b', {}, t(f.t)), h('span', {}, t(f.d))))))),
      previewCard());
  }

  function stepPrefs() {
    const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    const lite = isLite();
    const accent = document.documentElement.dataset.accent || 'green';
    const cursor = currentCursor();
    const size = currentCursorSize();

    const langCard = h('section', { class: 'intro-sec' },
      h('div', { class: 'intro-sec__head' }, h('span', { class: 'intro-sec__icn' }, icon('globe')), h('div', {}, h('h3', {}, t('introLangT')), h('p', {}, t('introLangD')))),
      h('div', { class: 'intro-choice-grid' },
        choiceCard({ title: t('persian'), desc: t('introLangFaD'), active: lang === 'fa', onclick: () => { setLang('fa'); render(); } }),
        choiceCard({ title: t('english'), desc: t('introLangEnD'), active: lang === 'en', onclick: () => { setLang('en'); render(); } })));

    const themeCard = h('section', { class: 'intro-sec' },
      h('div', { class: 'intro-sec__head' }, h('span', { class: 'intro-sec__icn' }, icon('sun')), h('div', {}, h('h3', {}, t('introThemeT')), h('p', {}, t('introThemeD')))),
      h('div', { class: 'intro-choice-grid' },
        choiceCard({ title: t('dark'), desc: t('introThemeDarkD'), active: theme === 'dark', swatch: 'linear-gradient(135deg,#18211b,#0d120f)', onclick: () => { applyTheme('dark'); render(); } }),
        choiceCard({ title: t('light'), desc: t('introThemeLightD'), active: theme === 'light', swatch: 'linear-gradient(135deg,#f7faf4,#dfe8dc)', onclick: () => { applyTheme('light'); render(); } })));

    const modeCard = h('section', { class: 'intro-sec' },
      h('div', { class: 'intro-sec__head' }, h('span', { class: 'intro-sec__icn' }, icon('spark')), h('div', {}, h('h3', {}, t('introModeT')), h('p', {}, t('introModeD')))),
      h('div', { class: 'intro-choice-grid' },
        choiceCard({ title: t('liteFull'), desc: t('introModeFullD'), active: !lite, iconName: 'spark', onclick: () => { setLite(false); render(); } }),
        choiceCard({ title: t('liteSimple'), desc: t('introModeSimpleD'), active: lite, iconName: 'leaf', onclick: () => { setLite(true); applyTheme('light'); render(); } })));

    const paletteRow = h('div', { class: 'intro-palettes' },
      PALETTES.map((p) => h('button', {
        type: 'button',
        class: `intro-palette ${accent === p.key ? 'is-on' : ''}`,
        title: paletteLabel(p.key),
        'aria-label': paletteLabel(p.key),
        'aria-pressed': String(accent === p.key),
        style: { background: `linear-gradient(125deg, ${p.light}, ${p.deep})` },
        onclick: () => { applyAccent(p.key); render(); },
      }, h('i', { style: { background: p.light } }), h('i', { style: { background: p.deep } }), accent === p.key ? icon('check') : '')));
    const accentCard = h('section', { class: 'intro-sec' },
      h('div', { class: 'intro-sec__head' }, h('span', { class: 'intro-sec__icn' }, icon('palette2')), h('div', {}, h('h3', {}, t('introAccentT')), h('p', {}, t('introAccentD')))),
      paletteRow);

    const cursorGrid = h('div', { class: `cursor-grid intro-cursor-grid ${lite ? 'is-off' : ''}` },
      CURSORS.map((c) => h('button', {
        type: 'button',
        class: `cursor-tile ${!lite && cursor === c.id ? 'is-on' : ''}`,
        title: t(c.key),
        'aria-pressed': String(!lite && cursor === c.id),
        disabled: lite ? '' : null,
        onclick: () => { if (lite) return; applyCursor(c.id); render(); },
      },
        h('span', { class: 'cursor-tile__pic' },
          HAS_DESIGN(c.id)
            ? h('img', { src: cursorPreview(c.id), alt: '', width: '36', height: '36', draggable: 'false' })
            : h('span', { class: 'cursor-tile__native' }, icon('mouse'))),
        h('span', { class: 'cursor-tile__t' }, t(c.key)))));
    const sizeRow = h('div', { class: 'row intro-sizes' },
      CURSOR_SIZES.map((s) => h('button', {
        type: 'button',
        class: `chip chip--iconed ${size === s.id ? 'is-on' : ''}`,
        'aria-pressed': String(size === s.id),
        disabled: lite ? '' : null,
        onclick: () => { if (lite) return; applyCursorSize(s.id); render(); },
      }, icon(size === s.id ? 'check' : 'maximize'), t(s.key))));
    const cursorCard = h('section', { class: `intro-sec ${lite ? 'is-off' : ''}` },
      h('div', { class: 'intro-sec__head' }, h('span', { class: 'intro-sec__icn' }, icon('mouse')), h('div', {}, h('h3', {}, t('introCursorT')), h('p', {}, t('introCursorD')))),
      lite ? h('p', { class: 'intro-note' }, icon('info'), t('liteCursorNote')) : null,
      cursorGrid,
      h('div', { class: 'intro-size-row' },
        h('span', { class: 'small muted' }, t('introCursorSizeD')),
        sizeRow));

    return h('div', { class: 'intro__prefs' },
      h('div', { class: 'intro__controls' },
        h('h1', { class: 'intro__title intro__title--sm', id: 'intro-title' }, t('introMakeT')),
        h('p', { class: 'intro__lead intro__lead--sm' }, t('introMakeD')),
        langCard, themeCard, modeCard, accentCard, cursorCard),
      previewCard());
  }

  function stepDone() {
    const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
    const lite = isLite();
    const accent = document.documentElement.dataset.accent || 'green';
    const cur = CURSORS.find((c) => c.id === currentCursor()) ?? CURSORS[0];
    const rows = [
      ['globe', t('introLangT'), lang === 'fa' ? t('persian') : t('english')],
      ['sun', t('introThemeT'), theme === 'dark' ? t('dark') : t('light')],
      ['spark', t('introModeT'), lite ? t('liteSimple') : t('liteFull')],
      ['palette2', t('introAccentT'), paletteLabel(accent)],
      ['mouse', t('introCursorT'), lite ? t('cursorDefault') : t(cur.key)],
    ];
    return h('div', { class: 'intro__done' },
      h('span', { class: 'intro__done-icn' }, icon('check')),
      h('h1', { class: 'intro__title intro__title--sm', id: 'intro-title' }, t('introDoneT')),
      h('p', { class: 'intro__lead intro__lead--sm' }, t('introDoneD')),
      h('div', { class: 'intro__summary' },
        rows.map(([icn, label, val]) => h('div', { class: 'intro-sum-row' },
          h('span', { class: 'intro-sum-row__icn' }, icon(icn)),
          h('span', { class: 'intro-sum-row__label' }, label),
          h('b', {}, val)))),
      h('p', { class: 'intro-note intro-note--center' }, icon('info'), t('introDoneHint')));
  }

  // ---------- frame ----------
  function render() {
    clear(panel);
    const body = step === 0 ? stepWelcome() : step === 1 ? stepPrefs() : stepDone();
    const dots = h('div', { class: 'intro__dots', 'aria-hidden': 'true' },
      Array.from({ length: STEPS }, (_, i) => h('span', { class: i === step ? 'is-on' : '' })));
    const foot = h('div', { class: 'intro__foot' },
      h('button', { type: 'button', class: 'btn btn--ghost intro__back', onclick: () => { step = Math.max(0, step - 1); render(); } }, t('introBack')),
      dots,
      h('button', {
        type: 'button',
        class: 'btn btn--primary intro__next',
        onclick: () => {
          if (step < STEPS - 1) { step += 1; render(); }
          else close();
        },
      }, step < STEPS - 1 ? t('introNext') : t('introStart'), icon(step < STEPS - 1 ? 'arrow' : 'check')));
    if (step === 0) foot.querySelector('.intro__back').style.visibility = 'hidden';

    const chrome = h('div', { class: 'intro__chrome' },
      h('div', { class: 'intro__brand' },
        h('span', { class: 'intro__brand-mark' }, h('img', { src: 'assets/img/icon-white.png', alt: '', width: '22', height: '22' })),
        h('span', { class: 'intro__brand-name' }, 'Cmail'),
        h('span', { class: 'intro__brand-ver' }, document.getElementById('pb-ver')?.textContent || '3.3')),
      h('div', { class: 'intro__chrome-end' },
        h('span', { class: 'intro__step' }, t('introStepOf').replace('{n}', String(step + 1)).replace('{m}', String(STEPS))),
        step < STEPS - 1 ? h('button', { type: 'button', class: 'btn btn--sm btn--ghost intro__skip', onclick: close }, t('introSkip')) : null));

    panel.append(chrome, h('div', { class: 'intro__body' }, body), h('div', { class: 'intro__footwrap' }, foot));
    requestAnimationFrame(() => panel.querySelector('.intro__next')?.focus({ preventScroll: true }));
  }

  render();
  requestAnimationFrame(() => panel.focus({ preventScroll: true }));
}
