// Cmail — the cursor wardrobe (v3.3.1 — it applies everywhere, and now it
// fits, too). The pointer stops being an accident of the OS and becomes
// part of the room's look — and it LIVES: the chosen design breathes at
// rest, gains a halo over everything one can press, fires a quick burst
// ring while the button is down, and rides an orbiting spark while a
// request is in flight. The first build drew the faces as PNG cursors and
// asked the OS to play them — Chrome only ever shows an image cursor's
// first frame. The second build drew the pointer itself but gated
// everything behind `(pointer: fine)` — a probe that lies on touch-first
// devices (Android with a mouse, touch laptops report coarse too), so the
// wardrobe silently did nothing for exactly the people who picked it. This
// build applies the design on every device: the follower element rides the
// pointer (a rAF-coalesced transform, nothing else), the native arrow is
// put away, and every state is a CSS animation that every engine can play.
// A touch screen gets the polite half: taps fire the burst ring at the
// touch point, the dot never sticks to a scrolling finger.
//
// v3.3.1 — the wardrobe learned a SIZE: small, standard, large — one
// standard range, no free-form zooms. The dial is a single CSS variable
// (--cur-scale) every face measures itself against, so the choice lands
// instantly, survives the follower's own rebuilds, and rides every design
// the wardrobe owns.
//
// Manners it never forgets:
//  · text fields keep the native I-beam (the follower steps aside), so
//    selection stays exactly as usable as before;
//  · `prefers-reduced-motion` calms every animation down;
//  · the choice lives in localStorage and re-applies on every boot;
//  · applied ONCE on the document element — it holds itself everywhere in
//    the app, on every surface the app ever paints.
import { isLite } from './perf.js';

export const CURSORS = [
  { id: 'default', key: 'cursorDefault' },
  { id: 'orb', key: 'cursorOrb' },
  { id: 'heart', key: 'cursorHeart' },
  { id: 'star', key: 'cursorStar' },
  { id: 'paw', key: 'cursorPaw' },
  { id: 'gem', key: 'cursorGem' },
  { id: 'comet', key: 'cursorComet' },
];

const LS_KEY = 'cmail_cursor';
const LS_SIZE = 'cmail_cursor_size';

// the size dial — one standard range: calm, the honest middle, present.
// v3.3.1 — the field asked for a dial; the wardrobe answers with three
// stops that cover the sane range (a scale this small stays sharp, a scale
// this big stays a pointer, not a plate).
export const CURSOR_SIZES = [
  { id: 'small', scale: 0.78, key: 'cursorSizeS' },
  { id: 'standard', scale: 1, key: 'cursorSizeM' },
  { id: 'large', scale: 1.3, key: 'cursorSizeL' },
];

export function currentCursorSize() {
  const v = localStorage.getItem(LS_SIZE);
  return CURSOR_SIZES.some((s) => s.id === v) ? v : 'standard';
}

// applyCursorSize(id) — dials the follower's size. The variable lives on
// the document element, so it is inherited by every face the wardrobe ever
// builds and needs no re-application when the design changes.
export function applyCursorSize(id) {
  if (typeof document === 'undefined') return;
  const s = CURSOR_SIZES.find((x) => x.id === id) ?? CURSOR_SIZES[1];
  localStorage.setItem(LS_SIZE, s.id);
  document.documentElement.style.setProperty('--cur-scale', String(s.scale));
}

