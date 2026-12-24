// Cmail — settings view (appearance, notifications, security, share, admin: health/general/sending/users)
import { api, state, errText } from '../api.js';
import { t, lang, setLang, fmtNum } from '../i18n.js';
import { h, clear, icon, toast, modal, confirmBox, copyText, fmtBytes, fmtDate, timeAgo, vibrate } from '../ui.js';
import { setTheme, setAccent, updateLockBadge, refreshLockBadge } from '../app.js';
import { invalidatePrintLogo } from '../print.js';
import { healthPane } from '../health.js';
import { sharePane } from './share.js';
import { notifySupported, permissionState, notifyEnabled, requestEnable, disable as disableNotify, sendTestNotification, onPermissionChange } from '../notify.js';
import { CURSORS, CURSOR_SIZES, currentCursor, applyCursor, currentCursorSize, applyCursorSize, cursorPreview, HAS_DESIGN, mouseCapable } from '../cursors.js';
import { isLite, litePreference, setLite } from '../perf.js';
import { showIntro } from '../intro.js';
import { languageCards } from '../langcards.js';

// the active settings tab survives re-renders (mood switching redraws the pane)
let settingsTab = '';

export async function renderSettings(root, arg) {
  clear(root);
  // a deep link (#/settings/security) opens its tab directly — the 2FA padlock
  // at the top of the page lands exactly on the security room
  if (arg && ['health', 'appearance', 'notifications', 'security', 'general', 'sending', 'share'].includes(arg)) settingsTab = arg;
  // self-heal the admin gate: a stale session snapshot (an old tab, a restored
  // cache) must never hide the admin panes — the role is re-checked right here
  if (state.user && state.user.role !== 'admin') {
    try { const me = await api.get('/api/auth/me'); if (me?.user) state.user = me.user; } catch { /* offline — draw with what we have */ }
  }
  const view = h('div', { class: 'view' });
  view.append(h('div', { class: 'page-head' },
    h('div', {},
      h('div', { class: 'eyebrow' }, t('eyebrowSettings')),
      h('h2', { class: 'page-title' }, t('settingsTitle')),
      h('div', { class: 'page-sub' }, t('paletteSub'))),
  ));

  const isAdmin = state.user?.role === 'admin';
  const tabs = isAdmin
    ? [['health', t('health'), 'zap'], ['appearance', t('appearance'), 'sun'], ['notifications', t('notifTab'), 'bell'], ['security', t('security'), 'shield'], ['share', t('shareTab'), 'user'], ['general', t('general'), 'settings'], ['sending', t('sending'), 'send']]
    : [['appearance', t('appearance'), 'sun'], ['notifications', t('notifTab'), 'bell'], ['security', t('security'), 'shield']];
  const stDesc = { health: 'stDesc_health', appearance: 'stDesc_appearance', notifications: 'stDesc_notifications', security: 'stDesc_security', share: 'stDesc_share', general: 'stDesc_general', sending: 'stDesc_sending' };

  const tabBar = h('div', { class: 'filters', style: { padding: 0, marginBottom: '14px' } });
  const body = h('div', { class: 'settings-body' });
  // the active tab survives re-renders (mood switching redraws the pane)
  let current = (isAdmin && settingsTab === 'health') || tabs.find(([k]) => k === settingsTab) ? settingsTab : (isAdmin ? 'health' : 'appearance');

  // every pane fetches data before it paints — a token makes sure that when
  // the user races across the tabs, only the newest pane is allowed to land;
  // the stale ones bail silently instead of painting two sections at once
  let paneSeq = 0;

  function drawTabs() {
    clear(tabBar);
    for (const [key, label, ic] of tabs) {
      tabBar.append(h('button', { class: `chip ${current === key ? 'is-on' : ''}`, onclick: () => { vibrate(5); current = key; settingsTab = key; drawTabs(); drawBody(); } }, icon(ic), label));
    }
  }

  // v3.2.5 — the section rail (desktop) replaces the chip strip: every
  // section carries its own one-line description, and a live search filters
  // the cards of the pane you are in. The chip bar stays for mobile.
  const searchIn = h('input', { class: 'input', type: 'search', placeholder: t('stSearch'), 'aria-label': t('stSearch') });
  const rail = h('nav', { class: 'settings-rail', 'aria-label': t('settingsTitle') });
  const descEl = h('p', { class: 'page-sub settings-desc' }, '');
  let noMatchEl = null;
  function drawRail() {
    clear(rail);
    for (const [key, label, ic] of tabs) {
      rail.append(h('button', {
        class: `settings-rail__item ${current === key ? 'is-on' : ''}`,
        onclick: () => { vibrate(5); current = key; settingsTab = key; searchIn.value = ''; drawRail(); drawTabs(); drawBody(); },
      },
        h('span', { class: 'settings-rail__icn' }, icon(ic)),
        h('span', { class: 'settings-rail__txt' }, h('b', {}, label), h('span', { class: 'settings-rail__d' }, t(stDesc[key] ?? '')))));
    }
  }
  searchIn.addEventListener('input', () => {
    const q = searchIn.value.trim().toLowerCase();
    const cards = body.querySelectorAll(':scope > .glass.card, :scope > .card, :scope section');
    let hits = 0;
    cards.forEach((c) => {
      const on = !q || c.textContent.toLowerCase().includes(q);
      c.style.display = on ? '' : 'none';
      if (on) hits++;
    });
    if (q && !hits) {
      if (!noMatchEl) noMatchEl = h('div', { class: 'small muted settings-nomatch' }, t('stNoMatch'));
      if (!noMatchEl.isConnected) body.append(noMatchEl);
      noMatchEl.style.display = '';
    } else if (noMatchEl) noMatchEl.style.display = 'none';
  });

  // v3.2.5 — "reset section" for the one section with client-side visual
  // state: appearance returns to the shipped dark/green defaults
  const resetBtn = h('button', { class: 'btn btn--sm btn--ghost settings-reset', style: { display: 'none' }, onclick: () => {
    confirmBox(t('stResetAppearance'), () => {
      setTheme('dark');
      setAccent('green');
      setLite(false);
      window.dispatchEvent(new CustomEvent('cmail:appearance-sync'));
      toast(t('stResetDone'), 'ok', 1600);
      vibrate(6);
    }, true);
  } }, icon('refresh'), t('stResetAppearance'));
  const descRow = h('div', { class: 'settings-desc-row' }, descEl, resetBtn);

  // first paint reserves the pane's shape; later tab switches keep the old
  // cards dimmed until the new ones are ready, so the page never collapses
  // to an empty column and back (the old clear-then-fetch jump).
  function paneSkeleton() {
    const bar = (w, ht, mt = 0) => h('span', { class: 'skel', style: { display: 'block', width: w, height: ht, marginTop: mt ? `${mt}px` : '0', borderRadius: '8px' } });
    const card = (rows) => h('div', { class: 'glass card set-card settings-skel' }, ...rows);
    return h('div', { class: 'settings-grid settings-skel', 'aria-hidden': 'true' },
      card([bar('32%', '14px'), bar('88%', '10px', 16), bar('66%', '10px', 8), bar('100%', '40px', 20)]),
      card([bar('40%', '14px'), bar('72%', '10px', 16), bar('100%', '40px', 20)]));
  }

  async function drawBody() {
    const seq = ++paneSeq;
    const want = current;
    const firstPaint = !body.children.length;
    let pane = null;
    try {
      if (firstPaint) body.append(paneSkeleton());
      body.classList.add('is-loading');
      body.setAttribute('aria-busy', 'true');
      descEl.textContent = t(stDesc[current] ?? '');
      resetBtn.style.display = current === 'appearance' ? '' : 'none';
      if (current === 'appearance') pane = await appearancePane();
      else if (current === 'notifications') pane = await notificationsPane();
      else if (current === 'security') pane = await securityPane();
      else if (isAdmin && current === 'health') pane = await healthPane();
      else if (isAdmin && current === 'share') pane = await sharePane();
      else if (isAdmin && current === 'general') pane = await generalPane();
      else if (isAdmin && current === 'sending') pane = await sendingPane();
    } catch (e) { console.error('[settings] pane failed', current, e); clear(body); body.classList.remove('is-loading'); body.removeAttribute('aria-busy'); return; }
    if (seq !== paneSeq || current !== want) return; // a newer tab already won
    clear(body);
    if (pane) body.append(pane);
    body.classList.remove('is-loading');
    body.removeAttribute('aria-busy');
  }

  // the two shells: rail + pane on desktop, chip strip + pane on mobile
  const paneCol = h('div', { class: 'settings-pane' }, descRow, body);
  const shell = h('div', { class: 'settings-shell' },
    h('div', { class: 'settings-rail-col' }, searchIn, rail),
    paneCol);
  view.append(tabBar, shell, body);
  // body lives INSIDE the pane column on desktop; on mobile the shell's pane
  // column is hidden and body renders straight under the chips
  const mq = window.matchMedia('(min-width: 861px)');
  const placeBody = () => {
    if (mq.matches) { paneCol.append(body); tabBar.style.display = 'none'; }
    else { view.append(body); tabBar.style.display = ''; }
    drawTabs();
  };
  mq.addEventListener?.('change', placeBody);
  root.append(view);
  placeBody();
  drawRail();
  await drawBody();
}

