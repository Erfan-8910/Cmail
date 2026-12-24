// Cmail — the cursor wardrobe (v3.3.4 field round 3)
// The pointer is part of the room's look, but ONLY on a machine that really
// has a mouse: a device with a fine, hover-capable pointer that has sent a
// real mouse move. On touch phones nothing is attached, no follower exists and
// the html class stays off — the OS touch behaviour is untouched. A mouse
// plugged in later (media-query change or a mouse pointer event) turns the
// wardrobe on without a reload. Simple mode and reduced motion keep it off.
//
// One GPU transform per raw pointer event, no rAF queue, no backdrop-filter
// on the follower, no layout reads. The chosen face carries a full set of
// states — default, link, press, text caret, grab, resize (x/y/both),
// not-allowed and global busy — each drawn as cheap CSS/SVG layers.
// Inside same-origin mail frames a matching native SVG cursor is injected so
// the face never stops working in the reader and the follower never sticks.
import { isLite } from './perf.js';

export const CURSORS = [
  { id: 'default', key: 'cursorDefault' },
  { id: 'orb', key: 'cursorOrb' },
  { id: 'heart', key: 'cursorHeart' },
  { id: 'star', key: 'cursorStar' },
  { id: 'paw', key: 'cursorPaw' },
  { id: 'gem', key: 'cursorGem' },
  { id: 'comet', key: 'cursorComet' },
  { id: 'bolt', key: 'cursorBolt' },
  { id: 'ghost', key: 'cursorGhost' },
  { id: 'rocket', key: 'cursorRocket' },
  { id: 'crown', key: 'cursorCrown' },
];

const LS_KEY = 'cmail_cursor';
const LS_SIZE = 'cmail_cursor_size';

// the size dial — one standard range: small, standard, large.
export const CURSOR_SIZES = [
  { id: 'small', scale: 0.78, key: 'cursorSizeS' },
  { id: 'standard', scale: 1, key: 'cursorSizeM' },
  { id: 'large', scale: 1.3, key: 'cursorSizeL' },
];

export function currentCursorSize() {
  const v = localStorage.getItem(LS_SIZE);
  return CURSOR_SIZES.some((s) => s.id === v) ? v : 'standard';
}

export function applyCursorSize(id) {
  if (typeof document === 'undefined') return;
  const s = CURSOR_SIZES.find((x) => x.id === id) ?? CURSOR_SIZES[1];
  localStorage.setItem(LS_SIZE, s.id);
  document.documentElement.style.setProperty('--cur-scale', String(s.scale));
}

