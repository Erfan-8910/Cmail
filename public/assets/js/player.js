// Cmail — the audio player (v3.2.6 rebuild).
// The Climind-W window, told in Cmail's glass: the bar now DESCENDS from the
// top edge with a spring, rides under the pill bar, and breathes an aurora
// while the music plays. Tapping its body (not its keys) unfolds the full
// player window — a big artwork disc that spins with the sound, a thumb-wide
// seek rail with a glowing comet knob, the queue of the letter's audios, and
// every control one tap away. Seeking is commit-on-release with a live
// preview: the rail answers the finger instantly while the stream itself
// moves once, on the release — no stutter, no re-decode storm. The paint
// loop is a requestAnimationFrame clock, not the 4 Hz timeupdate drip, so
// the fill glides. One player for the whole panel: switching letters hands
// the bar a new track in place, browsing while a song plays never stops it,
// and the lock screen / hardware keys speak Media Session.
import { t, lang } from './i18n.js';
import { h, icon, vibrate, toast } from './ui.js';
import { download } from './dl.js';

let el = null;        // the docked bar (hangs from the top edge)
let sheet = null;     // the expanded window (built lazily, torn down on collapse)
let audio = null;     // the element doing the work
let cur = null;       // { url, dl, title, subtitle }
let list = null;      // the letter's audio playlist (null → single track)
let idx = -1;         // index inside the playlist
let speedIdx = 1;
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
let rafId = 0;        // the paint loop
let dragging = false; // a seek drag holds the rail — paint obeys the finger
let dragRatio = 0;    // the previewed position while the finger is down
let errored = false;  // one honest error line per track
// v3.2.8 — the sound's own light: an analyser rides the element and the
// expanded window paints the spectrum live. Plus the loop key (off · all ·
// one) and a volume/speed that survive the session — the little memories a
// real player keeps.
let audioCtx = null;  // the visualizer's engine (one per element lifetime)
let analyser = null;  // the spectrum source
let srcNode = null;   // the element → analyser bridge
let visRaf = 0;       // the spectrum's paint loop (expanded window only)
let repeatMode = 0;   // 0 = off · 1 = all · 2 = one
try { const r0 = parseInt(localStorage.getItem('cmail_repeat') ?? '0', 10); if (r0 === 1 || r0 === 2) repeatMode = r0; } catch { /* fresh guest */ }
try { const s0 = parseFloat(localStorage.getItem('cmail_rate') ?? ''); if (SPEEDS.includes(s0)) speedIdx = SPEEDS.indexOf(s0); } catch { /* */ }

// the spectrum: 48 bars, the accent color reads itself from the mood
const BARS = 48;
let vizCanvas = null;
let vizCtx2d = null;
function vizAccent() { return getComputedStyle(document.documentElement).getPropertyValue('--acc') || '#7fd1a8'; }

function teardownAudioGraph() {
  cancelAnimationFrame(visRaf); visRaf = 0;
  try { srcNode?.disconnect(); } catch { /* already gone */ }
  try { analyser?.disconnect(); } catch { /* already gone */ }
  srcNode = null; analyser = null; vizCanvas = null; vizCtx2d = null;
  try { audioCtx?.close(); } catch { /* already closed */ }
  audioCtx = null;
}

// the element → analyser bridge. Attached lazily on the first `playing`
// event, and only when REAL user activation stands behind the sound: a
// context without activation is born suspended and would swallow the
// element's voice into a dead graph — the song must never stall because
// of the decoration. A real tap always carries activation, so every
// honest play wires the spectrum; synthetic or gesture-less plays just
// keep the CSS equalizer.
function wireVisualizer() {
  try {
    if (!audio || analyser) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!navigator.userActivation?.hasBeenActive) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state !== 'running') { audioCtx.resume().catch(() => { }); return; }
    srcNode = audioCtx.createMediaElementSource(audio);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;
    srcNode.connect(analyser);
    analyser.connect(audioCtx.destination);
    if (sheet?.isConnected && !visRaf) startSpectrum();
  } catch { analyser = null; } // a hostile engine — the CSS equalizer still dances
}

// Persian digits for the timer, the way the rest of the panel speaks
const faNums = (s) => lang === 'fa' ? String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]) : String(s);
const clock = (sec) => {
  if (!Number.isFinite(sec)) return faNums('0:00');
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return faNums(`${m}:${String(s).padStart(2, '0')}`);
};

