// Cmail — performance guards (v3.3.4)
// The liquid-glass room is beautiful, but its full-screen blurred beams and
// stacked backdrop-filters are expensive to paint every frame. This module
// gives weak systems a real way out and makes the default stop painting when
// nobody is looking:
//
//  · Simple (lite) mode — one switch in Settings → Appearance. No moving
//    stage, no blur, no grain, no decorative animation, native pointer,
//    flat opaque surfaces. Starts in Daylight and remembers the choice.
//  · Auto detection — `prefers-reduced-motion`, Save-Data, <=2 GB device
//    memory or <=2 logical cores turn Simple mode on until the user picks
//    either mode by hand.
//  · Idle pause — after a few quiet seconds the page pauses its decorative
//    ambient animations only (stage, auroras, breathing dots/badges); menus,
//    dialogs, toasts and page entrances must never freeze at opacity 0. Any
//    pointer/key/wheel/touch wakes it again. A hidden tab is
//    paused at once. Polling timers keep their own (slower) hidden-tab rules,
//    so new-mail notifications still arrive.
//
// Storage values: `cmail_lite` = '1' (forced on), '0' (forced off), or absent
// (auto). The functions are deliberately side-effect free until initPerf()
// runs, so tests can import them with a mock DOM/storage.

export const LITE_KEY = 'cmail_lite';
export const IDLE_MS = 8000;

const WAKE_EVENTS = ['pointerdown', 'pointermove', 'pointerenter', 'keydown', 'wheel', 'touchstart', 'scroll'];

function read(key) {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null; } catch { return null; }
}
function write(key, value) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(key, value); } catch { /* private mode */ }
}
function remove(key) {
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(key); } catch { /* private mode */ }
}
function root() {
  return typeof document !== 'undefined' ? document.documentElement : null;
}

// ---------- capability probes ----------
export function reducedMotion() {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch { return false; }
}

// Honest hints only: browsers expose these numbers loosely, so they are used
// to choose a sensible default, never to lock a mode. A user's own pick
// (cmail_lite = '1' / '0') always wins.
export function weakHint() {
  if (typeof navigator === 'undefined') return false;
  const n = navigator;
  if (n.connection?.saveData === true) return true;
  if (typeof n.deviceMemory === 'number' && n.deviceMemory > 0 && n.deviceMemory <= 2) return true;
  if (typeof n.hardwareConcurrency === 'number' && n.hardwareConcurrency > 0 && n.hardwareConcurrency <= 2) return true;
  return false;
}

export function autoLite() {
  return reducedMotion() || weakHint();
}

// 'on' | 'off' | 'auto'
export function litePreference() {
  const v = read(LITE_KEY);
  return v === '1' ? 'on' : v === '0' ? 'off' : 'auto';
}

export function isLite() {
  const pref = litePreference();
  return pref === 'on' || (pref === 'auto' && autoLite());
}

// ---------- applying the mode ----------
function setAmbient(mode) {
  const html = root();
  if (!html) return;
  if (html.dataset.ambient !== mode) html.dataset.ambient = mode;
}

function applyAttributes() {
  const html = root();
  if (!html) return;
  const lite = isLite();
  if (lite) html.dataset.lite = '1';
  else delete html.dataset.lite;

  if (lite) setAmbient('off');
  else if (reducedMotion() || (typeof document !== 'undefined' && document.hidden)) setAmbient('paused');
  // otherwise the wake/idle timer owns the ambient value
}

// setLite(on) — persist an explicit choice and apply it at once.
// `on` true → '1', false → '0'. Passing 'auto' returns to auto detection.
export function setLite(on) {
  if (on === 'auto') remove(LITE_KEY);
  else write(LITE_KEY, on ? '1' : '0');
  applyAttributes();
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('cmail:lite-changed', {
        detail: { lite: isLite(), preference: litePreference() },
      }));
    } catch { /* very old browser */ }
  }
  return isLite();
}

// ---------- idle + hidden pause ----------
let installed = false;
let idleTimer = 0;

export function initPerf() {
  applyAttributes();
  if (installed || typeof window === 'undefined' || typeof document === 'undefined') return;
  installed = true;

  const sleep = () => {
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = 0; }
    if (isLite()) { setAmbient('off'); return; }
    if (reducedMotion() || document.hidden) { setAmbient('paused'); return; }
    setAmbient('paused');
  };

  const wake = () => {
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = 0; }
    if (isLite()) { setAmbient('off'); return; }
    if (reducedMotion() || document.hidden) { setAmbient('paused'); return; }
    setAmbient('on');
    idleTimer = setTimeout(sleep, IDLE_MS);
  };

  for (const ev of WAKE_EVENTS) window.addEventListener(ev, wake, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sleep();
    else wake();
  });
  window.addEventListener('focus', wake);
  window.addEventListener('cmail:lite-changed', wake);

  // a system change to reduced-motion flips the automatic choice at once
  try {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    mq?.addEventListener?.('change', () => {
      const was = isLite();
      applyAttributes();
      if (isLite() !== was) {
        try {
          window.dispatchEvent(new CustomEvent('cmail:lite-changed', {
            detail: { lite: isLite(), preference: litePreference() },
          }));
        } catch { /* very old browser */ }
      }
      wake();
    });
  } catch { /* no media query support */ }

  wake();
}

// exposed for the test harness
export const __perfTest = { applyAttributes, setAmbient };