// the wardrobe itself — one hue + one glyph per design, drawn as SVG so no
// image file has to load and no engine can show a dead frame
const DESIGNS = {
  orb: {
    hue: '#8b7cff',
    glyph: '<circle cx="12" cy="12" r="6.4" fill="currentColor" opacity=".28"/><circle cx="12" cy="12" r="4.2" fill="currentColor"/><ellipse cx="12" cy="12" rx="9.4" ry="3.3" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".75" transform="rotate(-24 12 12)"/><circle cx="10.4" cy="10.2" r="1.2" fill="#fff" opacity=".9"/>',
  },
  heart: {
    hue: '#ff5b8d',
    glyph: '<path fill="currentColor" d="M12 20.4s-7.4-4.7-9.2-9.2c-1.2-3.1.8-6.4 4.1-6.4 2 0 3.7 1.1 5.1 3.1 1.4-2 3.1-3.1 5.1-3.1 3.3 0 5.3 3.3 4.1 6.4-1.8 4.5-9.2 9.2-9.2 9.2z"/><path fill="#fff" opacity=".55" d="M8.1 7.8c1-.7 2.2-.3 2.6.7-1.2-.3-2 .1-2.6.9-.4-.5-.5-1.1 0-1.6z"/>',
  },
  star: {
    hue: '#ffb52e',
    glyph: '<path fill="currentColor" d="M12 2.6l2.2 6.2 6.6.5-5 4.2 1.5 6.4L12 16.6 6.7 19.9l1.5-6.4-5-4.2 6.6-.5z"/><path fill="#fff" opacity=".7" d="M12 5.2l1.1 3.1 3.2.2-2.5 2 .7 3.1-2.5-1.6-2.5 1.6.7-3.1-2.5-2 3.2-.2z"/>',
  },
  paw: {
    hue: '#35c987',
    glyph: '<circle cx="6.4" cy="9.8" r="2.1" fill="currentColor"/><circle cx="10.3" cy="6.5" r="2.1" fill="currentColor"/><circle cx="14.6" cy="6.8" r="2.1" fill="currentColor"/><circle cx="18" cy="10.4" r="1.9" fill="currentColor"/><path fill="currentColor" d="M12 11.4c2.8 0 5.8 2.4 5.8 4.9 0 1.9-1.6 3-3.3 2.7-1.1-.2-1.7-.5-2.5-.5s-1.4.3-2.5.5c-1.7.3-3.3-.8-3.3-2.7 0-2.5 3-4.9 5.8-4.9z"/><ellipse cx="10.6" cy="14.2" rx="1" ry="1.3" fill="#fff" opacity=".35"/>',
  },
  gem: {
    hue: '#38bdf8',
    glyph: '<path fill="currentColor" d="M7.2 4h9.6L21 9.2 12 20.6 3 9.2z" opacity=".95"/><path fill="#fff" opacity=".55" d="M12 4l-3.2 5.2L12 20.6 15.2 9.2z"/><path fill="currentColor" d="M3 9.2h18M7.2 4l2 5.2M16.8 4l-2 5.2" stroke="#fff" stroke-opacity=".35" stroke-width=".8"/>',
  },
  comet: {
    hue: '#ff8a4c',
    glyph: '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M4 20l7.2-7.2M7.4 21l5.4-5.4M3 16.6l4-4" opacity=".8"/><circle cx="15.6" cy="8.4" r="4.6" fill="currentColor"/><circle cx="14.2" cy="7" r="1.5" fill="#fff" opacity=".85"/><path fill="#fff" opacity=".45" d="M18.6 6.2l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6z"/>',
  },
  bolt: {
    hue: '#ffd43b',
    glyph: '<path fill="currentColor" d="M13.6 2.2L5.4 13.1h5.1l-1.1 8.7 8.8-11.4h-5.3z"/><path fill="#fff" opacity=".6" d="M12.2 4.6L8 10.8h3.2l-.5 3.8 3.6-4.8h-3z"/>',
  },
  ghost: {
    hue: '#c7b6ff',
    glyph: '<path fill="currentColor" d="M5.4 19.6V10a6.6 6.6 0 0113.2 0v9.6l-2.2-1.6-2.2 1.6-2.2-1.6-2.2 1.6-2.2-1.6z"/><circle cx="9.6" cy="10.2" r="1.35" fill="#2c2440"/><circle cx="14.4" cy="10.2" r="1.35" fill="#2c2440"/><path fill="none" stroke="#2c2440" stroke-width="1.1" stroke-linecap="round" d="M10.4 13.6c.9.8 2.3.8 3.2 0"/>',
  },
  rocket: {
    hue: '#ff6b5e',
    glyph: '<path fill="currentColor" d="M14.8 3.2c2.8-.4 5.2.1 6 .9.8.8 1.3 3.2.9 6-.5 3.7-3 6.7-6.4 8.4l-3.7-3.7-3.7-3.7c1.7-3.4 4.7-5.9 6.9-7.9z"/><circle cx="15.1" cy="8.9" r="1.9" fill="#fff" opacity=".9"/><path fill="#ffb04a" d="M8 14.7l-3.8 1.1 1.1 2.9 2.9 1.1L9.3 16z"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M6.2 17.8L3.4 20.6"/>',
  },
  crown: {
    hue: '#f6c445',
    glyph: '<path fill="currentColor" d="M3.4 8.2l4.7 3.5L12 5l3.9 6.7 4.7-3.5-1.5 9.6H4.9z"/><path fill="#fff" opacity=".5" d="M5.6 16h12.8l.3-2H5.3z"/><circle cx="12" cy="11" r="1" fill="#fff"/><circle cx="7.4" cy="11.4" r=".8" fill="#fff" opacity=".8"/><circle cx="16.6" cy="11.4" r=".8" fill="#fff" opacity=".8"/>',
  },
};

// everything one can press — the follower glows over these
const HAND_SEL = 'a,button,[role="button"],[role="slider"],[role="tab"],[role="menuitem"],select,summary,label,input[type="checkbox"],input[type="radio"],input[type="range"],input[type="submit"],.chip,.bell-row__main,.cursor-tile,.email-row,.acct-row,.menu__item,.tab,.pill-nav,.palette-card,.mail-filter,.swatch';
// links get their own state (a brighter halo + a tiny corner arrow)
const LINK_SEL = 'a[href],[role="link"],.link';
// everything one types into — the follower becomes a glass caret
const TEXT_SEL = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="submit"]):not([type="file"]):not([type="color"]),textarea,[contenteditable="true"]';
// drag / pan surfaces
const GRAB_SEL = '[draggable="true"],.lightbox__img,.lightbox__stage,[data-cur="grab"],.player__seek';
// disabled / forbidden targets
const NO_SEL = 'button:disabled,[disabled],[aria-disabled="true"],.is-locked,.cursor-card.is-off .cursor-tile,.cursor-card.is-off .chip,input:disabled,select:disabled,textarea:disabled';
// a button or widget that is doing work right now
const BUSY_SEL = '.is-busy,[data-cur="busy"]';