// ---------- appearance ----------
// v3.2.0 — rebuilt tighter and cooler: one look card (theme + language as
// icon-led segmented rows), the palette wall, and the print identity card
// where the maker's own mark replaces the Cmail logo on the stamp and the
// paper. The background presence picker retired — the living stage is the
// one and only backdrop now, no settings row for it anymore.
async function appearancePane() {
  const pane = h('div', { class: 'settings-grid' });
  const isAdmin = state.user?.role === 'admin';

  // v3.3.4 — display mode: full liquid glass or Simple (lite) for weak
  // systems. Choosing Simple also lands on Daylight; the theme chips below
  // still let the user pick Day or Dark inside Simple mode.
  // one change repaints in place: no pane rebuild, no scroll jump
  function syncAppearance() {
    const lite = isLite();
    const dark = document.documentElement.dataset.theme === 'dark';
    modeFullBtn.classList.toggle('is-on', !lite); modeFullBtn.setAttribute('aria-pressed', String(!lite));
    modeSimpleBtn.classList.toggle('is-on', lite); modeSimpleBtn.setAttribute('aria-pressed', String(lite));
    themeDarkBtn.classList.toggle('is-on', dark); themeLightBtn.classList.toggle('is-on', !dark);
  }
  const syncEvt = () => { if (!pane.isConnected) { window.removeEventListener('cmail:appearance-sync', syncEvt); return; } syncAppearance(); };
  window.addEventListener('cmail:appearance-sync', syncEvt);

  function applyLanguage(next) {
    if (next === lang) return;
    setLang(next);
    vibrate(8);
    toast(t('langApplied'), 'ok', 1400);
    window.dispatchEvent(new CustomEvent('cmail:rerender', { detail: { keepScroll: true } }));
  }

  const modeFullBtn = h('button', { class: 'chip chip--iconed', 'aria-pressed': 'true', onclick: () => { setLite(false); vibrate(5); syncAppearance(); } }, icon('spark'), t('liteFull'));
  const modeSimpleBtn = h('button', { class: 'chip chip--iconed', 'aria-pressed': 'false', onclick: () => { setLite(true); setTheme('light'); toast(t('liteOnToast'), 'ok', 1800); vibrate(5); syncAppearance(); } }, icon('leaf'), t('liteSimple'));
  const modeRow = h('div', { class: 'set-row set-row--tight' },
    h('div', {}, h('div', { class: 'set-row__t' }, t('liteModeT')), h('div', { class: 'set-row__d' }, t('liteModeD'))),
    h('div', { class: 'row' }, modeFullBtn, modeSimpleBtn));
  const modeAutoNote = litePreference() === 'auto' && isLite()
    ? h('p', { class: 'small muted', style: { margin: '6px 0 0' } }, t('liteAutoNote'))
    : null;

  // theme — the whole panel follows, saved on the spot
  const themeDarkBtn = h('button', { class: 'chip chip--iconed', onclick: () => { setTheme('dark'); syncAppearance(); } }, icon('moon'), t('dark'));
  const themeLightBtn = h('button', { class: 'chip chip--iconed', onclick: () => { setTheme('light'); syncAppearance(); } }, icon('sun'), t('light'));
  const themeRow = h('div', { class: 'set-row set-row--tight' },
    h('div', {}, h('div', { class: 'set-row__t' }, t('lookThemeT')), h('div', { class: 'set-row__d' }, t('lookThemeD'))),
    h('div', { class: 'row' }, themeDarkBtn, themeLightBtn));

  // language — pretty cards; a pick applies at once and keeps the scroll
  const langRow = h('div', { class: 'set-row set-row--tight set-row--stack' },
    h('div', {}, h('div', { class: 'set-row__t' }, t('lookLangT')), h('div', { class: 'set-row__d' }, t('lookLangD'))),
    languageCards({ current: lang, onPick: applyLanguage }));
  syncAppearance();

  pane.append(
    h('div', { class: 'glass card set-card' },
      h('h3', { class: 'set-card__t' }, icon('sun'), t('appearance')),
      modeRow,
      modeAutoNote,
      themeRow,
      langRow),
    paletteCard(),
    cursorCard(),
    swipeCard(),
    introCard(),
  );

  // ---------- print identity — the mark on the stamp and the paper ----------
  if (isAdmin) {
    let s = null;
    try { s = (await api.get('/api/admin/settings')).settings; } catch { /* offline — draw without */ }
    let curLogo = s?.print_logo || null;
    const preview = h('span', { class: 'print-logo__preview', style: curLogo ? { backgroundImage: `url(${curLogo})` } : {} },
      curLogo ? '' : icon('printer'));
    const previewWrap = h('div', { class: 'print-logo__plate' }, preview);
    const fileIn = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', style: { display: 'none' } });
    const pickBtn = h('button', { class: 'btn btn--sm btn--primary' }, icon('plus'), t('printLogoPick'));
    const rmBtn = h('button', { class: `btn btn--sm ${curLogo ? '' : 'is-hidden-btn'}` }, icon('trash'), t('printLogoRemove'));

    fileIn.addEventListener('change', async () => {
      const f = fileIn.files?.[0];
      fileIn.value = '';
      if (!f) return;
      const url = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result || '')); fr.readAsDataURL(f); });
      if (!/^data:image\/(png|jpe?g|webp);base64,/.test(url) || url.length > 550_000) { toast(t('printLogoInvalid'), 'err'); return; }
      try {
        await api.put('/api/admin/settings', { print_logo: url });
        curLogo = url;
        invalidatePrintLogo();
        preview.style.backgroundImage = `url(${url})`;
        preview.textContent = '';
        rmBtn.classList.remove('is-hidden-btn');
        toast(t('printLogoSaved'), 'ok', 1800);
      } catch (e) { toast(errText(e), 'err'); }
    });
    pickBtn.addEventListener('click', () => fileIn.click());
    rmBtn.addEventListener('click', async () => {
      try {
        await api.put('/api/admin/settings', { print_logo: null });
        curLogo = null;
        invalidatePrintLogo();
        preview.style.backgroundImage = '';
        preview.textContent = '';
        preview.append(icon('printer'));
        rmBtn.classList.add('is-hidden-btn');
        toast(t('printLogoRemoved'), 'ok', 1600);
      } catch (e) { toast(errText(e), 'err'); }
    });

    pane.append(h('div', { class: 'glass card set-card' },
      h('h3', { class: 'set-card__t' }, icon('printer'), t('printCardTitle')),
      h('p', { class: 'small muted set-card__d' }, t('printCardSub')),
      h('div', { class: 'set-row set-row--tight' },
        previewWrap,
        h('div', { class: 'grow set-row__txt' },
          h('div', { class: 'set-row__t' }, t('printLogoTitle')),
          h('div', { class: 'set-row__d' }, t('printLogoSub')),
          h('div', { class: 'row', style: { marginTop: '8px', gap: '6px' } }, pickBtn, rmBtn)),
        fileIn),
    ));
  }

  return pane;
}

// ---------- notifications (v3.2.8) — Chrome says it when the panel can't ----------
// One card, three honest states: the browser can and the user said yes (a
// green chip, a test button, a way off), the browser asked nothing yet (the
// tap itself asks), the browser refused (the plain sentence that names the
// browser's own settings as the way back). Unsupported browsers get a word,
// never a broken switch.
async function notificationsPane() {
  const pane = h('div', { class: 'settings-grid' });
  const supported = notifySupported();
  let perm = permissionState();
  const enabled = () => notifyEnabled();

  let offPerm = null;
  function redraw() {
    if (offPerm) { offPerm(); offPerm = null; }
    notificationsPane().then((p) => {
      pane.replaceWith(p);
      // keep the chip honest while the card stays open (the user can flip
      // the permission in the browser's own settings at any moment)
      if (supported) offPerm = onPermissionChange(() => redraw());
    });
  }

  const permChip = () => {
    if (!supported) return h('span', { class: 'chip', style: { opacity: '.7' } }, t('notifUnsupported'));
    if (perm === 'granted') return h('span', { class: 'chip is-ok' }, icon('check'), t('notifPermGranted'));
    if (perm === 'denied') return h('span', { class: 'chip is-danger' }, icon('x'), t('notifPermDenied'));
    return h('span', { class: 'chip' }, icon('help'), t('notifPermDefault'));
  };

  const doEnable = async () => {
    const p = await requestEnable();
    perm = p;
    if (p === 'granted') toast(t('notifEnabledToast'), 'ok', 2000);
    else if (p === 'denied') toast(t('notifDeniedToast'), 'err', 3800);
    redraw();
  };
  const doDisable = () => {
    disableNotify();
    toast(t('notifDisabledToast'), 'ok', 1600);
    redraw();
  };

  const toggleRow = h('div', { class: 'set-row set-row--tight' },
    h('div', {},
      h('div', { class: 'set-row__t' }, t('notifToggleT')),
      h('div', { class: 'set-row__d' }, t('notifToggleD'))),
    h('div', { class: 'row' },
      enabled()
        ? h('button', { class: 'chip chip--iconed is-on', onclick: doDisable }, icon('check'), t('notifOn'))
        : h('button', { class: 'chip chip--iconed', onclick: doEnable, disabled: !supported || perm === 'denied' ? '' : null }, icon('bellRing'), t('notifEnable')),
      permChip()));

  // v3.3.1 — the «quiet while in view» switch is gone: the owner's rule is
  // that every announcement arrives at once, and a switch that swallowed
  // real events while the inbox stood on screen was exactly the bug the
  // field reported. The card now reads: the toggle, the permission chip,
  // the test — and nothing between a moment and its announcement.

  const testBtn = h('button', { class: 'btn btn--sm btn--primary', disabled: enabled() ? null : '' , onclick: async () => {
    vibrate(6);
    const ok2 = await sendTestNotification();
    toast(ok2 ? t('notifTestSent') : t('notifTestFail'), ok2 ? 'ok' : 'err', 2400);
  } }, icon('bellRing'), t('notifTest'));
  if (!enabled()) testBtn.style.opacity = '.5';

  pane.append(h('div', { class: 'glass card set-card' },
    h('h3', { class: 'set-card__t' }, icon('bell'), t('notifCardTitle')),
    h('p', { class: 'small muted set-card__d' }, t('notifCardD')),
    toggleRow,
    supported && perm === 'denied' ? h('p', { class: 'small muted', style: { margin: '8px 0 0' } }, t('notifDeniedHelp')) : '',
    h('div', { class: 'set-row set-row--tight' },
      h('div', {},
        h('div', { class: 'set-row__t' }, t('notifTestT')),
        h('div', { class: 'set-row__d' }, t('notifTestD'))),
      h('div', { class: 'row' }, testBtn)),
  ));
  return pane;
}

