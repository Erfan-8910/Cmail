// Cmail — the audio player (v3.3.1 — the island, built from zero).
// The field verdict on the last build was final: «the closed island takes
// the whole page and it is ugly — build it again». So this build starts at
// zero with one architecture rule that cannot lie: THE PILL IS THE CLOSED
// ISLAND. A content-sized capsule (disc, one line of title, the equalizer,
// its own close button) whose width is the width of its own text — it can
// never span the page, on no device, at no size. The expanded player is a
// SEPARATE card that hangs under the pill and does not exist until it is
// opened (display: none — not a half-collapsed grid, not a shrinking
// wrapper), so «closed» is physically nothing but the pill, on every
// browser. A click outside the island stands the card down; the pill tap
// toggles; the X on the pill retires the island entirely.
//
// The engineering that killed the old bugs (kept from the last build):
//  · seeking is commit-on-release with a live preview — the rail obeys the
//    finger instantly, the stream moves exactly once, on release;
//  · the paint loop is one requestAnimationFrame clock (not the 4 Hz
//    timeupdate drip), stopped the moment nothing needs painting;
//  · play/pause is one button whose two faces are CSS-crossfaded classes —
//    no display:none wars, the icon always matches the sound;
//  · object URLs are revoked the moment they stop being the current track;
//  · the media session (lock screen / hardware keys) is kept in step.
import { t } from './i18n.js';
import { h, clear, icon, vibrate, toast } from './ui.js';
import { download } from './dl.js';

let el = null;        // the island (pill + expanded face live inside it)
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
let expanded = false; // the card's open state (the pill is always itself)
let volBeforeMute = 1;
let cardT = null;     // the collapse animation's tail
let offOut = null;    // the outside-click collapse (pointer capture)

// the paint loop's own cached handles — one lookup at build time, never a
// querySelector per frame (the optimization round of v3.2.9)
let refFill = null, refKnob = null, refTcur = null, refTdur = null, refHair = null;