// the wardrobe itself — one hue + one glyph per design, drawn as SVG so
// no image file ever has to load and no engine can show a dead frame
const DESIGNS = {
  orb: {
    hue: '#8b7cff',
    glyph: '<circle cx="12" cy="12" r="6.2" fill="currentColor"/><circle cx="9.6" cy="9.6" r="2" fill="#fff" opacity=".85"/>',
  },
  heart: {
    hue: '#ff5b8d',
    glyph: '<path fill="currentColor" d="M12 20s-7.2-4.6-9-9c-1.2-3 .8-6.2 4-6.2 2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.2 0 5.2 3.2 4 6.2-1.8 4.4-9 9-9 9z"/>',
  },
  star: {
    hue: '#ffb52e',
    glyph: '<path fill="currentColor" d="M12 3l2.4 5.3 5.6.6-4.2 3.9 1.2 5.6-5-2.9-5 2.9 1.2-5.6L4 8.9l5.6-.6z"/>',
  },
  paw: {
    hue: '#4cc38a',
    glyph: '<circle cx="7.2" cy="8.4" r="2" fill="currentColor"/><circle cx="11" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="7.4" r="2" fill="currentColor"/><circle cx="17.6" cy="10.8" r="1.8" fill="currentColor"/><path fill="currentColor" d="M12 11c2.6 0 5.4 2.3 5.4 4.6 0 1.8-1.5 2.8-3.1 2.5-1-.2-1.6-.5-2.3-.5s-1.3.3-2.3.5c-1.6.3-3.1-.7-3.1-2.5C6.6 13.3 9.4 11 12 11z"/>',
  },
  gem: {
    hue: '#38bdf8',
    glyph: '<path fill="currentColor" d="M7 4h10l4 5-9 11L3 9z" opacity=".92"/><path fill="#fff" opacity=".7" d="M12 4l-3 5 3 10 3-10z"/>',
  },
  comet: {
    hue: '#ff8a4c',
    glyph: '<circle cx="15.5" cy="8.5" r="4.2" fill="currentColor"/><circle cx="14" cy="7" r="1.4" fill="#fff" opacity=".85"/><path stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none" d="M11.5 11.5L5 18M13.5 14.5L9.5 18.5"/>',
  },
};

// everything one can press — the follower wears the halo over these
const HAND_SEL = 'a,button,[role="button"],[role="slider"],[role="tab"],select,summary,label,input[type="checkbox"],input[type="radio"],input[type="range"],input[type="submit"],.chip,.bell-row__main,.cursor-tile';
// everything one types into — the native I-beam comes back here
const TEXT_SEL = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="submit"]),textarea,[contenteditable="true"]';

export function currentCursor() { return localStorage.getItem(LS_KEY) || 'default'; }
export const HAS_DESIGN = (id) => id !== 'default' && !!DESIGNS[id];

// ---------- the follower ----------
let fx = null;        // the follower element
let fxId = 'default'; // the design it currently wears
let px = -100, py = -100;      // the pointer's last known spot
let rafMove = 0;      // one coalesced move per frame
let visible = false;