// ---------- the cursor wardrobe (v3.2.8; v3.3.1 — the size dial) ----------
// every design is a tile: the drawing itself as the preview, its name under
// it, the active one lit. The tap applies instantly — the pointer changes
// before the eye reaches the toast. Under the grid, one quiet row of three
// size stops (small · standard · large): the same standard range on every
// design, remembered for every boot.
function cursorCard() {
  const off = isLite();
  const noMouse = !mouseCapable();
  const locked = off || noMouse;
  const grid = h('div', { class: 'cursor-grid' });
  function draw() {
    clear(grid);
    for (const c of CURSORS) {
      const on = currentCursor() === c.id;
      const tile = h('button', {
        class: `cursor-tile ${on ? 'is-on' : ''}`,
        title: t(c.key),
        'aria-pressed': String(on),
        disabled: locked ? '' : null,
        onclick: () => { if (locked) return; applyCursor(c.id); vibrate(6); draw(); },
      },
        h('span', { class: 'cursor-tile__pic' },
          HAS_DESIGN(c.id)
            ? h('img', { src: cursorPreview(c.id), alt: '', width: '40', height: '40', draggable: 'false' })
            : h('span', { class: 'cursor-tile__native' }, icon('mouse'))),
        h('span', { class: 'cursor-tile__t' }, t(c.key)));
      grid.append(tile);
    }
  }
  draw();

  // v3.3.1 — the size dial: three chips, one standard range
  const sizeRow = h('div', { class: 'row' });
  function drawSizes() {
    clear(sizeRow);
    for (const s of CURSOR_SIZES) {
      const on = currentCursorSize() === s.id;
      sizeRow.append(h('button', {
        class: `chip chip--iconed ${on ? 'is-on' : ''}`,
        'aria-pressed': String(on),
        disabled: locked ? '' : null,
        onclick: () => { if (locked) return; applyCursorSize(s.id); vibrate(5); drawSizes(); },
      }, icon(on ? 'check' : 'maximize'), t(s.key)));
    }
  }
  drawSizes();

  return h('div', { class: `glass card set-card cursor-card ${locked ? 'is-off' : ''}` },
    h('h3', { class: 'set-card__t' }, icon('mouse'), t('cursorCardTitle')),
    h('p', { class: 'small muted set-card__d' }, t('cursorCardD')),
    off ? h('p', { class: 'small muted cursor-card__off' }, t('liteCursorNote')) : null,
    noMouse ? h('p', { class: 'small muted cursor-card__off' }, icon('mouse'), ' ', t('cursorMouseOnlyD')) : null,
    grid,
    h('div', { class: 'set-row set-row--tight', style: { marginTop: '12px' } },
      h('div', {},
        h('div', { class: 'set-row__t' }, t('cursorSizeT')),
        h('div', { class: 'set-row__d' }, t('cursorSizeD'))),
      sizeRow));
}

// v3.3.4 round 4 — swipe actions: what a left or right swipe on a mail row
// does. Saved the moment you pick, applied to the list at once, previewed
// right here in the card.
const SWIPE_CHOICES = [
  { id: 'archive', key: 'archiveFolder', icon: 'archive' },
  { id: 'delete', key: 'delete', icon: 'trash' },
  { id: 'read', key: 'markRead', icon: 'eye' },
  { id: 'unread', key: 'markUnread', icon: 'mail' },
  { id: 'star', key: 'star', icon: 'star' },
  { id: 'unstar', key: 'unstar', icon: 'star' },
  { id: 'important', key: 'swipeImportant', icon: 'zap' },
];
function swipeCard() {
  const read = (side, dflt) => { try { return localStorage.getItem(`cmail_swipe_${side}`) || dflt; } catch { return dflt; } };
  let left = read('left', 'delete');
  let right = read('right', 'archive');
  let folders = [];
  const prevL = h('div', { class: 'swipe-prev__side swipe-prev__side--l' });
  const prevR = h('div', { class: 'swipe-prev__side swipe-prev__side--r' });
  const metaOf = (v) => {
    if (String(v).startsWith('folder:')) {
      const f = folders.find((x) => `folder:${x.id}` === v);
      return { icon: 'folder', label: f?.name || t('swipeMove'), tone: 'acc' };
    }
    const c = SWIPE_CHOICES.find((x) => x.id === v) || SWIPE_CHOICES[1];
    const tone = c.id === 'delete' ? 'danger' : (c.id === 'star' || c.id === 'important') ? 'warn' : (c.id === 'unstar' ? 'muted' : 'acc');
    return { icon: c.icon, label: t(c.key), tone };
  };
  const fillSide = (el, v) => {
    clear(el);
    const m = metaOf(v);
    el.className = `swipe-prev__side swipe-prev__side--${el === prevL ? 'l' : 'r'} swipe-act--${m.tone}`;
    el.append(h('span', { class: 'swipe-act__icn' }, icon(m.icon)), h('span', { class: 'swipe-act__t' }, m.label));
  };
  const drawPreview = () => { fillSide(prevL, left); fillSide(prevR, right); };
  drawPreview();
  const preview = h('div', { class: 'swipe-prev', 'aria-hidden': 'true' },
    prevR,
    h('div', { class: 'swipe-prev__row' },
      h('span', { class: 'email-row__ava', style: { background: 'linear-gradient(135deg, var(--acc-l), var(--acc-d))' } }, 'C'),
      h('span', { class: 'swipe-prev__lines' }, h('b', {}, t('swipePreview')), h('span', {}, t('swipeDesc'))),
      h('span', { class: 'swipe-prev__time' }, '10:42')),
    prevL);

  const moveOpts = () => folders.map((f) => ({ id: `folder:${f.id}`, key: null, icon: 'folder', label: f.name }));
  const buildSelect = (side, value) => {
    const sel = h('select', { class: 'input swipe-sel', 'aria-label': side === 'left' ? t('swipeLeft') : t('swipeRight') });
    const opts = () => [...SWIPE_CHOICES.map((c) => ({ id: c.id, label: t(c.key) })), ...moveOpts().map((m) => ({ id: m.id, label: `${t('swipeMove')}: ${m.label}` }))];
    const fill = () => {
      clear(sel);
      for (const o of opts()) sel.append(h('option', { value: o.id }, o.label));
      if (![...sel.options].some((o) => o.value === value)) sel.append(h('option', { value }, side === 'left' ? t('delete') : t('archiveFolder')));
      sel.value = value;
    };
    fill();
    sel.addEventListener('change', () => {
      value = sel.value;
      if (side === 'left') left = value; else right = value;
      try { localStorage.setItem(`cmail_swipe_${side}`, value); } catch { /* private */ }
      window.dispatchEvent(new CustomEvent('cmail:swipe-changed'));
      vibrate(5);
      toast(t('swipeSaved'), 'ok', 1400);
      drawPreview();
    });
    sel._fill = fill;
    return sel;
  };
  const selLeft = buildSelect('left', left);
  const selRight = buildSelect('right', right);

  const card = h('div', { class: 'glass card set-card swipe-card' },
    h('h3', { class: 'set-card__t' }, icon('swap'), t('swipeTitle')),
    h('p', { class: 'small muted set-card__d' }, t('swipeDesc')),
    preview,
    h('div', { class: 'swipe-picker' },
      h('div', { class: 'swipe-pick' },
        h('label', { class: 'swipe-pick__t' }, icon('chevron'), t('swipeLeft')),
        selLeft),
      h('div', { class: 'swipe-pick' },
        h('label', { class: 'swipe-pick__t' }, h('span', { class: 'rot-180' }, icon('chevron')), t('swipeRight')),
        selRight)));

  // this account's folders fill the “move to folder” choices (a cold
  // Settings visit has no active account yet — resolve it the same way the
  // inbox does, so the folder list is always the right account's own)
  (async () => {
    let aid = state.currentAddressId;
    if (!aid) {
      try {
        const ar = await api.get('/api/addresses');
        state.addresses = ar.addresses ?? [];
        aid = localStorage.getItem('cmail_acct') || state.addresses[0]?.id || null;
      } catch { aid = null; }
    }
    if (!aid) return;
    try {
      const r = await api.get(`/api/mail-folders?address_id=${encodeURIComponent(aid)}`);
      folders = r.folders ?? [];
      selLeft._fill(); selLeft.value = left;
      selRight._fill(); selRight.value = right;
      drawPreview();
    } catch { /* no folders — the list still works */ }
  })();
  return card;
}

// v3.3.4 — replay the first-run intro from Settings → Appearance
function introCard() {
  return h('div', { class: 'glass card set-card intro-replay-card' },
    h('div', { class: 'set-row set-row--tight' },
      h('div', {},
        h('div', { class: 'set-row__t' }, t('introReplay')),
        h('div', { class: 'set-row__d' }, t('introReplayD'))),
      h('button', { class: 'btn btn--sm btn--primary', onclick: () => showIntro({ replay: true }) }, icon('spark'), t('introReplay'))));
}

// ---------- mood picker — twelve palettes, named by their color ----------
function paletteCard() {
  const palettes = [
    { key: 'green', name: () => t('paletteGreen'), light: '#b4cda3', deep: '#4f8f60' },
    { key: 'blue', name: () => t('paletteBlue'), light: '#9ec8dd', deep: '#3f7f9e' },
    { key: 'purple', name: () => t('palettePurple'), light: '#c2a7e2', deep: '#7e5fa6' },
    { key: 'amber', name: () => t('paletteAmber'), light: '#eec27e', deep: '#a06a24' },
    { key: 'rose', name: () => t('paletteRose'), light: '#f0b6c4', deep: '#bf5470' },
    { key: 'cyan', name: () => t('paletteCyan'), light: '#8fd8d2', deep: '#2f8f8a' },
    { key: 'orange', name: () => t('paletteOrange'), light: '#f0b084', deep: '#c06a2a' },
    { key: 'lime', name: () => t('paletteLime'), light: '#cfe39a', deep: '#7ba03a' },
    { key: 'teal', name: () => t('paletteTeal'), light: '#9ad4c0', deep: '#2e8570' },
    { key: 'indigo', name: () => t('paletteIndigo'), light: '#aab3ee', deep: '#5560c0' },
    { key: 'slate', name: () => t('paletteSlate'), light: '#b3c0cf', deep: '#5d7285' },
    { key: 'crimson', name: () => t('paletteCrimson'), light: '#eda9a4', deep: '#bb4a42' },
  ];
  const cur = document.documentElement.dataset.accent || 'green';
  const grid = h('div', { class: 'palette-grid' });
  for (const p of palettes) {
    grid.append(h('button', { class: `palette-card ${cur === p.key ? 'is-on' : ''}` },
      h('span', { class: 'palette-card__swatch', style: { background: `linear-gradient(125deg, ${p.light}, ${p.deep})` } },
        h('i', { style: { background: p.light } }), h('i', { style: { background: p.deep } })),
      h('span', { class: 'palette-card__name' }, p.name(), icon('check'))));
  }
  // the accent repaints the room live through CSS variables — no full
  // re-render needed, just move the selection ring (rapid clicks stay safe)
  const cards = grid.querySelectorAll('.palette-card');
  const syncPal = () => { if (!grid.isConnected) { window.removeEventListener('cmail:appearance-sync', syncPal); return; } const cur2 = document.documentElement.dataset.accent || 'green'; palettes.forEach((p, i) => cards[i].classList.toggle('is-on', p.key === cur2)); };
  window.addEventListener('cmail:appearance-sync', syncPal);
  palettes.forEach((p, i) => {
    cards[i].onclick = () => { setAccent(p.key); cards.forEach((c) => c.classList.remove('is-on')); cards[i].classList.add('is-on'); vibrate(5); };
  });
  return h('div', { class: 'glass card' },
    h('h3', { style: { margin: '0 0 4px', fontSize: '15px' } }, t('palette')),
    h('p', { class: 'small muted', style: { margin: '0 0 14px' } }, t('paletteSub')),
    grid);
}