const STATE_CLASSES = ['is-hand', 'is-link', 'is-text', 'is-grab', 'is-resize-x', 'is-resize-y', 'is-resize', 'is-no'];

export function currentCursor() { return localStorage.getItem(LS_KEY) || 'default'; }
export const HAS_DESIGN = (id) => id !== 'default' && !!DESIGNS[id];

// ---------- mouse detection ----------
// A real mouse means BOTH a fine pointer and hover capability. Tablets and
// phones answer false; a hybrid laptop with a touch screen still answers
// true, and media-query changes are watched so plugging a mouse into a tablet
// turns the wardrobe on without a reload.
export function mouseCapable() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    const fine = window.matchMedia('(any-pointer: fine)').matches || window.matchMedia('(pointer: fine)').matches;
    const hover = window.matchMedia('(any-hover: hover)').matches || window.matchMedia('(hover: hover)').matches;
    return fine && hover;
  } catch { return false; }
}

// ---------- the follower ----------
let fx = null;        // the follower element
let fxId = 'default'; // the design it currently wears
let px = -100, py = -100;      // the pointer's last known spot
let visible = false;
let pointerState = 'default';
let busy = false;
let mouseSeen = false;

export function mouseAvailable() { return mouseCapable() && mouseSeen; }

function buildFollower(id) {
  if (fx?.isConnected && fxId === id) return fx;
  if (!fx) {
    fx = document.createElement('div');
    fx.className = 'cur-fx';
    fx.setAttribute('aria-hidden', 'true');
    fx.dataset.state = 'default';
    fx.innerHTML =
      '<span class="cur-fx__burst"></span>' +
      '<span class="cur-fx__ring"></span>' +
      '<span class="cur-fx__halo"></span>' +
      '<span class="cur-fx__state"></span>' +
      '<span class="cur-fx__spark"></span>' +
      '<span class="cur-fx__dot"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></span>';
    document.body.append(fx);
    place();
  }
  fxId = id;
  fx.dataset.design = id;
  fx.style.setProperty('--cur-c', DESIGNS[id]?.hue || 'var(--acc)');
  fx.querySelector('.cur-fx__dot svg').innerHTML = DESIGNS[id]?.glyph || '';
  return fx;
}

// v3.3.5 — the follower glides: every pointer sample sets the target, one
// rAF loop eases the drawn position toward it (about 2–3 frames behind the
// hand, snapping exactly when close). A brand-new show starts on the spot,
// so the pointer never flies in from the corner.
let tx = 0, ty = 0, cx = 0, cy = 0, rafId = 0, hasPos = false;
function paintFx() {
  fx.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
}
function tickFx() {
  rafId = 0;
  if (!fx) return;
  if (!visible) { cx = tx; cy = ty; return; }
  const dx = tx - cx, dy = ty - cy;
  if (Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3) { cx = tx; cy = ty; paintFx(); return; }
  cx += dx * 0.5; cy += dy * 0.5;
  paintFx();
  rafId = requestAnimationFrame(tickFx);
}
function place() {
  if (!fx) return;
  tx = px; ty = py;
  if (!hasPos || !visible) { cx = tx; cy = ty; hasPos = true; paintFx(); return; }
  if (!rafId) rafId = requestAnimationFrame(tickFx);
}

function applyStateClass(state) {
  if (!fx) return;
  for (const c of STATE_CLASSES) fx.classList.remove(c);
  if (state !== 'default' && state !== 'hand') fx.classList.add(`is-${state}`);
  if (state === 'hand' || state === 'link' || state === 'grab') fx.classList.add('is-hand');
  fx.classList.toggle('is-busy', busy);
  fx.dataset.state = busy ? 'busy' : state;
}

function showFx() {
  if (!fx || visible) return;
  visible = true;
  fx.classList.add('is-in');
  fx.classList.toggle('is-busy', busy);
}

function hideFx() {
  if (!fx || !visible) return;
  visible = false;
  hasPos = false;
  fx.classList.remove('is-in', 'is-hand', 'is-press', 'is-busy', ...STATE_CLASSES);
  fx.dataset.state = busy ? 'busy' : 'default';
}