function fmtName(name) {
  return String(name ?? '').replace(/\.[a-z0-9]{1,5}$/i, '');
}

export function isOpen() { return !!el; }
export const isExpanded = () => !!sheet;

export function closePlayer() {
  cancelAnimationFrame(rafId); rafId = 0;
  try { audio?.pause(); } catch { /* already gone */ }
  audio?.remove(); audio = null;
  teardownAudioGraph();
  const deadBar = el, deadSheet = sheet;
  el = null; sheet = null; cur = null; list = null; idx = -1;
  deadSheet?.classList.remove('is-in');
  deadBar?.classList.remove('is-in');
  setTimeout(() => { deadSheet?.remove(); deadBar?.remove(); }, 340);
  window.removeEventListener('keydown', escClose, true);
  window.removeEventListener('keydown', keyPlay, true);
  document.body.classList.remove('has-player');
  try {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
    }
  } catch { /* session unsupported */ }
}

// Esc: the window folds first, the bar only dies on the second press
function escClose(e) {
  if (e.key !== 'Escape') return;
  e.stopPropagation();
  if (sheet) collapseSheet();
  else closePlayer();
}

// Space toggles · ←/→ scrub — only when the player is on stage and the
// user is not typing somewhere else (a focused button answers Space natively,
// so the handler steps aside there too — no double toggles)
function keyPlay(e) {
  if (!el || !audio) return;
  const tgt = e.target;
  if (tgt && (tgt.closest?.('input, textarea, select, [contenteditable], button, a, [role=slider]') || tgt.closest?.('.modal-back, .cmdk-back'))) return;
  if (e.key === ' ') { e.preventDefault(); audio.paused ? audio.play().catch(() => {}) : audio.pause(); vibrate(5); }
  else if (e.key === 'ArrowLeft' && !e.altKey && !e.metaKey && !e.ctrlKey) { e.preventDefault(); nudge(-5); }
  else if (e.key === 'ArrowRight' && !e.altKey && !e.metaKey && !e.ctrlKey) { e.preventDefault(); nudge(5); }
}
const nudge = (d) => {
  if (!audio) return;
  audio.currentTime = Math.min(audio.duration || 0, Math.max(0, audio.currentTime + d));
  paintAll();
};

// playTrack({ url, dl, title, subtitle, list, index, autoPlay })
export function playTrack(opts) {
  vibrate(6);
  const track = {
    url: opts.url,
    dl: opts.dl ?? (opts.url || '').replace('disp=inline', 'disp=attach'),
    title: opts.title ?? '',
    subtitle: opts.subtitle ?? '',
  };
  const sameBar = !!el && !!audio;
  const sameTrack = sameBar && cur?.url === track.url;

  if (sameTrack) {
    // the seat is already this song — the bar itself is the toggle
    audio.paused ? audio.play().catch(() => {}) : audio.pause();
    syncState();
    return;
  }

  // the old bar must be torn down BEFORE any new state is written —
  // the fresh build paints its title, counter and steps from them
  if (!sameBar) closePlayer();

  cur = track;
  list = Array.isArray(opts.list) && opts.list.length ? opts.list : null;
  idx = Number.isInteger(opts.index) ? Math.max(0, opts.index ?? 0) : (list ? list.findIndex((x) => x.url === track.url) : -1);
  if (idx < 0 && list) idx = 0;

  if (!sameBar) {
    audio = new Audio();
    audio.preload = 'metadata';
    audio.src = track.url;   // the fresh bar carries its own source
    errored = false;
    build(track);
  } else {
    // a new track takes the old one's seat in place — the bar never blinks
    errored = false;
    try { audio.pause(); } catch { /* */ }
    audio.src = track.url;
    audio.load();
    paintTrack();
  }

  // the memories: volume and speed survive the session (v3.2.8)
  try {
    const v0 = parseFloat(localStorage.getItem('cmail_vol') ?? '');
    if (Number.isFinite(v0) && v0 >= 0 && v0 <= 1) { audio.volume = v0; audio.muted = v0 === 0; }
  } catch { /* */ }
  audio.playbackRate = SPEEDS[speedIdx];

  const wantsPlay = opts.autoPlay !== false;
  if (wantsPlay) audio.play().catch(() => { /* the tap on the bar starts it */ });
  syncState();
  setMediaSession();
  document.body.classList.add('has-player');
}