// ---------- security (account) ----------
async function securityPane() {
  const pane = h('div', { class: 'settings-grid' });
  const isAdmin = state.user?.role === 'admin';

  // access — how signing in works (single user). v3.3.4 — the settings
  // card and the devices card load together, not one after the other
  const [sRes, devices] = await Promise.all([
    api.get('/api/admin/settings').then((r) => r.settings).catch(() => null),
    isAdmin ? devicesCard() : Promise.resolve(null),
  ]);
  const s = sRes;
  if (s) {
    const userChip = h('span', { class: `chip ${s.login_username ? 'is-on' : ''}` }, s.login_username ? t('loginUsernameOn') : t('loginUsernameOff'));
    const toggle = h('button', { class: `btn ${s.login_username ? '' : 'btn--primary'}` }, icon('user'), t('loginUsernameEdit'));
    toggle.addEventListener('click', () => {
      const next = !s.login_username;
      confirmBox(t('loginUsernameConfirm'), async () => {
        try {
          await api.put('/api/admin/settings', { login_username: next });
          toast(t('saved'), 'ok');
          // v3.2.5 — re-render only while still on settings: a direct call
          // after navigation used to paint settings over the new view
          if (location.hash.startsWith('#/settings')) renderSettings(document.getElementById('app'));
        } catch (e) { toast(errText(e), 'err'); }
      }, false);
      const box = document.querySelector('.modal')?.querySelector('.btn--danger, .btn--primary');
      if (box) box.textContent = next ? t('disable') : t('enable');
    });
    pane.append(h('div', { class: 'glass card' },
      h('h3', { style: { margin: '0 0 6px', fontSize: '15px' } }, t('accessTitle')),
      h('p', { class: 'small muted', style: { margin: '0 0 10px' } }, t('accessSub')),
      h('div', { class: 'set-row' },
        h('div', {}, h('div', { class: 'set-row__t' }, t('loginUsernameToggle')), h('div', { class: 'set-row__d' }, t('loginUsernameD'))),
        h('div', { class: 'row' }, userChip, toggle)),
    ));
  }

  // 2FA status
  const on = !!state.user?.totp_enabled;
  const statusChip = h('span', { class: `chip ${on ? 'is-on' : ''}` }, on ? t('twoFaOn') : t('twoFaOff'));
  const btn = h('button', { class: `btn ${on ? 'btn--danger' : 'btn--primary'}` }, on ? t('disable2fa') : t('enable2fa'));
  btn.addEventListener('click', () => (on ? disableFlow() : enableFlow()));

  const twoFaCard = h('div', { class: 'glass card' },
    h('h3', { style: { margin: '0 0 6px', fontSize: '15px' } }, t('twoFa')),
    h('div', { class: 'set-row' }, h('div', {}, h('div', { class: 'set-row__t' }, t('twoFaRow')), h('div', { class: 'set-row__d' }, t('vaultSub'))), h('div', { class: 'row' }, statusChip, btn)),
    // the honest preview: what the padlock at the top will do once this is on
    !on ? h('p', { class: 'small muted', style: { margin: '10px 0 0', display: 'flex', gap: '6px', alignItems: 'flex-start' } }, icon('lock'), h('span', {}, t('twoFaLockHint'))) : '',
  );

  // the re-ask timer — minutes after the last verified code during which a
  // fresh password sign-in skips the code step (admin: this is a global setting)
  if (isAdmin && s) {
    const grace = h('input', { class: 'input ltr', type: 'number', min: 0, max: 1440, value: String(s.totp_grace_min ?? 0), style: { width: '110px' } });
    twoFaCard.append(h('div', { class: 'set-row', style: { marginTop: '4px' } },
      h('div', {}, h('div', { class: 'set-row__t' }, t('graceT')), h('div', { class: 'set-row__d' }, t('graceD'))),
      h('div', { class: 'row' },
        grace,
        h('button', { class: 'btn btn--sm btn--primary', onclick: async () => {
          try {
            await api.put('/api/admin/settings', { totp_grace_min: Math.max(0, parseInt(grace.value, 10) || 0) });
            toast(t('settingsSaved'), 'ok');
          } catch (e) { toast(errText(e), 'err'); }
        } }, t('save')))));
  }
  pane.append(twoFaCard);

  // the padlock at the top — what it asks for when it locks the panel.
  // 'totp' (default) shows the padlock only with 2FA on; 'password' works
  // with 2FA off, so the padlock can live on the toolbar either way
  if (isAdmin && s) {
    const lockCur = s.lock_mode === 'password' ? 'password' : 'totp';
    const chipTotp = h('button', { class: `chip ${lockCur === 'totp' ? 'is-on' : ''}` }, icon('shield'), t('lockModeTotp'));
    const chipPw = h('button', { class: `chip ${lockCur === 'password' ? 'is-on' : ''}` }, icon('key'), t('lockModePw'));
    const note = h('p', { class: 'small muted', style: { margin: '8px 0 0' } },
      lockCur === 'totp' ? (on ? t('lockModeTotpD') : t('lockModeTotpNeed')) : t('lockModePwD'));
    const pick = (mode) => {
      vibrate(5);
      chipTotp.classList.toggle('is-on', mode === 'totp');
      chipPw.classList.toggle('is-on', mode === 'password');
      note.textContent = mode === 'totp' ? (on ? t('lockModeTotpD') : t('lockModeTotpNeed')) : t('lockModePwD');
      state.lockMode = mode;
      refreshLockBadge();
      api.put('/api/admin/settings', { lock_mode: mode })
        .then(() => toast(t('saved'), 'ok', 1400))
        .catch((e) => toast(errText(e), 'err'));
    };
    chipTotp.addEventListener('click', () => pick('totp'));
    chipPw.addEventListener('click', () => pick('password'));
    pane.append(h('div', { class: 'glass card' },
      h('h3', { style: { margin: '0 0 6px', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px' } }, t('lockCard'), h('span', { class: 'icon-btn lock-badge', style: { pointerEvents: 'none' } }, icon('lockMode'))),
      h('p', { class: 'small muted', style: { margin: '0 0 10px' } }, t('lockCardSub')),
      h('div', { class: 'set-row' },
        h('div', {}, h('div', { class: 'set-row__t' }, t('lockAsk')), h('div', { class: 'set-row__d', style: { maxWidth: '460px' } }, note)),
        h('div', { class: 'row' }, chipTotp, chipPw)),
    ));
  }

  // password
  const cur = h('input', { class: 'input', type: 'password', autocomplete: 'current-password' });
  const next = h('input', { class: 'input', type: 'password', autocomplete: 'new-password' });
  pane.append(h('div', { class: 'glass card' },
    h('h3', { style: { margin: '0 0 12px', fontSize: '15px' } }, t('changePassword')),
    h('div', { class: 'field' }, h('label', {}, t('currentPassword')), cur),
    h('div', { class: 'field mt-1' }, h('label', {}, t('newPassword')), next),
    h('button', { class: 'btn btn--primary mt-2', onclick: async () => {
      try {
        await api.post('/api/auth/password', { current: cur.value, next: next.value });
        toast(t('passwordChanged'), 'ok');
        cur.value = next.value = '';
      } catch (e) { toast(errText(e), 'err'); }
    } }, t('changePassword')),
  ));

  // devices & sessions — the remote kill switch (admin)
  if (isAdmin && devices) pane.append(devices);

  async function enableFlow() {
    try {
      const r = await api.post('/api/auth/totp/start');
      const qr = h('div', { style: { display: 'grid', placeItems: 'center', background: '#fff', borderRadius: '14px', padding: '12px' } });
      // server-side rendered QR svg
      try {
        const res = await fetch('/api/auth/totp/qr', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: r.secret, name: state.user?.username }), credentials: 'same-origin' });
        qr.innerHTML = await res.text();
      } catch { qr.textContent = r.secret; }
      const secretLine = h('div', { class: 'copy-line' }, h('span', {}, r.secret),
        h('button', { class: 'btn btn--sm btn--ghost', onclick: async () => { await copyText(r.secret); toast(t('copied'), 'ok', 1400); } }, icon('copy')));
      const code = h('input', { class: 'input mono', style: { textAlign: 'center', letterSpacing: '6px', fontSize: '18px' }, inputmode: 'numeric', maxlength: '6' });
      const m = modal({
        title: t('enable2fa'), iconName: 'shield',
        body: [
          h('p', { class: 'small muted', style: { margin: 0 } }, t('scanQr')),
          qr, secretLine,
          h('div', { class: 'field' }, h('label', {}, t('totpTitle')), code),
        ],
        footer: [
          h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('cancel')),
          h('button', { class: 'btn btn--primary', onclick: async () => {
            try {
              await api.post('/api/auth/totp/enable', { secret: r.secret, code: code.value.trim() });
              toast(t('saved'), 'ok');
              m.close();
              state.user.totp_enabled = 1;
              updateLockBadge(true);
              if (location.hash.startsWith('#/settings')) renderSettings(document.getElementById('app'), 'security');
            } catch (e) { toast(errText(e), 'err'); }
          } }, t('verify')),
        ],
      });
    } catch (e) { toast(errText(e), 'err'); }
  }

  async function disableFlow() {
    const code = h('input', { class: 'input mono', style: { textAlign: 'center', letterSpacing: '6px', fontSize: '18px' }, inputmode: 'numeric', maxlength: '6' });
    // v3.1.0: disabling the second factor also demands the account password —
    // a session alone can no longer strip 2FA away
    const pw = h('input', { class: 'input', type: 'password', autocomplete: 'current-password' });
    const m = modal({
      title: t('disable2fa'), iconName: 'shield',
      body: [h('p', { class: 'small muted', style: { margin: 0 } }, t('totpSub')), h('div', { class: 'field' }, h('label', {}, t('disable2faPw')), pw), h('div', { class: 'field' }, h('label', {}, t('totpTitle')), code)],
      footer: [
        h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('cancel')),
        h('button', { class: 'btn btn--danger', onclick: async () => {
          try {
            await api.post('/api/auth/totp/disable', { code: code.value.trim(), current: pw.value });
            toast(t('saved'), 'ok');
            m.close();
            state.user.totp_enabled = 0;
            updateLockBadge(false);
            if (location.hash.startsWith('#/settings')) renderSettings(document.getElementById('app'), 'security');
          } catch (e) { toast(errText(e), 'err'); }
        } }, t('disable2fa')),
      ],
    });
  }

  return pane;
}