// ---------- helpers ----------
const fmt = (s) => {
  if (!Number.isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60), sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, '0')}`;
};
const titleOf = (x, i) => x?.title || `${t('playerTrack')} ${i + 1}`;

function ensureAudio() {
  if (audio) return audio;
  audio = new Audio();
  audio.preload = 'metadata';
  audio.volume = 1;
  // the paint loop only needs to run while there is sound to draw —
  // play/pause and the ended event open and close it
  audio.addEventListener('play', () => { startPaint(); paint(true); });
  audio.addEventListener('pause', () => { paint(true); });
  audio.addEventListener('ended', () => { next(1); });
  audio.addEventListener('waiting', () => el?.classList.add('is-buffer'));
  audio.addEventListener('playing', () => el?.classList.remove('is-buffer'));
  audio.addEventListener('stalled', () => el?.classList.remove('is-buffer'));
  audio.addEventListener('error', () => {
    el?.classList.remove('is-buffer');
    if (!audio?.src) return;
    errored = true;
    el?.classList.add('is-err');
    paint(true);
  });
  audio.addEventListener('loadedmetadata', () => paint(true));
  return audio;
}

function mediaSession() {
  if (!('mediaSession' in navigator) || !cur) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: cur.title || t('playerTitle'),
      artist: cur.subtitle || 'Cmail',
      album: 'Cmail',
    });
    navigator.mediaSession.setActionHandler('play', () => { audio.play().catch(() => {}); });
    navigator.mediaSession.setActionHandler('pause', () => audio.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => next(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => next(1));
    navigator.mediaSession.setActionHandler('seekbackward', () => { if (audio) audio.currentTime = Math.max(0, audio.currentTime - 10); });
    navigator.mediaSession.setActionHandler('seekforward', () => { if (audio) audio.currentTime = Math.min(audio.duration || 1e9, audio.currentTime + 10); });
    navigator.mediaSession.setActionHandler('seekto', (d) => {
      if (audio && d.seekTime != null && Number.isFinite(d.seekTime)) audio.currentTime = d.seekTime;
    });
  } catch { /* a browser without the actions keeps the sound anyway */ }
}

// ---------- the paint loop ----------
function startPaint() {
  if (rafId || !el) return;
  const tick = () => {
    rafId = 0;
    if (!el) return;
    paint(false);
    if (!audio?.paused || dragging || el.classList.contains('is-buffer')) rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}
function paint(forceRepaint) {
  if (!el || !audio) return;
  const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
  const ratio = dragging ? dragRatio : dur ? Math.min(1, audio.currentTime / dur) : 0;
  const fill = refFill ??= el.querySelector('.island__fill');
  const knob = refKnob ??= el.querySelector('.island__knob');
  if (fill) fill.style.width = `${(ratio * 100).toFixed(2)}%`;
  if (knob) knob.style.insetInlineStart = `${(ratio * 100).toFixed(2)}%`;
  const tEl = refTcur ??= el.querySelector('.island__tcur');
  const dEl = refTdur ??= el.querySelector('.island__tdur');
  if (tEl) tEl.textContent = fmt(dragging ? ratio * dur : audio.currentTime);
  if (dEl) dEl.textContent = fmt(dur);
  // the mini pill's own one-line progress hair
  const hair = refHair ??= el.querySelector('.island__hair i');
  if (hair) hair.style.width = `${(ratio * 100).toFixed(2)}%`;
  if (forceRepaint) {
    const playing = !!audio.src && !audio.paused && !audio.ended;
    el.classList.toggle('is-playing', playing);
    // the two faces of the play button crossfade through the class — no
    // inline style wars, the icon can never lie about the sound again
    el.querySelectorAll('[data-playface]').forEach((b) => b.classList.toggle('is-playing', playing));
    fillQueue();
  }
}

// ---------- playlist ----------
function next(step) {
  if (!list || list.length < 2) return;
  const n = (idx + step + list.length) % list.length;
  const item = list[n];
  playTrack({ ...item, list, index: n });
}

function fillQueue() {
  const q = el?.querySelector('.island__queue');
  if (!q || !list?.length) return;
  clear(q);
  list.forEach((item, i) => {
    const row = h('button', { class: `island__qrow ${i === idx ? 'is-cur' : ''}` },
      h('span', { class: 'island__qnum mono' }, String(i + 1)),
      h('span', { class: 'island__qname' }, titleOf(item, i)),
      i === idx ? h('span', { class: 'island__eq' }, h('i'), h('i'), h('i'), h('i')) : null);
    row.addEventListener('click', () => playTrack({ ...item, list, index: i }));
    q.append(row);
  });
}

// ---------- the seek rail (commit-on-release, pointer + keyboard) ----------
function wireRail(rail) {
  const ratioAt = (e) => {
    const r = rail.getBoundingClientRect();
    const x = (e.clientX - r.left) / Math.max(1, r.width);
    return Math.min(1, Math.max(0, document.documentElement.dir === 'rtl' ? 1 - x : x));
  };
  rail.addEventListener('pointerdown', (e) => {
    if (!audio || !audio.src) return;
    dragging = true;
    dragRatio = ratioAt(e);
    rail.setPointerCapture(e.pointerId);
    paint(false);
    startPaint();
  });
  rail.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dragRatio = ratioAt(e);
    paint(false);
  });
  const commit = (e) => {
    if (!dragging) return;
    dragging = false;
    const r = ratioAt(e);
    if (audio && Number.isFinite(audio.duration)) audio.currentTime = r * audio.duration;
    paint(false);
  };
  rail.addEventListener('pointerup', commit);
  rail.addEventListener('pointercancel', () => { dragging = false; paint(false); });
  // keyboard: the rail is a real slider
  rail.addEventListener('keydown', (e) => {
    if (!audio || !audio.src || !Number.isFinite(audio.duration)) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const step = (e.key === 'ArrowRight' ? 1 : -1) * (document.documentElement.dir === 'rtl' ? -5 : 5);
      audio.currentTime = Math.min(audio.duration, Math.max(0, audio.currentTime + step));
      paint(false);
    }
  });
}

// ---------- the island itself ----------
function build() {
  el = h('div', { class: 'island', id: 'audio-island' });
  refFill = refKnob = refTcur = refTdur = refHair = null;

  // — the pill: the WHOLE closed state. Its own close button rides on it,
  //   so retiring the island never demands opening the player first. —
  const mini = h('div', { class: 'island__mini' },
    h('button', { class: 'island__face', 'aria-label': t('playerTitle'), 'aria-expanded': 'false' },
      h('span', { class: 'island__disc', 'aria-hidden': 'true' }, icon('music')),
      h('span', { class: 'island__meta' },
        h('b', { class: 'island__title' }, ''),
        h('span', { class: 'island__sub' }, '')),
      h('span', { class: 'island__eq', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'))),
    h('button', { class: 'island__pillx', title: t('close'), 'aria-label': t('close') }, icon('x')),
    h('span', { class: 'island__hair', 'aria-hidden': 'true' }, h('i')));
  // the pill toggles: tap to open, tap again to stand the card down — but
  // the X on the pill belongs to itself and retires the whole island
  mini.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('.island__pillx')) return;
    setExpanded(!expanded);
  });
  mini.querySelector('.island__pillx')?.addEventListener('click', (e) => {
    e.stopPropagation();
    closePlayer();
  });
  mini.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    if (e.target instanceof Element && e.target.closest('.island__pillx')) return;
    e.preventDefault();
    setExpanded(!expanded);
  });

  // — the expanded face: everything one tap away —
  const rail = h('div', { class: 'island__rail', role: 'slider', 'aria-label': t('seek'), 'aria-valuemin': '0', 'aria-valuemax': '100', tabindex: '0' },
    h('span', { class: 'island__track' }),
    h('span', { class: 'island__fill' }),
    h('span', { class: 'island__knob' }));

  const playBtn = h('button', { class: 'island__play', 'aria-label': t('playPause'), 'data-playface': '1' },
    h('span', { class: 'island__playface island__playface--play' }, icon('play')),
    h('span', { class: 'island__playface island__playface--pause' }, icon('pause')));
  playBtn.addEventListener('click', () => togglePlay());

  const dlBtn = h('button', { class: 'island__dl', title: t('attDownload'), 'aria-label': t('attDownload') }, icon('download'));
  dlBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!cur?.dl) return;
    dlBtn.classList.add('is-busy');
    try { await download(cur.dl, { name: cur.title || t('playerTrack'), fallbackHref: cur.url }); }
    catch { toast(t('error'), 'err', 2200); }
    dlBtn.classList.remove('is-busy');
  });

  const closeBtn = h('button', { class: 'island__close', title: t('close'), 'aria-label': t('close') }, icon('x'));
  closeBtn.addEventListener('click', (e) => { e.stopPropagation(); closePlayer(); });

  const expandBtn = h('button', { class: 'island__chevron', title: t('playerCollapse'), 'aria-label': t('playerCollapse') }, icon('chevron'));
  expandBtn.addEventListener('click', (e) => { e.stopPropagation(); setExpanded(false); });

  const vol = h('input', { class: 'island__vol', type: 'range', min: '0', max: '1', step: '0.01', value: '1', 'aria-label': t('volume') });
  vol.addEventListener('input', () => {
    if (!audio) return;
    audio.volume = Number(vol.value);
    audio.muted = Number(vol.value) === 0;
    el?.querySelector('.island__mute')?.classList.toggle('is-muted', audio.muted);
  });
  const muteBtn = h('button', { class: 'island__mute', title: t('playerMute'), 'aria-label': t('playerMute') }, icon('volume2'));
  muteBtn.addEventListener('click', () => {
    if (!audio) return;
    if (audio.muted || audio.volume === 0) {
      audio.muted = false;
      audio.volume = volBeforeMute || 1;
      vol.value = String(audio.volume);
    } else {
      volBeforeMute = audio.volume || 1;
      audio.muted = true;
      vol.value = '0';
    }
    muteBtn.classList.toggle('is-muted', audio.muted);
    paint(true);
  });

  const speedBtn = h('button', { class: 'island__speed mono', title: t('playerSpeed') }, '1×');
  speedBtn.addEventListener('click', () => {
    speedIdx = (speedIdx + 1) % SPEEDS.length;
    if (audio) audio.playbackRate = SPEEDS[speedIdx];
    speedBtn.textContent = `${SPEEDS[speedIdx]}×`;
  });

  const queue = h('div', { class: 'island__queue' });

  // v3.2.9 — the letter's own papers, one quiet strip: whose letter this
  // sound rode in with, what it is called, when it landed. The owner asked
  // for the details to name the email whose content plays — here they are,
  // always on the expanded face, never a dead button to reach them.
  const mailInfo = h('div', { class: 'island__mailinfo', hidden: 'true' },
    h('div', { class: 'island__mirow' }, icon('mail'), h('span', { class: 'island__misubject' }, '')),
    h('div', { class: 'island__mirow' }, icon('user'), h('span', { class: 'island__mifrom' }, '')),
    h('div', { class: 'island__mirow' }, icon('clock'), h('span', { class: 'island__midate mono' }, '')));

  // v3.3.1 — the expanded face is a SEPARATE card that hangs under the
  // pill and does not exist until it is opened (display: none — no grid
  // rows to half-collapse, no wrapper to shrink). Closed is closed.
  const full = h('div', { class: 'island__full' },
    h('div', { class: 'island__head' },
      h('div', { class: 'island__who' },
        h('b', { class: 'island__title2' }, ''),
        h('span', { class: 'island__sub2' }, '')),
      h('div', { class: 'island__headacts' }, dlBtn, expandBtn, closeBtn)),
    h('div', { class: 'island__stage' },
      h('span', { class: 'island__disc2', 'aria-hidden': 'true' },
        icon('music'),
        h('span', { class: 'island__spin', 'aria-hidden': 'true' })),
      h('span', { class: 'island__errline', hidden: 'true' }, t('playerErr'))),
    h('div', { class: 'island__timerow mono' },
      h('span', { class: 'island__tcur' }, '0:00'),
      h('span', { class: 'island__tdur' }, '0:00')),
    rail,
    h('div', { class: 'island__keys' },
      h('button', { class: 'island__step', title: t('prevTrack'), 'aria-label': t('prevTrack'), onclick: () => next(-1) }, icon('step-back')),
      playBtn,
      h('button', { class: 'island__step', title: t('nextTrack'), 'aria-label': t('nextTrack'), onclick: () => next(1) }, icon('step-fwd')),
      h('span', { class: 'island__spring' }),
      muteBtn, vol, speedBtn),
    mailInfo,
    queue);

  el.append(mini, full);
  wireRail(rail);
  // Escape collapses first, a second press closes — polite exits
  el.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (expanded) setExpanded(false); else closePlayer();
  });
  document.body.append(el);
}

function setExpanded(v) {
  v = !!v;
  if (!el || expanded === v) return;
  expanded = v;
  // is-open flips the card's existence in the SAME tick — the closed
  // island is physically nothing but the pill, the very moment it closes
  el.classList.toggle('is-open', expanded);
  el.classList.remove('is-closing');
  clearTimeout(cardT);
  const face = el.querySelector('.island__face');
  if (face) face.setAttribute('aria-expanded', String(expanded));
  if (expanded) {
    fillQueue();
    paint(true);
    setTimeout(() => el?.querySelector('.island__rail')?.focus({ preventScroll: true }), 80);
    // a press anywhere the island is not — the card stands down
    offOut = (e) => {
      if (!el || !(e.target instanceof Element)) return;
      if (!el.contains(e.target)) setExpanded(false);
    };
    setTimeout(() => document.addEventListener('pointerdown', offOut, true), 0);
  } else {
    // one graceful breath out, then the card unmounts (is-open already
    // left synchronously, so the page belongs to the pill again at once)
    el.classList.add('is-closing');
    cardT = setTimeout(() => { el?.classList.remove('is-closing'); }, 230);
    if (offOut) { document.removeEventListener('pointerdown', offOut, true); offOut = null; }
  }
}

function togglePlay() {
  const a = ensureAudio();
  if (!a.src) return;
  vibrate(6);
  if (a.paused) a.play().catch(() => {}); else a.pause();
}

// ---------- the public door ----------
export function isOpen() { return !!el; }
export const isExpanded = () => !!el && expanded;

export function closePlayer() {
  // every object URL dies with the island — no leak lives past a close
  if (audio?.src?.startsWith('blob:')) { try { URL.revokeObjectURL(audio.src); } catch { /* */ } }
  try { audio?.pause(); } catch { /* */ }
  if (audio) { audio.removeAttribute('src'); try { audio.load(); } catch { /* */ } }
  if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = null; } catch { /* */ } }
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  if (cardT) { clearTimeout(cardT); cardT = null; }
  if (offOut) { document.removeEventListener('pointerdown', offOut, true); offOut = null; }
  if (el) { el.remove(); el = null; }
  cur = null;
  list = null;
  idx = -1;
  dragging = false;
  expanded = false;
  errored = false;
}

export function playTrack(opts) {
  const a = ensureAudio();
  const url = opts?.url ?? '';
  if (!url) return;
  const sameTrack = cur?.url === url;
  const prevUrl = cur?.url ?? '';
  cur = {
    url,
    dl: opts?.dl ?? '',
    title: opts?.title ?? '',
    subtitle: opts?.subtitle ?? '',
  };
  list = Array.isArray(opts?.list) && opts.list.length ? opts.list : (list && sameTrack ? list : null);
  idx = Number.isInteger(opts?.index) ? opts.index : (list ? list.findIndex((x) => x.url === url) : -1);
  errored = false;

  if (!el) build();
  el.classList.remove('is-err');
  el.querySelector('.island__errline')?.setAttribute('hidden', 'true');

  // v3.2.9 — the letter's papers land with the track: subject, sender and
  // the landing time, each on its own quiet line. No letter facts (a
  // studio preview, a vault sound) — the strip stays away honestly.
  const mi = el.querySelector('.island__mailinfo');
  const m = opts?.mail ?? null;
  if (mi) {
    const hasMail = !!(m && (m.subject || m.from || m.date));
    mi.hidden = !hasMail;
    if (hasMail) {
      const sEl = mi.querySelector('.island__misubject');
      const fEl = mi.querySelector('.island__mifrom');
      const dEl = mi.querySelector('.island__midate');
      if (sEl) sEl.textContent = m.subject || t('notifNoSubject');
      if (fEl) fEl.textContent = m.from || '';
      if (dEl) dEl.textContent = m.date
        ? new Date(m.date).toLocaleString(document.documentElement.lang === 'fa' ? 'fa-IR' : 'en-GB')
        : '';
    }
  }

  // the names land on both faces at once
  for (const sel of ['.island__title', '.island__title2']) {
    const n = el.querySelector(sel);
    if (n) n.textContent = cur.title || t('playerTrack');
  }
  for (const sel of ['.island__sub', '.island__sub2']) {
    const n = el.querySelector(sel);
    if (n) n.textContent = cur.subtitle || '';
  }

  if (!sameTrack) {
    // one URL out, the next in — the old blob never lingers
    if (prevUrl?.startsWith('blob:') && prevUrl !== url) { try { URL.revokeObjectURL(prevUrl); } catch { /* */ } }
    a.pause();
    a.src = url;
    a.currentTime = 0;
    a.playbackRate = SPEEDS[speedIdx];
    const p = a.play();
    if (p?.catch) p.catch(() => { /* autoplay refused — the island waits for the tap */ });
  } else {
    a.playbackRate = SPEEDS[speedIdx];
    paint(true);
  }
  el.classList.add('is-in');
  mediaSession();
  paint(true);
  startPaint();
}

// kept so older callers keep their import — the island names its own state
export function notifyTrackEnded() { next(1); }
