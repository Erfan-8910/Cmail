// Cmail — the cursor wardrobe (v3.2.9 — it moves now).
// The pointer stops being an accident of the OS and becomes part of the
// room's look. Every design is a SET of pre-rendered APNG faces:
//   main  — everywhere, quietly alive (breathing, twinkling, wobbling)
//   hand  — over the things one can press (same animation + a ring)
//   busy  — while a request is in flight (an orbiting spark rides along)
//   press — while the button is down (a quick burst ring)
// Chrome and Firefox play animated APNG cursors natively; older engines
// just show the first frame — a cursor that still looks like itself.
// The choice lives in localStorage, applies before the first paint (no
// flicker), and — applied ONCE on the document element — it holds itself
// on every element the app ever paints (the `html[data-cursor]` rule
// wins over any component's own cursor). The I-beam stays native inside
// text fields: pretty must never cost usability.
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
const DIR = 'assets/img/cursors';

// pointer tip per design — main/hand keep the design's own tip; busy and
// press stay exactly on it so the eye never loses the point
const FACES = {
  orb:   { hot: [16, 16], tip: [16, 16] },
  heart: { hot: [16, 12], tip: [16, 12] },
  star:  { hot: [16, 14], tip: [16, 14] },
  paw:   { hot: [16, 16], tip: [16, 16] },
  gem:   { hot: [16, 16], tip: [16, 16] },
  comet: { hot: [22, 10], tip: [22, 10] },
};

const FACE_KINDS = ['main', 'hand', 'busy', 'press'];

const uri = (face, hx, hy) =>
  `url("${DIR}/${face}.png") ${hx} ${hy}, auto`;

// the pointer must only be replaced where a pointer exists at all — a
// touchscreen never sees any of this
const finePointer = () =>
  typeof window === 'undefined' || !window.matchMedia
    ? true
    : window.matchMedia('(pointer: fine)').matches;

export function currentCursor() { return localStorage.getItem(LS_KEY) || 'default'; }

// apply(id) — paints the wardrobe choice onto the document. The CSS reads
// --cur-main / --cur-hand / --cur-busy / --cur-press; 'default' clears all
// four and removes the attribute, so the native pointer breathes again.
export function applyCursor(id) {
  const html = document.documentElement;
  const face = FACES[id];
  if (!face) id = 'default';
  if (id === 'default' || !face || !finePointer()) {
    for (const k of ['--cur-main', '--cur-hand', '--cur-busy', '--cur-press']) {
      html.style.removeProperty(k);
    }
    delete html.dataset.cursor;
    // the WISH is honored in settings either way — a tablet keeps its pick
    // on record but the native pointer stays (a touch glass has no cursor)
    localStorage.setItem(LS_KEY, id);
    return;
  }
  const [mx, my] = face.hot;
  const [tx, ty] = face.tip;
  html.style.setProperty('--cur-main', uri(`${id}-main`, mx, my));
  html.style.setProperty('--cur-hand', uri(`${id}-hand`, mx, my));
  html.style.setProperty('--cur-busy', uri(`${id}-busy`, tx, ty));
  html.style.setProperty('--cur-press', uri(`${id}-press`, tx, ty));
  html.dataset.cursor = id;
  localStorage.setItem(LS_KEY, id);
}

// ---------- the live states (busy / press) ----------
// busy: the shell's request counter speaks through 'cmail:busy' (api.js) —
// the whole app gets ONE busy face the moment any request is in flight.
// press: mousedown on anything presses the face in; mouseup lets it go.
let installed = false;
export function installCursorStates() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  window.addEventListener('cmail:busy', (e) => {
    if (e?.detail === true) document.documentElement.dataset.cursorBusy = '1';
    else delete document.documentElement.dataset.cursorBusy;
  });
  window.addEventListener('pointerdown', () => {
    if (document.documentElement.dataset.cursor) document.documentElement.dataset.cursorPress = '1';
  }, true);
  window.addEventListener('pointerup', () => {
    delete document.documentElement.dataset.cursorPress;
  }, true);
  window.addEventListener('pointercancel', () => {
    delete document.documentElement.dataset.cursorPress;
  }, true);
  // a face chosen on a device that then switches input modes re-applies
  try {
    window.matchMedia('(pointer: fine)').addEventListener?.('change', () => {
      applyCursor(currentCursor());
    });
  } catch { /* older engines keep the boot-time choice */ }
}

// the picker's tile — the same APNG, alive in the tile too (an <img> plays
// APNG frames natively, which a CSS cursor tile cannot)
export function cursorPreview(id) {
  if (id === 'default' || !FACES[id]) return '';
  return `${DIR}/${id}-main.png`;
}

export const HAS_DESIGN = (id) => id !== 'default' && !!FACES[id];