function cycleSpeed() {
  speedIdx = (speedIdx + 1) % SPEEDS.length;
  if (audio) audio.playbackRate = SPEEDS[speedIdx];
  try { localStorage.setItem('cmail_rate', String(SPEEDS[speedIdx])); } catch { /* private mode */ }
  const s = faNums(`${SPEEDS[speedIdx]}×`);
  const bs = el?.querySelector('.cmplayer__speed');
  if (bs) bs.textContent = s;
  const xs = sheet?.querySelector('.cmx__speed');
  if (xs) xs.textContent = s;
  vibrate(4);
}

// the loop key: off → all → one. The glyph stays; the state lives in the
// classes (a dot for all, a “۱” for one) and in the ended-handler.
function cycleRepeat() {
  repeatMode = (repeatMode + 1) % 3;
  try { localStorage.setItem('cmail_repeat', String(repeatMode)); } catch { /* private mode */ }
  paintRepeat();
  vibrate(4);
}
function paintRepeat() {
  for (const root of [el, sheet]) {
    const b = root?.querySelector?.('.cmplayer__rep, .cmx__rep');
    if (!b) continue;
    b.classList.toggle('is-on', repeatMode === 1);
    b.classList.toggle('is-one', repeatMode === 2);
  }
}

// ---------- Media Session: lock screen + hardware keys ----------
function setMediaSession() {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: fmtName(cur?.title ?? ''),
      artist: cur?.subtitle ?? '',
      album: 'Cmail',
    });
    navigator.mediaSession.setActionHandler('play', () => { audio?.play().catch(() => {}); });
    navigator.mediaSession.setActionHandler('pause', () => { audio?.pause(); });
    navigator.mediaSession.setActionHandler('previoustrack', () => { if (list && list.length > 1) stepTrack(-1); });
    navigator.mediaSession.setActionHandler('nexttrack', () => { if (list && list.length > 1) stepTrack(1); });
    navigator.mediaSession.setActionHandler('seekbackward', (d) => nudge(-(d.seekOffset || 10)));
    navigator.mediaSession.setActionHandler('seekforward', (d) => nudge(d.seekOffset || 10));
    navigator.mediaSession.setActionHandler('seekto', (d) => { if (audio && d.seekTime != null && d.fastSeek !== true) audio.currentTime = d.seekTime; });
    navigator.mediaSession.playbackState = audio?.paused ? 'paused' : 'playing';
  } catch { /* a handler the platform does not know — fine */ }
}

// walk the playlist — direction ±1; every sound the letter brought
function stepTrack(dir) {
  if (!list || !audio) return;
  const next = (idx + dir + list.length) % list.length;
  playIndex(next);
}

function playIndex(next) {
  if (!list || !audio || !el) return;
  const t2 = list[next];
  if (!t2?.url) return;
  idx = next;
  cur = { url: t2.url, dl: t2.dl ?? t2.url.replace('disp=inline', 'disp=attach'), title: t2.title ?? '', subtitle: cur?.subtitle ?? '' };
  errored = false;
  try { audio.pause(); } catch { /* */ }
  audio.src = t2.url;
  audio.load();
  paintTrack();
  audio.play().catch(() => { /* the user can tap play */ });
  vibrate(4);
  setMediaSession();
}