// a compact static SVG cursor for the inside of mail frames (they cannot run
// our follower script; a native CSS cursor there is smooth, sharp and never
// sticks at the frame edge)
function cursorDataUri(id) {
  const c = DESIGNS[id];
  if (!c) return '';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">` +
    `<circle cx="16" cy="16" r="12" fill="${c.hue}" fill-opacity=".22"/>` +
    `<circle cx="16" cy="16" r="9.8" fill="${c.hue}" fill-opacity=".34" stroke="${c.hue}" stroke-width="1.4"/>` +
    `<g transform="translate(10.2 10.2) scale(.489)" style="color:${c.hue}">${c.glyph}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16`;
}

function frameCursorAllowed() {
  if (isLite()) return false;
  return mouseCapable() && mouseSeen && HAS_DESIGN(currentCursor());
}

function dressFrame(frame) {
  if (!frame || typeof document === 'undefined') return;
  let doc = null;
  try { doc = frame.contentDocument; } catch { return; }
  if (!doc || !doc.head) return;
  const old = doc.getElementById('cm-cursor-frame');
  const id = currentCursor();
  if (!frameCursorAllowed() || !DESIGNS[id]) {
    if (old) old.remove();
    return;
  }
  let st = old;
  if (!st) {
    st = doc.createElement('style');
    st.id = 'cm-cursor-frame';
    doc.head.append(st);
  }
  const c = cursorDataUri(id);
  st.textContent =
    `a[href],button:not(:disabled),[role="button"],summary,label,select{cursor:${c},pointer !important}` +
    `html input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="submit"]),` +
    `html textarea,html [contenteditable="true"]{cursor:text !important}` +
    `input[type="range"],[draggable="true"]{cursor:grab !important}` +
    `[disabled],button:disabled,[aria-disabled="true"]{cursor:not-allowed !important}`;
  if (!frame.__cmCursorBound) {
    frame.__cmCursorBound = true;
    frame.addEventListener('pointerenter', hideFx);
    frame.addEventListener('mouseenter', hideFx);
  }
}

// every same-origin frame currently on screen gets the matching face
function refreshFrames() {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('iframe.mail-frame, iframe.attview__pdf').forEach((f) => {
    try { dressFrame(f); } catch { /* cross-origin or not ready */ }
  });
}

export function dressFrameCursor(frame) { dressFrame(frame); }
export { dressFrame };

// syncFollower() — the single source of truth for "should the wardrobe be
// on right now?". Called on cursor choice, Simple-mode change, pointer-mode
// change and the first real mouse move.
function syncFollower() {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  const id = currentCursor();
  const want = !isLite() && mouseCapable() && mouseSeen && HAS_DESIGN(id);
  if (!want) {
    html.classList.remove('cur-fx-on');
    if (fx) { fx.remove(); fx = null; fxId = 'default'; }
    visible = false; pointerState = 'default'; busy = false;
    try { window.dispatchEvent(new CustomEvent('cmail:pointer-mode', { detail: { mouse: mouseCapable(), active: false } })); } catch { /* old */ }
    refreshFrames();
    return;
  }
  html.classList.add('cur-fx-on');
  buildFollower(id);
  applyStateClass(pointerState);
  if (px >= 0) showFx();
  refreshFrames();
  try { window.dispatchEvent(new CustomEvent('cmail:pointer-mode', { detail: { mouse: true, active: true } })); } catch { /* old */ }
}

// apply(id) — dresses the pointer in the chosen design. 'default' sends the
// follower away and hands the arrow back to the OS. On touch-only devices the
// choice is remembered but nothing is drawn; Simple mode does the same.
export function applyCursor(id) {
  if (typeof document === 'undefined') return;
  if (!DESIGNS[id]) id = 'default';
  localStorage.setItem(LS_KEY, id);
  syncFollower();
}

// installCursorStates() — the live wiring, exactly once per page:
//  · the pointer's own path (one direct transform per event — no extra frame
//    of latency, no layout reads);
//  · first real mouse move turns the wardrobe on; touch events are ignored;
//  · press: the dot leans in and a burst ring flies on pointerdown;
//  · state: link / text caret / grab / resize / not-allowed / busy;
//  · the window edge, blur and the buried tab send it quietly away.
let installed = false;