// ---------- devices & sessions: every signed-in gadget, one kick each ----------
// v3.3.5 — rebuilt as grouped cards: the current device sits in its own
// quiet, accented card; every other device is a tidy row with an aligned
// action. Device, browser, IP and the sign-in time each get their own
// readable line instead of one squashed mono string.
async function devicesCard() {
  const card = h('div', { class: 'glass card dev-card' },
    h('div', { class: 'dev-card__head' },
      h('h3', { class: 'dev-card__title' }, icon('shield'), t('devTitle')),
      h('button', { class: 'icon-btn dev-card__refresh', title: t('refresh'), 'aria-label': t('refresh'), onclick: () => fill() }, icon('refresh'))),
    h('p', { class: 'small muted dev-card__sub' }, t('devSub')));
  const list = h('div', { class: 'dev-groups' }, h('div', { class: 'dev-note' }, t('loading')));
  const kickOthers = h('button', { class: 'btn btn--danger-ghost dev-kickothers', onclick: () => confirmBox(t('devKickOthersConfirm'), async () => {
    try {
      const r = await api.post('/api/admin/sessions/revoke-others', {});
      toast(`${r.removed ?? 0} ${t('devKickedN')}`, 'ok', 2000);
      fill();
    } catch (e) { toast(errText(e), 'err'); }
  }) }, icon('logout'), t('devKickOthers'));
  const foot = h('div', { class: 'dev-foot', hidden: true }, kickOthers);
  card.append(list, foot);

  // the friendliest name a user-agent can give up — device and browser are
  // split so each one reads as its own fact
  function deviceInfo(ua) {
    const s = String(ua ?? '');
    let icn = 'monitor', device = t('devUnknown');
    if (/iphone/i.test(s)) { icn = 'phone'; device = 'iPhone'; }
    else if (/ipad/i.test(s)) { icn = 'phone'; device = 'iPad'; }
    else if (/android/i.test(s)) { icn = 'phone'; device = 'Android'; }
    else if (/windows/i.test(s)) { icn = 'monitor'; device = 'Windows'; }
    else if (/mac os x|macintosh/i.test(s)) { icn = 'monitor'; device = 'macOS'; }
    else if (/linux/i.test(s)) { icn = 'monitor'; device = 'Linux'; }
    let browser = t('devBrowser');
    if (/edg\//i.test(s)) browser = 'Edge';
    else if (/chrome|crios/i.test(s)) browser = 'Chrome';
    else if (/firefox|fxios/i.test(s)) browser = 'Firefox';
    else if (/safari/i.test(s)) browser = 'Safari';
    return { icn, device, browser };
  }

  function deviceRow(s) {
    const d = deviceInfo(s.ua);
    const when = s.created_at ? new Date(s.created_at) : null;
    const abs = when ? when.toLocaleString(lang === 'fa' ? 'fa-IR' : lang === 'zh' ? 'zh-CN' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
    const act = s.current ? null : h('button', { class: 'btn btn--sm btn--danger-ghost dev-row__act', title: t('devKick'), onclick: () => confirmBox(t('devKickConfirm'), async () => {
      try {
        await api.post('/api/admin/sessions/revoke', { created_at: s.created_at, ip: s.ip, ...(s.user_id ? { user_id: s.user_id } : {}) });
        toast(t('devKicked'), 'ok', 1800);
        fill();
      } catch (e) { toast(errText(e), 'err'); }
    }) }, icon('logout'), h('span', {}, t('devKick')));
    return h('div', { class: `dev-row ${s.current ? 'is-current' : ''}` },
      h('span', { class: 'dev-row__icn' }, icon(d.icn)),
      h('div', { class: 'dev-row__body' },
        h('div', { class: 'dev-row__name' }, h('span', { class: 'dev-row__dev' }, d.device),
          s.current ? h('span', { class: 'chip is-on dev-row__chip' }, t('devThis')) : ''),
        h('div', { class: 'dev-row__browser' }, icon('globe'), h('span', {}, d.browser)),
        h('div', { class: 'dev-row__meta' },
          h('span', { class: 'dev-row__meta-item dev-row__ip mono ltr', title: s.ip || '—' }, icon('globe'), h('span', {}, s.ip || '—')),
          h('span', { class: 'dev-row__meta-item', title: abs }, icon('clock'), h('span', {}, timeAgo(s.created_at, t))))),
      act ? h('div', { class: 'dev-row__end' }, act) : '');
  }

  async function fill() {
    clear(list);
    list.append(h('div', { class: 'dev-note' }, t('loading')));
    foot.hidden = true;
    let rows = [];
    try { rows = (await api.get('/api/admin/sessions')).sessions ?? []; }
    catch (e) { clear(list).append(h('div', { class: 'dev-note is-err' }, errText(e))); return; }
    clear(list);
    if (!rows.length) { list.append(h('div', { class: 'dev-note' }, t('devEmpty'))); return; }
    const current = rows.filter((s) => s.current);
    const others = rows.filter((s) => !s.current);
    if (current.length) {
      list.append(h('div', { class: 'dev-group' },
        h('div', { class: 'dev-group__t' }, t('devThis')),
        h('div', { class: 'dev-group__list' }, current.map(deviceRow))));
    }
    if (others.length) {
      list.append(h('div', { class: 'dev-group' },
        h('div', { class: 'dev-group__t' }, `${t('devOthers')}`, h('span', { class: 'dev-group__n' }, String(others.length))),
        h('div', { class: 'dev-group__list' }, others.map(deviceRow))));
      foot.hidden = false;
    }
  }
  await fill();
  return card;
}

// ---------- admin: general ----------
async function generalPane() {
  // v3.3.4 — one parallel round-trip instead of three in a row: the pane
  // paints as soon as the slowest answer lands, not the sum of all three
  const [sRes, ovRes, storage] = await Promise.all([
    api.get('/api/admin/settings').then((r) => r.settings).catch((e) => { toast(errText(e), 'err'); return null; }),
    api.get('/api/admin/overview').then((r) => r.overview).catch(() => null),
    storageCard(),
  ]);
  if (!sRes) return h('div');
  const s = sRes;
  const ov = ovRes;

  const pane = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } });

  // the service already has a name — Cmail. the “service name” field was
  // dead weight nobody needed, so it is gone.
  const ttl = h('input', { class: 'input', type: 'number', min: 1, max: 8760, value: s.temp_ttl_default });
  const maxAddr = h('input', { class: 'input', type: 'number', min: 1, max: 1000, value: s.max_addresses });
  const sess = h('input', { class: 'input', type: 'number', min: 1, max: 365, value: s.session_days });
  const ret = h('input', { class: 'input', type: 'number', min: 0, max: 3650, value: s.retention_days });

  if (ov) {
    pane.append(h('div', { class: 'stat-tiles' },
      tile(ov.addresses, t('navAddresses')), tile(ov.temp_addresses, t('temporary')),
      tile(ov.emails, t('navMail')), tile(ov.notes, t('noted')), tile(ov.totp_entries, t('navVault')),
      tile(fmtBytes(ov.storage_bytes), t('storageUsed'))));
  }

  // v3.2.2 — the fuel gauge: one D1 database is the whole disk. The card
  // speaks honestly — what is stored, split by kind, against the quota the
  // admin set; the low/full warnings live here and in the top banners.
  if (storage) pane.append(storage);

  pane.append(h('div', { class: 'glass card' },
    h('h3', { style: { margin: '0 0 12px', fontSize: '15px' } }, t('general')),
    row(t('defaultTtl'), ttl),
    row(t('maxAddresses'), maxAddr),
    row(t('sessionDays'), sess),
    row(t('retention'), ret),
    h('div', { class: 'row mt-2' },
      h('button', { class: 'btn btn--primary', onclick: async () => {
        try {
          await api.put('/api/admin/settings', {
            temp_ttl_default: +ttl.value, max_addresses: +maxAddr.value,
            session_days: +sess.value, retention_days: +ret.value,
          });
          toast(t('settingsSaved'), 'ok');
        } catch (e) { toast(errText(e), 'err'); }
      } }, t('saveSettings')),
      h('button', { class: 'btn', onclick: async () => { try { await api.post('/api/admin/cleanup'); toast(t('cleanupDone'), 'ok'); } catch (e) { toast(errText(e), 'err'); } } }, icon('trash'), t('runCleanup')),
    ),
  ));

  function tile(n, l) { return h('div', { class: 'glass stat-tile' }, h('div', { class: 'stat-tile__n' }, String(n)), h('div', { class: 'stat-tile__l' }, l)); }
  function row(label, input) { return h('div', { class: 'set-row' }, h('div', { class: 'set-row__t' }, label), h('div', { style: { width: '170px' } }, input)); }
  return pane;
}

// ---------- the storage card (v3.2.2): the mailbox's fuel gauge ----------
const ST_KIND_META = {
  body:    { icn: 'mail',     cls: 'k-body' },
  image:   { icn: 'image',    cls: 'k-image' },
  video:   { icn: 'film',     cls: 'k-video' },
  audio:   { icn: 'music',    cls: 'k-audio' },
  pdf:     { icn: 'pdf',      cls: 'k-pdf' },
  doc:     { icn: 'fileText', cls: 'k-doc' },
  archive: { icn: 'zip',      cls: 'k-archive' },
  other:   { icn: 'paperclip', cls: 'k-other' },
};