// ---------- the seek rail factory: one gesture model, every rail ----------
// commit-on-release: the finger drags a PREVIEW (fill + clock answer at once),
// the stream itself jumps once on the release — the lagless scrub the
// big players ship, and the old per-move currentTime storm never builds.
function wireRail(rail, fill, knob, timeEl, remainEl) {
  const paintPreview = () => {
    const d = Number.isFinite(audio?.duration) ? audio.duration : 0;
    const r = dragging ? dragRatio : (d > 0 ? Math.min(1, (audio.currentTime || 0) / d) : 0);
    fill.style.width = `${r * 100}%`;
    if (knob) knob.style.insetInlineStart = `${r * 100}%`;
    if (timeEl) timeEl.textContent = clock(r * d);
    if (remainEl) remainEl.textContent = d > 0 ? `-${clock(Math.max(0, d - r * d))}` : `-${clock(0)}`;
  };
  // v3.2.6 — RTL owns the rail direction now: the fill grows from the right
  // edge in Persian, so the ratio mirrors too (v3.2.5 measured from the
  // physical left and dragged the song backwards in RTL). Asked lazily —
  // the rail may still be detached when the wiring runs.
  const isRtl = () => getComputedStyle(rail).direction === 'rtl';
  const ratioAt = (clientX) => {
    const r = rail.getBoundingClientRect();
    const raw = Math.min(1, Math.max(0, (clientX - r.left) / Math.max(1, r.width)));
    return isRtl() ? 1 - raw : raw;
  };
  rail.addEventListener('pointerdown', (e) => {
    if (!audio || !Number.isFinite(audio.duration)) return;
    try { rail.setPointerCapture?.(e.pointerId); } catch { /* synthetic or vanished pointer — the window listeners below answer anyway */ }
    dragging = true;
    dragRatio = ratioAt(e.clientX);
    paintPreview();
    const move = (ev) => { dragRatio = ratioAt(ev.clientX); paintPreview(); };
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (!dragging) return;
      dragging = false;
      try { audio.currentTime = (ratioAt(ev.clientX)) * audio.duration; } catch { /* a dead stream */ }
      paintAll();
      vibrate(3);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });
  rail.addEventListener('keydown', (e) => {
    if (!audio) return;
    if (e.key === 'ArrowRight') { nudge(5); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { nudge(-5); e.preventDefault(); }
  });
  rail._paint = paintPreview;
  return paintPreview;
}

// ---------- the docked bar (descends from the top edge) ----------
function build(track) {
  el = h('div', { class: 'cmplayer', role: 'region', 'aria-label': t('playerTitle') });
  document.body.append(el);

  // --- left: the breathing play key (the two glyphs swap with the state) ---
  const playBtn = h('button', { class: 'cmplayer__play', 'aria-label': t('playerPlay') }, icon('play'), icon('pause'));
  playBtn.addEventListener('click', () => {
    if (!audio) return;
    audio.paused ? audio.play().catch(() => {}) : audio.pause();
    vibrate(5);
    syncState();
  });

  // --- the dancing equalizer (Climind-W presence, only while it plays) ---
  const eq = h('span', { class: 'cmplayer__eq', 'aria-hidden': 'true' },
    h('i', {}, ''), h('i', {}, ''), h('i', {}, ''), h('i', {}, ''));

  // --- title block + counter; the BAR BODY is the expand key ---
  const title = h('div', { class: 'cmplayer__t' },
    h('b', {}, fmtName(track.title)),
    h('span', { class: 'cmplayer__sub' }, track.subtitle || ''));
  const counter = h('span', { class: 'cmplayer__count mono', style: { display: 'none' } }, '');

  // --- the seek: a wave rail with the comet knob ---
  const rail = h('div', { class: 'cmplayer__rail', role: 'slider', 'aria-label': t('playerSeek'), tabindex: '0', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' },
    h('span', { class: 'cmplayer__wave' }, ''));
  const fill = h('span', { class: 'cmplayer__fill' }, '');
  const knob = h('span', { class: 'cmplayer__knob' }, '');
  rail.append(fill, knob);
  const timeEl = h('span', { class: 'cmplayer__time mono' }, clock(0));
  wireRail(rail, fill, knob, timeEl, null);

  // --- playlist steps (visible only when the letter carried more than one sound) ---
  const prevBtn = h('button', { class: 'cmplayer__step', title: t('playerPrev'), 'aria-label': t('playerPrev'), style: { display: 'none' } }, icon('chevron'));
  const nextBtn = h('button', { class: 'cmplayer__step cmplayer__step--next', title: t('playerNext'), 'aria-label': t('playerNext'), style: { display: 'none' } }, icon('chevron', 'rot-180'));
  prevBtn.addEventListener('click', () => stepTrack(-1));
  nextBtn.addEventListener('click', () => stepTrack(1));

  // --- volume: the honest slider (folds away on narrow phones) ---
  const vol = h('input', { class: 'cmplayer__vol', type: 'range', min: '0', max: '1', step: '0.01', value: '1', title: t('playerVolume'), 'aria-label': t('playerVolume') });
  vol.addEventListener('input', () => {
    if (audio) { audio.volume = +vol.value; audio.muted = +vol.value === 0; }
    try { localStorage.setItem('cmail_vol', vol.value); } catch { /* private mode */ }
    vol.classList.toggle('is-mute', +vol.value === 0);
  });

  // --- speed cycling (both faces move together) ---
  const speedBtn = h('button', { class: 'cmplayer__speed mono', title: t('playerSpeed'), 'aria-label': t('playerSpeed') }, faNums(`${SPEEDS[speedIdx]}×`));
  speedBtn.addEventListener('click', () => cycleSpeed());

  // --- download: the honest pipeline (never a useless file again) ---
  const dlBtn = h('button', { class: 'icon-btn cmplayer__dl', title: t('playerDownload'), 'aria-label': t('playerDownload') }, icon('download'));
  dlBtn.addEventListener('click', () => download(cur?.dl ?? cur?.url ?? '', { name: cur?.title ?? 'audio', fallbackHref: cur?.dl ?? cur?.url }));

  // --- the loop key (v3.2.8): off · all · one ---
  const repBtn = h('button', { class: 'icon-btn cmplayer__rep', title: t('playerRepeat'), 'aria-label': t('playerRepeat') }, icon('repeat'));
  repBtn.addEventListener('click', () => cycleRepeat());

  // --- expand: the window unfolds (the whole bar body is a key too) ---
  const expandBtn = h('button', { class: 'icon-btn cmplayer__expand', title: t('playerExpand'), 'aria-label': t('playerExpand') }, icon('expandUp'));
  expandBtn.addEventListener('click', () => expandSheet());

  // --- close ---
  const closeBtn = h('button', { class: 'icon-btn', title: t('close'), 'aria-label': t('close'), onclick: () => { closePlayer(); } }, icon('x'));

  // the identity block opens the window — the keys answer themselves
  const opener = h('button', { class: 'cmplayer__opener', 'aria-label': t('playerExpand'), title: t('playerExpand') }, eq, title, counter);
  opener.addEventListener('click', () => expandSheet());

  el.append(playBtn, opener, rail, timeEl, prevBtn, nextBtn, vol, speedBtn, repBtn, dlBtn, expandBtn, closeBtn);
  requestAnimationFrame(() => el.classList.add('is-in'));
  window.addEventListener('keydown', escClose, true);
  window.addEventListener('keydown', keyPlay, true);
  // the spectrum attaches itself the first time the sound truly flows —
  // never before (a suspended context would swallow the element's voice)
  audio.addEventListener('playing', wireVisualizer, { passive: true });
  audio.addEventListener('play', wireVisualizer, { passive: true });
  audio.playbackRate = SPEEDS[speedIdx];

  const events = ['timeupdate', 'loadedmetadata', 'durationchange', 'progress'];
  for (const ev of events) audio.addEventListener(ev, () => paintAll());
  for (const ev of ['play', 'pause', 'playing', 'waiting', 'canplay']) audio.addEventListener(ev, syncState);
  // a song that ends hands the stage to the next one — the playlist walks
  // itself; the loop key (all/one) decides when the walk comes home
  audio.addEventListener('ended', () => {
    syncState(); paintAll();
    if (repeatMode === 2) {
      try { audio.currentTime = 0; audio.play().catch(() => { }); } catch { /* */ }
      return;
    }
    if (repeatMode === 1) {
      if (list && list.length > 1) stepTrack(1);
      else { try { audio.currentTime = 0; audio.play().catch(() => { }); } catch { /* */ } }
      return;
    }
    if (list && list.length > 1) stepTrack(1);
  });
  // a dead stream never stays mute and mysterious: the bar names the failure
  audio.addEventListener('error', () => {
    if (el?.isConnected) paintAll();
    if (!errored && el?.isConnected) { errored = true; toast(t('playerError'), 'err', 3200); }
  });

  paintTrack();
  startLoop();
}

// ---------- the expanded window (the Climind-W full player) ----------
function expandSheet() {
  if (sheet || !el || !audio) return;
  vibrate(6);
  buildSheet();
  requestAnimationFrame(() => {
    sheet?.classList.add('is-in');
    sheet?.querySelector('.cmx')?.classList.add('is-in');
  });
}

function collapseSheet() {
  if (!sheet) return;
  const dead = sheet;
  sheet = null;
  cancelAnimationFrame(visRaf); visRaf = 0;   // the spectrum sleeps with the window
  vizCanvas = null; vizCtx2d = null;
  dead.classList.remove('is-in');
  el?.classList.remove('is-behind');
  setTimeout(() => dead.remove(), 340);
}

function buildSheet() {
  const many = !!list && list.length > 1;

  // the live spectrum (v3.2.8): a thin canvas behind the disc — the sound
  // paints its own light, in the mood's accent, only while the window stands
  vizCanvas = h('canvas', { class: 'cmx__viz', 'aria-hidden': 'true' });

  // the artwork disc: a gradient vinyl that spins while the sound flows
  const disc = h('div', { class: 'cmx__disc', 'aria-hidden': 'true' },
    h('span', { class: 'cmx__groove' }, ''),
    h('span', { class: 'cmx__hole' }, icon('music')));

  const title = h('b', { class: 'cmx__title' }, fmtName(cur?.title ?? ''));
  const sub = h('span', { class: 'cmx__sub' }, cur?.subtitle || t('playerTitle'));

  const rail = h('div', { class: 'cmplayer__rail cmx__rail', role: 'slider', 'aria-label': t('playerSeek'), tabindex: '0' },
    h('span', { class: 'cmplayer__wave' }, ''));
  const fill = h('span', { class: 'cmplayer__fill' }, '');
  const knob = h('span', { class: 'cmplayer__knob' }, '');
  rail.append(fill, knob);
  const timeEl = h('span', { class: 'cmx__clock mono' }, clock(0));
  const remainEl = h('span', { class: 'cmx__remain mono' }, `-${clock(0)}`);
  wireRail(rail, fill, knob, timeEl, remainEl);

  const prevBtn = h('button', { class: 'cmx__step', title: t('playerPrev'), 'aria-label': t('playerPrev'), style: { display: many ? '' : 'none' } }, icon('chevron'));
  const nextBtn = h('button', { class: 'cmx__step', title: t('playerNext'), 'aria-label': t('playerNext'), style: { display: many ? '' : 'none' } }, icon('chevron', 'rot-180'));
  prevBtn.addEventListener('click', () => stepTrack(-1));
  nextBtn.addEventListener('click', () => stepTrack(1));

  const playBtn = h('button', { class: 'cmx__play', 'aria-label': t('playerPlay') }, icon('play'), icon('pause'));
  playBtn.addEventListener('click', () => {
    if (!audio) return;
    audio.paused ? audio.play().catch(() => {}) : audio.pause();
    vibrate(5);
    syncState();
  });

  // the secondary row: volume · speed · loop · download · collapse
  const vol = h('input', { class: 'cmx__vol', type: 'range', min: '0', max: '1', step: '0.01', value: String(audio.volume ?? 1), title: t('playerVolume'), 'aria-label': t('playerVolume') });
  vol.addEventListener('input', () => {
    if (audio) { audio.volume = +vol.value; audio.muted = +vol.value === 0; }
    try { localStorage.setItem('cmail_vol', vol.value); } catch { /* private mode */ }
    vol.classList.toggle('is-mute', +vol.value === 0);
    el?.querySelector('.cmplayer__vol')?.classList.toggle('is-mute', +vol.value === 0);
  });
  const speedBtn = h('button', { class: 'cmx__speed mono', title: t('playerSpeed'), 'aria-label': t('playerSpeed') }, faNums(`${SPEEDS[speedIdx]}×`));
  speedBtn.addEventListener('click', () => cycleSpeed());
  const repBtn = h('button', { class: 'icon-btn cmx__rep', title: t('playerRepeat'), 'aria-label': t('playerRepeat') }, icon('repeat'));
  repBtn.addEventListener('click', () => cycleRepeat());
  const dlBtn = h('button', { class: 'icon-btn', title: t('playerDownload'), 'aria-label': t('playerDownload') }, icon('download'));
  dlBtn.addEventListener('click', () => download(cur?.dl ?? cur?.url ?? '', { name: cur?.title ?? 'audio', fallbackHref: cur?.dl ?? cur?.url }));
  const collapseBtn = h('button', { class: 'icon-btn', title: t('playerCollapse'), 'aria-label': t('playerCollapse') }, icon('chevron'));
  collapseBtn.addEventListener('click', collapseSheet);

  // the queue: every sound this letter carried, the playing one lit
  const queueWrap = h('div', { class: 'cmx__queue', style: { display: many ? '' : 'none' } },
    h('div', { class: 'cmx__qhead' }, h('b', {}, t('playerQueue'))));
  const qList = h('div', { class: 'cmx__qlist' });
  if (many) {
    list.forEach((t2, i) => {
      const row = h('button', { class: `cmx__qrow ${i === idx ? 'is-now' : ''}` },
        h('span', { class: 'cmx__qnum mono' }, faNums(String(i + 1))),
        h('span', { class: 'cmx__qname' }, fmtName(t2.title)),
        h('span', { class: 'cmx__qeq', 'aria-hidden': 'true' }, h('i', '', ''), h('i', '', ''), h('i', '', '')));
      row.addEventListener('click', () => playIndex(i));
      qList.append(row);
    });
  }
  queueWrap.append(qList);

  const card = h('div', { class: 'cmx glass', role: 'dialog', 'aria-modal': 'false', 'aria-label': t('playerTitle') },
    collapseBtn,
    vizCanvas,
    disc, title, sub,
    h('div', { class: 'cmx__railrow' }, timeEl, rail, remainEl),
    h('div', { class: 'cmx__ctrls' }, prevBtn, playBtn, nextBtn),
    h('div', { class: 'cmx__tools' }, vol, speedBtn, repBtn, dlBtn),
    queueWrap);

  const back = h('div', { class: 'cmx-back', onclick: collapseSheet });
  sheet = h('div', { class: 'cmx-stage' }, back, card);
  document.body.append(sheet);
  el?.classList.add('is-behind');
  vizCtx2d = vizCanvas.getContext('2d');
  paintRepeat();
  startSpectrum();
  syncState();
}

// ---------- the spectrum — the sound paints its own light ----------
// 48 bars off the analyser, mirrored from the bottom edge of the canvas,
// tinted with the mood's accent. The queue's “now” row rides the same data
// so even the tiny equalizer stops pretending.
function startSpectrum() {
  cancelAnimationFrame(visRaf);
  if (!analyser || !vizCanvas) return;
  const bins = new Uint8Array(analyser.frequencyBinCount);
  const step = () => {
    visRaf = requestAnimationFrame(step);
    if (!analyser || !vizCanvas?.isConnected) { cancelAnimationFrame(visRaf); visRaf = 0; return; }
    try { analyser.getByteFrequencyData(bins); } catch { return; }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(vizCanvas.clientWidth * dpr) || 300;
    const ch = Math.round(vizCanvas.clientHeight * dpr) || 80;
    if (vizCanvas.width !== cw || vizCanvas.height !== ch) { vizCanvas.width = cw; vizCanvas.height = ch; }
    const c = vizCtx2d;
    if (!c) return;
    c.clearRect(0, 0, cw, ch);
    const acc = vizAccent().trim() || '#7fd1a8';
    const bw = cw / BARS;
    for (let i = 0; i < BARS; i++) {
      const v = bins[Math.min(bins.length - 1, Math.floor((i / BARS) * bins.length * 0.72))] / 255;
      const bh = Math.max(2 * dpr, v * ch * 0.92);
      c.globalAlpha = 0.22 + v * 0.62;
      c.fillStyle = acc;
      c.fillRect(i * bw + bw * 0.2, ch - bh, bw * 0.6, bh);
    }
    c.globalAlpha = 1;
    // the now-row's three bars breathe with the real data
    const now = sheet?.querySelector('.cmx__qrow.is-now');
    if (now) {
      const bars = now.querySelectorAll('.cmx__qeq i');
      const picks = [bins[6] ?? 0, bins[13] ?? 0, bins[22] ?? 0];
      bars.forEach((b, i) => { b.style.transform = `scaleY(${Math.max(0.18, (picks[i] ?? 0) / 220)})`; });
    }
  };
  visRaf = requestAnimationFrame(step);
}

// ---------- state mirrors ----------
function syncState() {
  if (!audio) return;
  const playing = !audio.paused && !audio.ended;
  const buffering = playing && audio.readyState < 3;
  for (const root of [el, sheet]) {
    if (!root?.isConnected) continue;
    root.classList.toggle('is-playing', playing);
    root.classList.toggle('is-buffer', buffering);
  }
  try {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
  } catch { /* session unsupported */ }
}

// track-dependent chrome: titles, download, counter, steps, queue highlight
function paintTrack() {
  const name = fmtName(cur?.title ?? '');
  const many = !!list && list.length > 1;
  const ot = el?.querySelector('.cmplayer__t b');
  if (ot) { ot.textContent = name; ot.classList.toggle('is-long', name.length > 30); }
  const counter = el?.querySelector('.cmplayer__count');
  if (counter) {
    counter.style.display = many ? '' : 'none';
    if (many) counter.textContent = `${faNums(String(idx + 1))}/${faNums(String(list.length))}`;
  }
  const prevBtn = el?.querySelector('.cmplayer__step');
  const nextBtn = el?.querySelector('.cmplayer__step--next');
  if (prevBtn && nextBtn) prevBtn.style.display = nextBtn.style.display = many ? '' : 'none';
  fillReset();
  if (sheet?.isConnected) {
    sheet.querySelector('.cmx__title').textContent = name;
    sheet.querySelector('.cmx__sub').textContent = cur?.subtitle || t('playerTitle');
    const rows = [...sheet.querySelectorAll('.cmx__qrow')];
    rows.forEach((r, i) => r.classList.toggle('is-now', i === idx));
    const now = sheet.querySelector('.cmx__qrow.is-now');
    now?.scrollIntoView({ block: 'nearest' });
  }
}

function fillReset() {
  for (const root of [el, sheet]) {
    if (!root?.isConnected) continue;
    const fill = root.querySelector('.cmplayer__fill');
    if (fill) fill.style.width = '0%';
    const knob = root.querySelector('.cmplayer__knob');
    if (knob) knob.style.insetInlineStart = '0%';
    const timeEl = root.querySelector('.cmplayer__time, .cmx__clock');
    if (timeEl) timeEl.textContent = clock(0);
    const remainEl = root.querySelector('.cmx__remain');
    if (remainEl) remainEl.textContent = `-${clock(0)}`;
  }
}

// ---------- the rAF paint loop — the fill glides, the drip never stutters ----------
function startLoop() {
  cancelAnimationFrame(rafId);
  const step = () => {
    rafId = requestAnimationFrame(step);
    if (!audio || (!el?.isConnected && !sheet?.isConnected)) { cancelAnimationFrame(rafId); rafId = 0; return; }
    paintAll();
  };
  rafId = requestAnimationFrame(step);
}

let lastStateSync = 0;
function paintAll() {
  if (!audio) return;
  // the state mirrors ride the same clock — a window built inside a
  // buffering micro-moment catches up within one beat instead of waiting
  // for the next play/pause event that may never come
  const n = Date.now();
  if (n - lastStateSync > 320) { lastStateSync = n; syncState(); }
  const d = Number.isFinite(audio.duration) ? audio.duration : 0;
  const r = dragging ? dragRatio : (d > 0 ? Math.min(1, (audio.currentTime || 0) / d) : 0);
  // buffered ranges → a soft trail behind the fill
  let bufEnd = 0;
  try { for (let i = 0; i < audio.buffered.length; i++) { if (audio.buffered.start(i) <= (audio.currentTime || 0) + 0.5) bufEnd = Math.max(bufEnd, audio.buffered.end(i)); } } catch { /* no ranges yet */ }
  const bufPct = d > 0 ? Math.min(100, (bufEnd / d) * 100) : 0;
  for (const root of [el, sheet]) {
    if (!root?.isConnected) continue;
    const fill = root.querySelector('.cmplayer__fill');
    if (fill) fill.style.width = `${r * 100}%`;
    const knob = root.querySelector('.cmplayer__knob');
    if (knob) knob.style.insetInlineStart = `${r * 100}%`;
    const wave = root.querySelector('.cmplayer__wave');
    if (wave) wave.style.setProperty('--buf', `${bufPct}%`);
    const railEl = root.querySelector('.cmplayer__rail');
    if (railEl) railEl.setAttribute('aria-valuenow', String(Math.round(r * 100)));
    if (!dragging) {
      const timeEl = root.querySelector('.cmplayer__time, .cmx__clock');
      if (timeEl) timeEl.textContent = clock(audio.currentTime);
      const remainEl = root.querySelector('.cmx__remain');
      if (remainEl) remainEl.textContent = d > 0 ? `-${clock(Math.max(0, d - audio.currentTime))}` : `-${clock(0)}`;
    }
  }
}