function buildFollower(id) {
  if (fx?.isConnected && fxId === id) return fx;
  if (!fx) {
    fx = document.createElement('div');
    fx.className = 'cur-fx';
    fx.setAttribute('aria-hidden', 'true');
    fx.innerHTML =
      '<span class="cur-fx__burst"></span>' +
      '<span class="cur-fx__halo"></span>' +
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

function place() {
  if (!fx) return;
  fx.style.transform = `translate3d(${px}px, ${py}px, 0)`;
}

function showFx() {
  if (!fx || visible) return;
  visible = true;
  fx.classList.add('is-in');
}

function hideFx() {
  if (!fx || !visible) return;
  visible = false;
  fx.classList.remove('is-in', 'is-hand', 'is-busy', 'is-text');
}

// apply(id) — dresses the pointer in the chosen design. 'default' sends
// the follower away and hands the arrow back to the OS. v3.3.0 — no media
// query stands in the way anymore: the old `(pointer: fine)` gate turned
// the whole wardrobe off on touch-first devices (Android + mouse, touch
// laptops), which is exactly where people reported «it never applies».
export function applyCursor(id) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  if (!DESIGNS[id]) id = 'default';
  html.classList.remove('cur-fx-on');
  localStorage.setItem(LS_KEY, id);
  // v3.3.4 — Simple mode hands the pointer back to the OS: the follower has
  // no rAF move path, no breathing animation and no blur to pay for. The
  // saved design stays in localStorage and returns with full glass.
  if (isLite()) {
    hideFx();
    if (fx) { fx.remove(); fx = null; }
    fxId = 'default';
    return;
  }
  if (id === 'default') {
    hideFx();
    if (fx) { fx.remove(); fx = null; }
    fxId = 'default';
    return;
  }
  html.classList.add('cur-fx-on');
  buildFollower(id);
  if (px >= 0) showFx();
}

// installCursorStates() — the live wiring, exactly once per page:
//  · the pointer's own path (one coalesced move per frame);
//  · press: the dot leans in and a burst ring flies on pointerdown;
//  · hand: a halo over everything one can press;
//  · text: the follower steps aside over every field one types into;
//  · busy: an orbiting spark while a request is in flight (api.js speaks
//    through 'cmail:busy');
//  · the window edge and the buried tab send it quietly away.
let installed = false;
export function installCursorStates() {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  window.addEventListener('pointermove', (e) => {
    if (!fx || isLite()) return;
    // v3.3.0 — a finger drags the page, it does not park a cursor: touch
    // moves never glue the follower on, a mouse or a pen always does
    if (e.pointerType === 'touch') return;
    px = e.clientX; py = e.clientY;
    if (!rafMove) {
      rafMove = requestAnimationFrame(() => {
        rafMove = 0;
        place();
        showFx();
      });
    }
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    if (!fx?.isConnected) return;
    px = e.clientX; py = e.clientY; place();
    if (e.pointerType === 'touch') {
      // a touch tap gets the burst ring exactly where the finger landed —
      // the animation the wardrobe promised, without a stuck dot
      const burst = fx.querySelector('.cur-fx__burst');
      if (burst?.animate) {
        burst.animate(
          [{ transform: 'scale(.35)', opacity: .75 }, { transform: 'scale(1.3)', opacity: 0 }],
          { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' }
        );
      }
      return;
    }
    fx.classList.add('is-press');
    const burst = fx.querySelector('.cur-fx__burst');
    if (burst?.animate) {
      burst.animate(
        [{ transform: 'scale(.35)', opacity: .75 }, { transform: 'scale(1.3)', opacity: 0 }],
        { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' }
      );
    }
    setTimeout(() => fx?.classList.remove('is-press'), 180);
  }, true);

  window.addEventListener('pointerup', () => fx?.classList.remove('is-press'), true);
  window.addEventListener('pointercancel', () => fx?.classList.remove('is-press'), true);

  // the halo walks under the pointer: one delegated pair, no per-element cost
  window.addEventListener('pointerover', (e) => {
    if (!fx?.isConnected) return;
    const tgt = e.target;
    if (!(tgt instanceof Element)) return;
    fx.classList.toggle('is-text', !!tgt.closest(TEXT_SEL));
    fx.classList.toggle('is-hand', !fx.classList.contains('is-text') && !!tgt.closest(HAND_SEL));
  }, { passive: true });

  // a request in flight — the whole app gets ONE busy face
  window.addEventListener('cmail:busy', (e) => {
    fx?.classList.toggle('is-busy', e?.detail === true);
  });

  // the pointer left the window, or the tab went away — step out of sight
  document.addEventListener('pointerleave', hideFx, true);
  document.documentElement.addEventListener('mouseleave', hideFx);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hideFx(); });
}

// the picker's tile — the same design, alive in the tile too: a tiny SVG
// with its own breathing animation (an <img> plays SVG-as-image CSS
// animations natively; no image file ever loads)
export function cursorPreview(id) {
  if (!DESIGNS[id]) return '';
  const c = DESIGNS[id];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">` +
    `<style>.p{animation:pb 1.6s ease-in-out infinite alternate;transform-origin:12px 12px}` +
    `@keyframes pb{from{transform:scale(.9)}to{transform:scale(1.08)}}</style>` +
    `<g class="p" style="color:${c.hue}">${c.glyph}</g></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