// the donut ring — same honest gauge family the health hero uses.
// v3.2.3 — it DRAWS itself in now: the circle starts empty and one frame
// after mount glides to its true share (the CSS transition does the work).
function storageRing(pct, state) {
  const R = 30, C = 2 * Math.PI * R;
  const svgNS = 'http://www.w3.org/2000/svg';
  const circle = document.createElementNS(svgNS, 'circle');
  circle.setAttribute('cx', '36'); circle.setAttribute('cy', '36'); circle.setAttribute('r', String(R));
  circle.setAttribute('fill', 'none'); circle.setAttribute('stroke', 'currentColor');
  circle.setAttribute('stroke-width', '6'); circle.setAttribute('stroke-linecap', 'round');
  circle.setAttribute('stroke-dasharray', String(C));
  circle.setAttribute('stroke-dashoffset', String(C));
  circle.style.transform = 'rotate(-90deg)'; circle.style.transformOrigin = 'center';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    circle.style.strokeDashoffset = String(C * (1 - Math.max(0, Math.min(100, pct)) / 100));
  }));
  const track = circle.cloneNode();
  track.setAttribute('stroke', 'var(--field)'); track.removeAttribute('style');
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 72 72'); svg.setAttribute('class', `st-ring st-ring--${state}`);
  svg.append(track, circle);
  const lbl = document.createElementNS(svgNS, 'text');
  lbl.setAttribute('x', '36'); lbl.setAttribute('y', '40'); lbl.setAttribute('text-anchor', 'middle');
  lbl.setAttribute('font-size', '14'); lbl.setAttribute('font-weight', '700'); lbl.setAttribute('fill', 'currentColor');
  lbl.textContent = `${fmtNum(Math.round(pct))}${lang === 'fa' ? '٪' : '%'}`;
  svg.append(lbl);
  // v3.2.3 — the number in the middle counts up with the ring
  countUp(lbl, 0, Math.round(pct), 1000, (v) => `${fmtNum(Math.round(v))}${lang === 'fa' ? '٪' : '%'}`);
  return svg;
}