function burstAt(x, y) {
  if (!fx?.isConnected) return;
  px = x; py = y; place();
  const burst = fx.querySelector('.cur-fx__burst');
  if (burst?.animate) {
    try {
      burst.animate(
        [{ transform: 'scale(.35)', opacity: .85 }, { transform: 'scale(1.45)', opacity: 0 }],
        { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' }
      );
    } catch { /* very old engine */ }
  }
}

function detectState(tgt) {
  if (!(tgt instanceof Element)) return 'default';
  const cur = tgt.closest('[data-cur]');
  if (cur) {
    const v = cur.dataset.cur;
    if (v === 'not-allowed') return 'no';
    if (v === 'link' || v === 'text' || v === 'grab' || v === 'busy' || v === 'resize-x' || v === 'resize-y' || v === 'resize') return v;
  }
  if (tgt.closest(BUSY_SEL)) return 'busy';
  if (tgt.closest(NO_SEL)) return 'no';
  if (tgt.closest(TEXT_SEL)) {
    if (tgt.tagName === 'TEXTAREA') {
      try {
        const rz = getComputedStyle(tgt).resize;
        if (rz === 'vertical') return 'resize-y';
        if (rz === 'horizontal') return 'resize-x';
        if (rz === 'both') return 'resize';
      } catch { /* ignore */ }
    }
    return 'text';
  }
  if (tgt.closest(GRAB_SEL)) return 'grab';
  if (tgt.closest(LINK_SEL)) return 'link';
  if (tgt.closest(HAND_SEL)) return 'hand';
  return 'default';
}

function setPointerState(state) {
  pointerState = state;
  if (!fx) return;
  applyStateClass(state);
  if (visible) fx.classList.add('is-in');
}

export function installCursorStates() {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  const onPointerMove = (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (!mouseSeen) {
      mouseSeen = true;
      syncFollower();
    }
    if (!fx || isLite()) return;
    px = e.clientX; py = e.clientY;
    place();
    showFx();
  };
  // one move stream — raw updates when the engine has them (no rAF wait)
  window.addEventListener('onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove', onPointerMove, { passive: true });
  // a mouse that appears later (tablet + mouse) is caught even on the move
  // stream the raw event does not carry in some engines
  if ('onpointerrawupdate' in window) window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && !mouseSeen) onPointerMove(e);
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return; // touch never grows a cursor
    if (!mouseSeen) return;
    if (!fx?.isConnected) return;
    px = e.clientX; py = e.clientY; place();
    // refresh the state under the pointer at the press spot
    setPointerState(detectState(e.target));
    fx.classList.add('is-press');
    burstAt(e.clientX, e.clientY);
    setTimeout(() => fx?.classList.remove('is-press'), 170);
  }, true);

  window.addEventListener('pointerup', () => fx?.classList.remove('is-press'), true);
  window.addEventListener('pointercancel', () => fx?.classList.remove('is-press'), true);

  // the state follows the element under the pointer: one delegated listener
  window.addEventListener('pointerover', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (!fx?.isConnected) return;
    setPointerState(detectState(e.target));
  }, { passive: true });

  // a request in flight — the whole app gets ONE busy face
  window.addEventListener('cmail:busy', (e) => {
    busy = e?.detail === true;
    if (!fx) return;
    applyStateClass(pointerState);
  });

  // capability changes: unplug the mouse on a tablet or plug one in
  try {
    for (const q of ['(any-pointer: fine)', '(any-hover: hover)']) {
      window.matchMedia(q)?.addEventListener?.('change', () => {
        if (!mouseCapable() && !mouseSeen) return;
        if (!mouseCapable()) { mouseSeen = false; syncFollower(); }
        else if (currentCursor() !== 'default' && !fx && !isLite()) syncFollower();
      });
    }
  } catch { /* no media query support */ }

  // the pointer left the window, the window lost focus, or the tab went away
  document.addEventListener('pointerleave', (e) => { if (!e.pointerType || e.pointerType === 'mouse') hideFx(); }, true);
  document.documentElement.addEventListener('mouseleave', hideFx);
  window.addEventListener('mouseout', (e) => { if (!e.relatedTarget) hideFx(); });
  window.addEventListener('blur', hideFx);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hideFx(); });
  window.addEventListener('cmail:lite-changed', () => syncFollower());
}

// the picker's tile — the same design, alive in the tile too
export function cursorPreview(id) {
  if (!DESIGNS[id]) return '';
  const c = DESIGNS[id];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">` +
    `<style>.p{animation:pb 1.6s ease-in-out infinite alternate;transform-origin:12px 12px}` +
    `@keyframes pb{from{transform:scale(.92)}to{transform:scale(1.07)}}</style>` +
    `<g class="p" style="color:${c.hue}">${c.glyph}</g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