// v3.2.3 — one tiny ease-out counter, shared by the ring label and the used
// bytes line: the gauge's numbers glide up instead of teleporting
function countUp(el, from, to, ms, fmt) {
  if (!el || !Number.isFinite(to)) return;
  const t0 = performance.now();
  const tick = (t) => {
    const p = Math.min(1, (t - t0) / ms);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = fmt(from + (to - from) * eased);
    if (p < 1 && el.isConnected) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

async function storageCard() {
  let st;
  try { st = (await api.get('/api/storage')).storage; } catch { return null; }

  const state = st.full ? 'full' : st.low ? 'low' : 'ok';
  const card = h('div', { class: `glass card st-card st-card--${state}` });

  // ----- head: icon · title · state chip -----
  card.append(h('div', { class: 'st-card__head' },
    h('h3', { style: { margin: 0, fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px' } }, icon('database'), t('storageTitle')),
    h('span', { class: `chip ${st.full ? 'chip--warn' : st.low ? 'chip--warn' : 'is-on'}` },
      st.full ? t('storageStateFull') : st.low ? t('storageStateLow') : t('storageStateOk'))));

  // ----- the honest warning strip (the user's exact ask) -----
  if (st.low || st.full) {
    card.append(h('div', { class: `st-warn ${st.full ? 'st-warn--full' : ''}` },
      icon(st.full ? 'alarm' : 'leaf'),
      h('span', {}, st.full ? t('storageFullWarn') : t('storageLowWarn'))));
  }

  // ----- gauge row: ring + numbers (v3.2.3 — the used bytes count up too) -----
  const quota = fmtBytes(st.quota_bytes);
  const usedB = h('b', {}, fmtBytes(0));
  countUp(usedB, 0, st.used_bytes, 1100, (v) => fmtBytes(Math.max(0, Math.floor(v))));
  const gauge = h('div', { class: 'st-gauge' },
    storageRing(st.pct, state),
    h('div', { class: 'grow' },
      h('div', { class: 'st-gauge__n' }, usedB, h('span', { class: 'muted' }, ` ${t('storageOf')} ${quota}`)),
      h('div', { class: 'small muted' }, t('storageD1Note')),
      h('div', { class: 'st-gauge__meta' },
        h('span', {}, `${fmtNum(st.emails)} ${t('navMail')}`),
        h('span', {}, `${fmtNum(st.stored_attachments)} ${t('attachTitle')}`))));

  // ----- the segmented bar: every kind in its own color, growing from zero -----
  const kinds = st.kinds ?? [];
  if (kinds.length && st.used_bytes > 0) {
    const bar = h('div', { class: 'st-bar', role: 'img', 'aria-label': t('storageTitle') });
    for (const k of kinds) {
      const share = Math.max(2, (k.bytes / st.used_bytes) * 100);
      bar.append(h('span', { class: `st-bar__seg ${ST_KIND_META[k.kind]?.cls ?? 'k-other'}`, style: { width: `${share}%` }, title: `${t('stKind_' + k.kind)} · ${fmtBytes(k.bytes)}` }, ''));
    }
    gauge.append(bar);
  }
  card.append(gauge);

  // ----- per-kind rows (v3.2.3 — each with its own live mini rail) -----
  if (kinds.length) {
    const rows = h('div', { class: 'st-kinds' });
    for (const k of kinds) {
      const meta = ST_KIND_META[k.kind] ?? ST_KIND_META.other;
      const share = st.used_bytes ? Math.max(1, Math.round((k.bytes / st.used_bytes) * 100)) : 0;
      rows.append(h('div', { class: 'st-kind' },
        h('span', { class: `st-kind__icn ${meta.cls}` }, icon(meta.icn)),
        h('b', {}, t('stKind_' + k.kind)),
        h('span', { class: 'small muted' }, `${fmtNum(k.count)} ×`),
        h('span', { style: { flex: '1' } }),
        h('b', { class: 'mono' }, fmtBytes(k.bytes)),
        h('span', { class: 'small muted mono st-kind__pct' }, `${fmtNum(st.used_bytes ? Math.round((k.bytes / st.used_bytes) * 100) : 0)}%`),
        h('span', { class: 'st-kind__mini' }, h('i', { class: meta.cls, style: { '--w': `${share}%` } }))));
    }
    card.append(rows);
  }

  // ----- controls: quota · auto-clean · one-press cleanup -----
  const quotaIn = h('input', { class: 'input ltr', type: 'number', min: 10, max: 10000, value: String(st.quota_mb) });
  const autoBtn = h('button', { class: `chip ${st.auto_clean ? 'is-on' : ''}`, role: 'switch', 'aria-checked': st.auto_clean ? 'true' : 'false' },
    st.auto_clean ? icon('check') : icon('x'), t('storageAutoClean'));
  autoBtn.addEventListener('click', async () => {
    try {
      const r = await api.post('/api/storage/autoclean', { on: !st.auto_clean });
      st.auto_clean = r.auto_clean;
      autoBtn.classList.toggle('is-on', st.auto_clean);
      autoBtn.setAttribute('aria-checked', st.auto_clean ? 'true' : 'false');
      clear(autoBtn).append(st.auto_clean ? icon('check') : icon('x'), t('storageAutoClean'));
      toast(t('settingsSaved'), 'ok', 1200);
    } catch (e) { toast(errText(e), 'err'); }
  });
  const cleanBtn = h('button', { class: 'btn btn--sm st-clean' }, icon('trash'), t('storageCleanNow'));
  cleanBtn.addEventListener('click', async () => {
    cleanBtn.disabled = true;
    cleanBtn.classList.add('is-busy');
    try {
      const r = await api.post('/api/storage/clean');
      toast(r.deleted > 0 ? t('storageCleaned').replace('{n}', fmtNum(r.deleted)).replace('{s}', fmtBytes(r.freed)) : t('storageCleanNone'), 'ok', 3000);
      const fresh = await storageCard();
      if (fresh) card.replaceWith(fresh);
    } catch (e) { toast(errText(e), 'err'); cleanBtn.disabled = false; cleanBtn.classList.remove('is-busy'); }
  });

  card.append(h('div', { class: 'st-controls' },
    h('div', { class: 'set-row' }, h('div', { class: 'set-row__t' }, t('storageQuota')), h('div', { class: 'row', style: { gap: '6px', width: '190px' } }, quotaIn,
      h('button', { class: 'btn btn--sm btn--primary', onclick: async () => {
        try { await api.post('/api/storage/quota', { quota_mb: +quotaIn.value }); toast(t('settingsSaved'), 'ok', 1200); const fresh = await storageCard(); if (fresh) card.replaceWith(fresh); }
        catch (e) { toast(errText(e), 'err'); }
      } }, t('save')))),
    h('div', { class: 'set-row' }, h('div', { class: 'set-row__t' }, t('storageAutoCleanT'), h('div', { class: 'small muted' }, t('storageAutoCleanD'))), autoBtn),
    h('div', { class: 'set-row' }, h('div', { class: 'set-row__t' }, t('storageManualT'), h('div', { class: 'small muted' }, t('storageManualD'))), cleanBtn)));

  // ----- last auto-clean memory -----
  if (st.last_cleanup?.at) {
    card.append(h('div', { class: 'small muted st-last' }, icon('clock'),
      ' ', t('storageLastClean').replace('{n}', fmtNum(st.last_cleanup.deleted)).replace('{s}', fmtBytes(st.last_cleanup.freed)).replace('{w}', timeAgo(st.last_cleanup.at, t))));
  }

  // ----- the biggest letters — the honest way to take out the trash -----
  if ((st.biggest ?? []).length) {
    const list = h('div', { class: 'st-big' }, h('div', { class: 'small muted st-big__t' }, t('storageBiggest')));
    for (const m of st.biggest) {
      list.append(h('div', { class: 'st-big__row' },
        h('span', { class: 'st-big__subj' }, m.subject || t('noSubject')),
        h('span', { class: 'small muted mono' }, fmtBytes(m.size)),
        h('button', { class: 'icon-btn', title: t('openMail'), 'aria-label': t('openMail'), onclick: () => { location.hash = `#/mail/m/${m.id}`; } }, icon('external')),
        h('button', { class: 'icon-btn', title: t('delete'), 'aria-label': t('delete'), onclick: () => confirmBox(t('delOneConfirm'), async () => {
          try {
            await api.del(`/api/emails/${m.id}`);
            const fresh = await storageCard();
            if (fresh) card.replaceWith(fresh);
            toast(t('deletedN'), 'ok', 1400);
          } catch (e) { toast(errText(e), 'err'); }
        }) }, icon('trash'))));
    }
    card.append(list);
  }

  // v3.2.3 — two frames after mount the gauge lets go: the segmented bar
  // grows from zero and every kind's mini rail fills with its color
  requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add('is-mounted')));
  return card;
}

// ---------- admin: sending ----------
// v3.3.2 — the sending pane is rebuilt around IDENTITIES: one provider +
// one API key + one sender email each, as many as the account needs. The
// composer may only send from mailboxes whose domain matches one of them —
// the same rule the providers enforce, now visible before the fact. Every
// row carries its own "check API" probe: the provider is asked, in front
// of the user's eyes, whether the key opens the account and whether the
// sender email / domain is really registered there. Nothing is hidden.
// v3.3.3 — the pane becomes a guided room: the three steps a beginner
// needs (register the sender at the provider FIRST, write the full
// address WITH the @, then key + check) sit above the form with direct
// links; every field wears a real label; the sender's domain echoes under
// the input while typing; and a deliverability card answers the "letters
// land in Spam" report with the honest DNS work (SPF/DKIM/DMARC) — no
// magic switch, because none exists.
async function sendingPane() {
  let s;
  try { s = (await api.get('/api/admin/settings')).settings; } catch (e) { toast(errText(e), 'err'); return h('div'); }

  // the live state of outgoing mail, visible before reading a single field:
  // a warm open-shackle chip once a service is configured, an icy frozen
  // lock while the compose button stays locked everywhere else
  const savedIdents = Array.isArray(s.sending_identities) ? s.sending_identities : [];
  const usableCount = savedIdents.filter((x) => x.key_set).length;
  const stateChip = usableCount > 0
    ? h('span', { class: 'chip is-on' }, icon('lockOpen'), t('sendOpenTitle'))
    : h('span', { class: 'chip' }, icon('lock'), t('sendLockedTitle'));

  // local editing model — each row: { id, provider, api_key, from_email, from_name, key_set }
  const rows = savedIdents.map((x) => ({
    id: x.id || `new_${Math.random().toString(36).slice(2, 8)}`,
    provider: x.provider || 'brevo',
    api_key: '',
    from_email: x.from_email || '',
    from_name: x.from_name || 'Cmail',
    key_set: !!x.key_set,
    fresh: false, // never saved yet
  }));

  const listWrap = h('div', { class: 'st-idents' });

  // the three steps, with the provider's own doors beside them — the two
  // facts the first report stumbled on, now said before any form appears:
  // the sender lives at the provider first, and the address needs its @
  const guideLink = (href, label) => h('a', { class: 'st-guide__link', href, target: '_blank', rel: 'noopener noreferrer' }, icon('external'), label);
  const guideStep = (n, text, links) => h('div', { class: 'st-guide__step' },
    h('span', { class: 'st-guide__num' }, String(n)),
    h('div', { class: 'st-guide__txt' },
      text,
      links && links.length ? h('div', { class: 'row row--wrap st-guide__links' }, links) : null));
  const guide = h('div', { class: 'st-guide' },
    h('div', { class: 'st-guide__head' }, icon('info'), t('sendGuideTitle')),
    guideStep(1, t('sendGuide1'), [
      guideLink('https://help.brevo.com/hc/en-us/articles/12163873383186', 'Brevo — Senders & Domains'),
      guideLink('https://app.resend.com/domains', 'Resend — Domains'),
    ]),
    guideStep(2, t('sendGuide2')),
    guideStep(3, t('sendGuide3'), [
      guideLink('https://app.brevo.com/settings/keys/api', 'Brevo — API keys'),
      guideLink('https://app.resend.com/api-keys', 'Resend — API keys'),
    ]),
    h('p', { class: 'small faint st-guide__note' }, icon('shield'), h('span', {}, t('sendGuideNote'))));

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const validators = new Map();

  const drawRow = (row) => {
    const provSel = h('select', { class: 'input st-ident__prov', 'aria-label': t('sendFieldProvider') },
      h('option', { value: 'brevo', selected: row.provider === 'brevo' || undefined }, 'Brevo'),
      h('option', { value: 'resend', selected: row.provider === 'resend' || undefined }, 'Resend'));
    provSel.addEventListener('change', () => { row.provider = provSel.value; card.dataset.provider = row.provider; });

    // the field that started the first bug report: as the user types, the
    // helper under it either shows the domain the provider will check, or
    // says plainly that a bare domain is not an address
    const emailErr = h('div', { class: 'st-ident__err', 'aria-live': 'polite' });
    const emailHint = h('div', { class: 'st-ident__hint', 'aria-live': 'polite' });
    const emailIn = h('input', {
      class: 'input st-ident__input ltr', type: 'email', inputmode: 'email', autocomplete: 'email',
      autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'next',
      placeholder: 'you@your-domain.com', value: row.from_email, 'aria-label': t('sendFieldEmail'),
    });
    const syncEmailHint = () => {
      clear(emailHint);
      emailHint.classList.remove('is-bad', 'is-ok');
      const v = emailIn.value.trim();
      if (!v) { emailHint.append(h('span', { class: 'faint' }, t('sendGuide2Hint'))); return; }
      if (!EMAIL_RE.test(v)) {
        emailHint.classList.add('is-bad');
        emailHint.append(icon('info'), t('sendEmailBad'));
        return;
      }
      const d = v.split('@')[1].trim().toLowerCase();
      emailHint.classList.add('is-ok');
      emailHint.append(icon('check'), t('sendEmailOk').replace('{d}', d));
    };
    const markEmail = () => {
      const v = emailIn.value.trim();
      const bad = !!v && !EMAIL_RE.test(v);
      emailIn.classList.toggle('is-invalid', bad);
      emailIn.setAttribute('aria-invalid', String(bad));
      clear(emailErr);
      if (bad) emailErr.append(icon('x'), h('span', {}, t('sendErrEmail')));
      syncEmailHint();
    };
    emailIn.addEventListener('input', () => { row.from_email = emailIn.value.trim().toLowerCase(); markEmail(); });
    emailIn.addEventListener('blur', () => {
      const v = emailIn.value.trim().toLowerCase();
      if (v && v !== emailIn.value) { emailIn.value = v; row.from_email = v; }
      markEmail();
    });
    syncEmailHint();

    // a saved key stays a sealed secret: the field shows its saved face and
    // only accepts a REPLACEMENT, never echoes the stored value back
    const keyErr = h('div', { class: 'st-ident__err', 'aria-live': 'polite' });
    const keyIn = h('input', {
      class: 'input st-ident__input ltr', type: 'password', autocomplete: 'new-password',
      autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done',
      placeholder: row.key_set ? t('identKeySaved') : 'xkeysib-… / re_…', 'aria-label': t('sendFieldKey'),
    });
    keyIn.addEventListener('input', () => {
      row.api_key = keyIn.value.trim();
      keyIn.classList.remove('is-invalid'); keyIn.removeAttribute('aria-invalid');
      clear(keyErr);
    });
    const keyEye = h('button', {
      class: 'icon-btn st-ident__eye', type: 'button', title: t('sendKeyShow'), 'aria-label': t('sendKeyShow'),
      onclick: () => {
        const show = keyIn.type === 'password';
        keyIn.type = show ? 'text' : 'password';
        keyEye.classList.toggle('is-on', show);
        keyEye.title = t(show ? 'sendKeyHide' : 'sendKeyShow');
        keyEye.setAttribute('aria-label', keyEye.title);
      },
    }, icon('eye'));

    const nameIn = h('input', { class: 'input st-ident__input', placeholder: t('fromName'), value: row.from_name, 'aria-label': t('sendFieldName'), autocomplete: 'organization', maxlength: '80' });
    nameIn.addEventListener('input', () => { row.from_name = nameIn.value.trim(); });

    const keyChip = h('span', { class: `chip st-ident__keychip ${row.key_set ? 'is-on' : ''}` }, row.key_set ? t('identKeySet') : t('identKeyMissing'));

    const status = h('div', { class: 'st-ident__status', 'aria-live': 'polite' });

    const checkBtn = h('button', { class: 'btn btn--sm', type: 'button', onclick: async () => {
      const ev = emailIn.value.trim();
      if (!EMAIL_RE.test(ev)) {
        emailIn.classList.add('is-invalid'); emailIn.setAttribute('aria-invalid', 'true');
        clear(emailErr).append(icon('x'), h('span', {}, t('sendErrEmail')));
        emailIn.focus(); return;
      }
      if (!row.api_key && !row.key_set) {
        keyIn.classList.add('is-invalid'); keyIn.setAttribute('aria-invalid', 'true');
        clear(keyErr).append(icon('x'), h('span', {}, t('sendErrKey')));
        keyIn.focus(); return;
      }
      row.from_email = ev.toLowerCase();
      checkBtn.disabled = true;
      status.classList.remove('is-ok', 'is-bad');
      status.textContent = t('checkRunning');
      try {
        const r = await api.post('/api/admin/send-check', {
          identity_id: row.fresh ? undefined : row.id,
          provider: row.provider,
          from_email: row.from_email,
          ...(row.api_key ? { api_key: row.api_key } : {}),
        });
        const ck = r.check ?? {};
        status.textContent = '';
        status.classList.remove('is-ok', 'is-bad');
        if (!ck.ran) {
          status.classList.add('is-bad');
          status.append(h('div', { class: 'st-ident__verdict' }, `${t('checkFail')} ${ck.detail ? `(${ck.detail})` : ''}`));
        } else {
          const lines = [];
          lines.push(h('div', { class: `st-ident__verdict ${ck.key_valid ? 'ok' : 'bad'}` },
            icon(ck.key_valid ? 'check' : 'x'), ck.key_valid ? t('checkKeyOk') : `${t('checkKeyBad')} ${ck.detail ? `(${ck.detail})` : ''}`));
          if (ck.key_valid) {
            lines.push(h('div', { class: `st-ident__verdict ${ck.registered ? 'ok' : 'bad'}` },
              icon(ck.registered ? 'check' : 'x'), ck.registered ? t('checkRegistered') : t('checkNotRegistered')));
          }
          if ((ck.items ?? []).length) {
            const box = h('div', { class: 'st-ident__items mono' });
            for (const it of ck.items.slice(0, 10)) {
              box.append(h('div', { class: `st-ident__item ${it.state === 'verified' ? 'ok' : ''}` },
                h('span', {}, it.label), h('span', { class: 'faint' }, it.state)));
            }
            lines.push(box);
          }
          status.classList.add(ck.key_valid && ck.registered ? 'is-ok' : 'is-bad');
          for (const el of lines) status.append(el);
        }
      } catch (e2) {
        status.classList.add('is-bad');
        status.textContent = `${t('checkFail')} — ${errText(e2)}`;
      }
      checkBtn.disabled = false;
    } }, icon('shield'), t('checkApi'));

    const delBtn = h('button', { class: 'icon-btn st-ident__del', title: t('sendIdentRemove'), 'aria-label': t('sendIdentRemove'),
      onclick: () => {
        const i = rows.indexOf(row);
        if (i >= 0) rows.splice(i, 1);
        validators.delete(row);
        card.remove();
        vibrate(5);
      } }, icon('trash'));

    const card = h('div', { class: 'st-ident', dataset: { provider: row.provider } },
      h('div', { class: 'st-ident__head' },
        h('span', { class: `prov-dot prov-dot--${row.provider}`, 'aria-hidden': 'true' }),
        provSel,
        h('span', { class: 'grow-1' }),
        keyChip,
        delBtn),
      h('div', { class: 'st-ident__fields' },
        h('div', { class: 'st-ident__field st-ident__field--wide' },
          h('label', {}, t('sendFieldEmail'), h('span', { class: 'st-ident__req', title: t('sendFieldRequired') }, '*')),
          emailIn, emailHint, emailErr),
        h('div', { class: 'st-ident__field' },
          h('label', {}, t('sendFieldName')), nameIn,
          h('div', { class: 'st-ident__hint' }, t('sendFieldNameHelp'))),
        h('div', { class: 'st-ident__field' },
          h('label', {}, t('sendFieldKey'), h('span', { class: 'st-ident__req', title: t('sendFieldRequired') }, '*')),
          h('div', { class: 'st-ident__keywrap' }, keyIn, keyEye),
          h('div', { class: 'st-ident__hint' }, icon('lock'), row.key_set && !row.api_key ? t('sendFieldKeySavedHelp') : t('sendFieldKeyHelp')),
          keyErr)),
      h('div', { class: 'st-ident__acts' }, checkBtn, status));

    // the save button asks every visible row: a half-filled row is named, never
    // silently dropped
    validators.set(row, () => {
      let ok = true;
      const em = emailIn.value.trim();
      const k = keyIn.value.trim();
      const hasAny = !!em || !!k;
      clear(emailErr); clear(keyErr);
      emailIn.classList.remove('is-invalid'); emailIn.removeAttribute('aria-invalid');
      keyIn.classList.remove('is-invalid'); keyIn.removeAttribute('aria-invalid');
      if (!hasAny) return true;
      if (!EMAIL_RE.test(em)) {
        emailIn.classList.add('is-invalid'); emailIn.setAttribute('aria-invalid', 'true');
        emailErr.append(icon('x'), h('span', {}, t('sendErrEmail')));
        ok = false;
      }
      if (!row.api_key && !row.key_set) {
        keyIn.classList.add('is-invalid'); keyIn.setAttribute('aria-invalid', 'true');
        keyErr.append(icon('x'), h('span', {}, t('sendErrKey')));
        ok = false;
      }
      return ok;
    });
    return card;
  };

  const redrawAll = () => {
    clear(listWrap);
    validators.clear();
    if (!rows.length) {
      listWrap.append(h('div', { class: 'small muted st-idents__empty' }, t('sendIdentNone')));
    }
    for (const row of rows) listWrap.append(drawRow(row));
  };
  redrawAll();

  // the add gesture is a whole dashed card — impossible to miss, and it
  // reads as "another service joins here", not as a stray small button
  const addCard = h('button', { class: 'st-ident-add', onclick: () => {
    rows.push({ id: `new_${Math.random().toString(36).slice(2, 8)}`, provider: 'brevo', api_key: '', from_email: '', from_name: 'Cmail', key_set: false, fresh: true });
    redrawAll();
  } }, icon('plus'), t('sendIdentAdd'));

  const saveBtn = h('button', { class: 'btn btn--primary', type: 'button', onclick: async () => {
    let allOk = true;
    let firstBad = null;
    for (const r of rows) {
      const v = validators.get(r);
      if (v && !v()) { allOk = false; if (!firstBad) firstBad = listWrap.querySelector(`[data-row="${rows.indexOf(r)}"]`); }
    }
    if (!allOk) {
      toast(t('sendFixErrors'), 'err');
      const bad = listWrap.querySelector('.st-ident .input.is-invalid');
      bad?.focus();
      vibrate([10, 40, 10]);
      return;
    }
    saveBtn.disabled = true;
    try {
      const payload = rows
        .filter((r) => r.from_email && (r.api_key || r.key_set))
        .map((r) => ({
          id: r.fresh ? undefined : r.id,
          provider: r.provider,
          from_email: r.from_email,
          from_name: r.from_name,
          ...(r.api_key ? { api_key: r.api_key } : {}),
        }));
      await api.put('/api/admin/settings', { sending_identities: payload });
      // refresh the boot status + the composer's domain gate cache, so the
      // compose option and the picker obey the new truth right away
      state.setup = await api.get('/api/setup/status').catch(() => state.setup);
      state.sendDomains = null;
      state.sendSenders = [];
      toast(t('settingsSaved'), 'ok');
      if (location.hash.startsWith('#/settings')) renderSettings(document.getElementById('app'));
    } catch (e) { toast(errText(e), 'err'); saveBtn.disabled = false; }
  } }, t('saveSettings'));

  // ---------- deliverability — the honest answer to «letters land in Spam» ----------
  const dmarcValue = 'v=DMARC1; p=none;';
  const dmarcCopy = h('button', { class: 'icon-btn st-deliv__copy', title: t('delivCopy'), 'aria-label': t('delivCopy'),
    onclick: async () => { await copyText(dmarcValue); toast(t('delivCopied'), 'ok', 1200); } }, icon('copy'));
  const delivProv = (provider) => {
    const brevo = provider === 'brevo';
    return h('div', { class: 'st-deliv__prov' },
      h('div', { class: 'st-deliv__provhead' },
        h('span', { class: `prov-dot prov-dot--${provider}`, 'aria-hidden': 'true' }),
        h('b', {}, brevo ? t('delivBrevoHead') : t('delivResendHead'))),
      h('p', { class: 'small muted' }, brevo ? t('delivBrevoBody') : t('delivResendBody')),
      h('div', { class: 'row row--wrap' }, guideLink(brevo
        ? 'https://help.brevo.com/hc/en-us/articles/12163873383186'
        : 'https://resend.com/docs/dashboard/domains/introduction', brevo ? t('delivBrevoLink') : t('delivResendLink'))));
  };
  const usedProviders = [...new Set(rows.map((r) => r.provider))];
  const deliv = h('div', { class: 'st-deliv' },
    h('h4', { class: 'st-deliv__title' }, icon('zap'), t('delivTitle')),
    h('p', { class: 'small muted' }, t('delivIntro')),
    ...usedProviders.map((p) => delivProv(p)),
    h('div', { class: 'st-deliv__dmarc' },
      h('div', { class: 'st-deliv__dmarchead' }, t('delivDmarcHead')),
      h('div', { class: 'st-deliv__rec mono ltr' },
        h('code', {}, '_dmarc.your-domain.com'), h('span', { class: 'faint' }, 'TXT'), h('code', {}, dmarcValue), dmarcCopy),
      h('p', { class: 'small faint' }, t('delivDmarcHint'))),
    h('div', { class: 'st-deliv__tips' },
      h('div', { class: 'st-deliv__tipshead' }, t('delivTipsHead')),
      h('ul', { class: 'st-deliv__list' }, [1, 2, 3, 4, 5].map((n) => h('li', {}, icon('check'), t(`delivTip${n}`))))),
    h('p', { class: 'small faint st-deliv__auto' }, icon('shield'), t('delivAutoNote')));

  // the real-letter test: a genuine send through the chosen service
  const testIdent = h('select', { class: 'input', 'aria-label': t('sendTestAs') },
    (rows.filter((r) => r.from_email).length
      ? rows.filter((r) => r.from_email).map((r) => h('option', { value: r.id }, `${r.provider} — ${r.from_email}`))
      : [h('option', { value: '' }, t('sendIdentNone'))]));
  const testTo = h('input', {
    class: 'input ltr', type: 'email', inputmode: 'email', autocomplete: 'email', autocapitalize: 'off',
    spellcheck: 'false', enterkeyhint: 'send', placeholder: 'you@example.com', 'aria-label': t('testTo'),
  });
  const testErr = h('div', { class: 'st-ident__err', 'aria-live': 'polite' });
  const testBtn = h('button', { class: 'btn btn--primary', type: 'button', onclick: async () => {
    const v = testTo.value.trim();
    clear(testErr); testTo.classList.remove('is-invalid'); testTo.removeAttribute('aria-invalid');
    if (!EMAIL_RE.test(v)) {
      testTo.classList.add('is-invalid'); testTo.setAttribute('aria-invalid', 'true');
      testErr.append(icon('x'), h('span', {}, t('sendTestBadTo')));
      testTo.focus();
      return;
    }
    testBtn.disabled = true;
    try {
      await api.post('/api/admin/test-send', { to: v, identity_id: testIdent.value || undefined });
      toast(t('testOk'), 'ok');
      vibrate(10);
    } catch (e) { toast(errText(e), 'err'); }
    testBtn.disabled = false;
  } }, icon('send'), t('testSend'));

  return h('div', { class: 'glass card' },
    h('h3', { style: { margin: '0 0 10px', fontSize: '15px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, t('sending'), stateChip),
    h('p', { class: 'small muted', style: { marginTop: 0 } },
      t('sendServiceIntro')),
    guide,
    listWrap,
    addCard,
    h('div', { class: 'row mt-2 row--wrap st-saverow' }, saveBtn,
      h('span', { class: 'small faint st-savehint' }, t('sendSaveHint'))),
    h('div', { class: 'st-sendtest' },
      h('div', { class: 'st-sendtest__head' }, icon('send'), h('span', {}, t('sendTestHead'))),
      h('p', { class: 'small muted st-sendtest__d' }, t('sendTestHelp')),
      h('div', { class: 'st-sendtest__grid' },
        h('div', { class: 'st-ident__field' }, h('label', {}, t('sendTestAs')), testIdent),
        h('div', { class: 'st-ident__field' }, h('label', {}, t('testTo'), h('span', { class: 'st-ident__req' }, '*')), testTo, testErr),
        h('div', { class: 'st-sendtest__act' }, testBtn))),
    deliv,
  );
}
