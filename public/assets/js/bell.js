// Cmail — the admin bell (v3.3.4 — a counter that keeps its own word).
// A little glass bell at the top of the page, for the owner's eyes only.
// The worker records the moments that matter (a letter landed, a temp
// inbox was swept away, retention let old mail go, the disk hit its
// ceiling); the bell wears the count of the ones the admin has not taken
// in yet — per row (0018): one line can be marked read, one line can
// leave, the whole feed can be cleared, all without touching the others.
// A mail row walks to THAT letter in THAT mailbox — the reader switches
// accounts by itself when the letter lives elsewhere.
//
// v3.3.4 — the field called the whole bell broken; the audit found:
//  · the first live SSE event after boot was swallowed when Chrome
//    notifications were off (the baseline set `toldIds` only inside
//    `tellChrome`, which returned early when notifications were disabled);
//    the baseline now always initialises from the first poll, independent
//    of the notification switch, and an event that beats the first poll is
//    kept and merged instead of lost;
//  · a stale poll snapshot could overwrite an SSE arrival and drop the
//    badge/row until the next tick; snapshots now merge live arrivals that
//    the older response did not include, so numbers never step backwards;
//  · the panel survived navigation (it was not registered as an overlay and
//    `route()` never closed it) and a resize (phone browser chrome moving)
//    dismissed it; navigation now retires it through registerOverlayCloser
//    and resize repositions it instead of closing it;
//  · every action swallowed errors and showed no pending state; actions are
//    optimistic now, roll back on failure and say so with a toast; the panel
//    has loading, offline and empty states;
//  · each row carried two paddings (74px tall for a 46px row) and 28px tool
//    buttons; the duplicate CSS is overridden and the targets are 36–40px.

import { api, state, errText } from './api.js';
import { t, lang } from './i18n.js';
import { h, clear, icon, timeAgo, vibrate, toast, registerOverlayCloser } from './ui.js';
import { notifyEnabled, notifyEvent } from './notify.js';

const KIND_ICON = { mail_in: 'mail', temp_expired: 'clock', retention: 'trash', storage: 'database' };

let pollT = null;        // the 20 s safety-net heartbeat
let es = null;           // the live wire (EventSource)
let esWanted = false;    // startStream asked for a live wire
let esRetryT = null;     // our own backoff when EventSource lands in CLOSED
let esTries = 0;
let data = null;         // the last merged /api/admin/bell payload
let panelEl = null;      // the open panel
let offDoc = null;       // the outside-click closer
let unregCloser = null;  // navigation closer registration
let panelPlace = null;   // current placement function
let panelResize = null;  // current resize/visualViewport handler
let panelKey = null;     // current Escape handler
let fetching = false;    // one request at a time
let loading = false;     // first/pending fetch (panel shows its loading state)
let loadError = '';      // last fetch/action message (panel shows offline strip)
let knownIds = null;     // ids the current snapshot/stream has already met (null = boot baseline)
let earlyEvents = [];    // live events that arrived before the first snapshot
let acting = false;      // one management action at a time
let visHooked = false;

function isAdmin() { return !!state.user && state.user.role === 'admin'; }

function normalizeEvent(ev) {
  if (!ev || !ev.id) return null;
  if (typeof ev.data === 'string') {
    try { ev.data = JSON.parse(ev.data); } catch { ev.data = {}; }
  }
  ev.seen = !!ev.seen;
  return ev;
}

function remember(id) {
  if (!knownIds) knownIds = new Set();
  knownIds.add(id);
  if (knownIds.size > 300) knownIds = new Set([...knownIds].slice(-150));
}

// ---------- the button (a fresh one each shell render; the state survives) ----------
export function bellButton() {
  const b = h('button', {
    class: 'icon-btn bell-btn', id: 'bell-btn',
    title: t('bellTitle'), 'aria-label': t('bellTitle'),
  }, icon('bell'));
  const badge = h('span', { class: 'bell-badge', style: { display: 'none' } }, '');
  b.append(badge);
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (panelEl) { closePanel(); return; }
    vibrate(6);
    openPanel(b);
  });
  paint(b);
  startPolling();
  return b;
}

export function stopBell() {
  esWanted = false;
  if (esRetryT) { clearTimeout(esRetryT); esRetryT = null; }
  if (pollT) { clearInterval(pollT); pollT = null; }
  if (es) { try { es.close(); } catch { /* */ } es = null; }
  esTries = 0;
  closePanel();
  data = null;
  knownIds = null;
  earlyEvents = [];
  loadError = '';
  loading = false;
  fetching = false;
  acting = false;
}

function startPolling() {
  if (pollT) return;
  pollT = setInterval(refreshBell, 20_000);
  esWanted = true;
  ensureStream(); // v3.3.0 — the second-by-second wire alongside the poll
  // v3.3.4 — a buried tab leans on the SSE wire; the 20 s poll no longer
  // wakes it, and the moment it returns to view the poll catches up
  if (!visHooked && typeof document !== 'undefined') {
    visHooked = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      refreshBell();
      if (esWanted && !es) ensureStream();
    });
    window.addEventListener('online', () => {
      if (!esWanted) return;
      resetStream();
      refreshBell();
    });
  }
  refreshBell();
}

// ---------- v3.3.0 — the live wire ----------
// One Server-Sent-Events line carries every new bell event the moment the
// worker writes it. EventSource reconnects on its own with Last-Event-ID;
// our own backoff only takes over when the browser gives up (CLOSED), so a
// refused/expired handshake cannot turn into a tight retry loop.
function resetStream() {
  if (es) { try { es.close(); } catch { /* */ } es = null; }
}

function ensureStream() {
  if (!esWanted || es || typeof window === 'undefined' || !window.EventSource) return;
  try {
    es = new EventSource('/api/admin/stream');
  } catch { es = null; scheduleStreamRetry(); return; }
  const cur = es;
  cur.onopen = () => {
    if (es !== cur) return;
    esTries = 0;
    if (esRetryT) { clearTimeout(esRetryT); esRetryT = null; }
    // reconnect catch-up: anything missed while the wire was down arrives
    // through the safety-net poll (throttled while hidden)
    refreshBell();
  };
  cur.onmessage = (m) => {
    if (es !== cur) return;
    try { ingestEvent(JSON.parse(m.data ?? '{}')); } catch { /* a broken line is not news */ }
  };
  cur.onerror = () => {
    if (es !== cur) return;
    // CONNECTING means the browser is retrying by itself; CLOSED means it
    // gave up (bad status / unsupported stream) and needs our backoff.
    if (cur.readyState === 2) {
      resetStream();
      scheduleStreamRetry();
    }
  };
}

function scheduleStreamRetry() {
  if (!esWanted || esRetryT) return;
  const wait = Math.min(30_000, 1500 * Math.pow(2, Math.min(esTries++, 4)));
  esRetryT = setTimeout(() => { esRetryT = null; ensureStream(); }, wait);
}

// one event walked in through the wire (the poll takes the snapshot path).
// The baseline (knownIds === null) is the first poll regardless of Chrome's
// notification switch — an event that arrives before that poll is kept and
// merged by the snapshot, never dropped.
function ingestEvent(raw) {
  const ev = normalizeEvent(raw);
  if (!ev?.id) return;
  if (knownIds === null) {
    if (!earlyEvents.some((x) => x.id === ev.id)) earlyEvents.push(ev);
    return;
  }
  if (knownIds.has(ev.id)) return;
  remember(ev.id);
  if (!data) {
    // no snapshot yet — keep it for the first merge
    if (!earlyEvents.some((x) => x.id === ev.id)) earlyEvents.push(ev);
    return;
  }
  ev._live = true;
  // the known-id guard: an event the snapshot already counted is never added twice
  const known = (data.events ?? []).some((x) => x.id === ev.id);
  data.events = [ev, ...(data.events ?? []).filter((x) => x.id !== ev.id)].slice(0, 30);
  if (!ev.seen && !known) data.unseen = (data.unseen ?? 0) + 1;
  loadError = '';
  paintAll();
  if (!ev.seen && notifyEnabled()) {
    const d = describeEvent(ev);
    if (d.jump) notifyEvent({ title: d.title, body: d.sub, url: d.jump, tag: `cmail-bell-${ev.id}` });
  }
}

// merge the poll snapshot with events the live wire already delivered while
// the request was in flight: an older snapshot must never drop a row or make
// the badge step backwards until the next tick
function applySnapshot(r) {
  const snapshot = (r.events ?? []).map(normalizeEvent).filter(Boolean);
  const snapIds = new Set(snapshot.map((e) => e.id));
  const first = knownIds === null;
  const knownBefore = new Set(knownIds ?? []);
  const extras = first
    ? earlyEvents.filter((e) => !snapIds.has(e.id))
    : (data?.events ?? []).filter((e) => e._live && !snapIds.has(e.id));
  const unseenBase = typeof r.unseen === 'number' ? r.unseen : 0;
  const unseen = Math.max(0, unseenBase + extras.filter((e) => !e.seen).length);
  const merged = [...extras, ...snapshot]
    .sort((a, b) => (b.at ?? 0) - (a.at ?? 0))
    .slice(0, 30);

  if (first) {
    knownIds = new Set(snapshot.map((e) => e.id));
    for (const e of earlyEvents) knownIds.add(e.id);
    earlyEvents = [];
  } else {
    for (const e of snapshot) knownIds.add(e.id);
    if (knownIds.size > 300) knownIds = new Set([...knownIds].slice(-150));
    // poll path notifications: only events this client has never met and that
    // are not older than the baseline; the first snapshot is history, not news
    if (notifyEnabled()) {
      let said = 0;
      for (const e of snapshot) {
        if (e.seen || knownBefore.has(e.id)) continue;
        if (said >= 4) break;
        const d = describeEvent(e);
        if (!d.jump) continue;
        said++;
        notifyEvent({ title: d.title, body: d.sub, url: d.jump, tag: `cmail-bell-${e.id}` });
      }
    }
  }
  data = { ...r, events: merged, unseen };
  loadError = '';
}

async function refreshBell() {
  if (!isAdmin()) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  if (fetching) return;
  fetching = true;
  loading = true;
  try {
    const r = await api.get('/api/admin/bell');
    if (!pollT || !isAdmin()) return; // stopped while in flight (logout)
    applySnapshot(r);
  } catch (e) {
    if (pollT && isAdmin()) loadError = errText(e) || t('bellOffline');
  } finally {
    fetching = false;
    loading = false;
    paintAll();
  }
}

function paint(btn) {
  if (!btn?.isConnected) return;
  const n = data?.unseen ?? 0;
  const badge = btn.querySelector('.bell-badge');
  if (!badge) return;
  badge.textContent = n > 9 ? '9+' : String(n);
  badge.style.display = n > 0 ? '' : 'none';
  btn.classList.toggle('has-news', n > 0);
  const label = n > 0 ? `${t('bellTitle')} (${n})` : t('bellTitle');
  btn.title = label;
  btn.setAttribute('aria-label', label);
}

function paintAll() {
  paint(document.getElementById('bell-btn'));
  if (panelEl?.isConnected) {
    const gauges = panelEl.querySelector('.bell-panel__gauges');
    if (gauges) fillGauges(gauges);
    fillRows();
    syncBusy();
  }
}

// ---------- the panel ----------
function openPanel(btn) {
  closePanel();
  panelEl = h('div', { class: 'bell-panel', role: 'dialog', 'aria-label': t('bellTitle') });

  const head = h('div', { class: 'bell-panel__head' },
    h('b', {}, t('bellTitle')),
    h('span', { class: 'bell-panel__tools' },
      h('button', { class: 'btn btn--sm btn--ghost', title: t('bellMarkSeen'), onclick: markSeen, dataset: { act: 'seen' } }, icon('check'), t('bellMarkSeen')),
      h('button', { class: 'btn btn--sm btn--ghost bell-panel__clear', title: t('bellClearAll'), onclick: clearAll, dataset: { act: 'clear' } }, icon('trash'), t('bellClearAll'))));
  panelEl.append(head);

  const gauges = h('div', { class: 'bell-panel__gauges' });
  panelEl.append(gauges);

  const list = h('div', { class: 'bell-panel__list', 'aria-live': 'polite' });
  panelEl.append(list);
  fillGauges(gauges);
  fillRows();
  syncBusy();

  document.body.append(panelEl);
  unregCloser = registerOverlayCloser(closePanel);

  // under the bell, clamped to the viewport — the same manners the account
  // switcher follows. A resize (phone browser chrome, keyboard) repositions
  // the panel instead of dismissing it.
  const place = () => {
    if (!panelEl?.isConnected) return;
    const r = btn.getBoundingClientRect();
    const mw = panelEl.offsetWidth, mh = panelEl.offsetHeight;
    const bar = document.querySelector('.pillbar');
    const minTop = Math.max(10, bar ? (parseFloat(getComputedStyle(bar).top) || 10) : 10);
    const top = Math.min(r.bottom + 10, window.innerHeight - mh - 10);
    panelEl.style.top = `${Math.max(minTop, top)}px`;
    if (document.documentElement.dir === 'rtl') {
      panelEl.style.left = `${Math.max(9, Math.min(r.left, window.innerWidth - mw - 9))}px`;
      panelEl.style.right = 'auto';
    } else {
      panelEl.style.right = `${Math.max(9, Math.min(window.innerWidth - r.right, window.innerWidth - mw - 9))}px`;
      panelEl.style.left = 'auto';
    }
  };
  panelPlace = place;
  place();
  const onResize = () => {
    if (!panelPlace) return;
    requestAnimationFrame(() => { if (panelPlace) panelPlace(); });
  };
  panelResize = onResize;
  window.addEventListener('resize', onResize, { passive: true });
  window.visualViewport?.addEventListener('resize', onResize, { passive: true });

  const off = (e) => {
    if (!panelEl) return;
    if (!panelEl.contains(e.target) && e.target !== btn && !btn.contains(e.target)) closePanel();
  };
  offDoc = off;
  setTimeout(() => { if (offDoc === off) document.addEventListener('click', off); }, 0);
  const onKey = (e) => { if (e.key === 'Escape') closePanel(); };
  panelKey = onKey;
  document.addEventListener('keydown', onKey);
}

function closePanel() {
  if (!panelEl) return;
  const dead = panelEl;
  panelEl = null;
  dead.remove();
  if (offDoc) { document.removeEventListener('click', offDoc); offDoc = null; }
  if (unregCloser) { unregCloser(); unregCloser = null; }
  if (panelResize) {
    window.removeEventListener('resize', panelResize);
    window.visualViewport?.removeEventListener('resize', panelResize);
    panelResize = null;
  }
  if (panelKey) { document.removeEventListener('keydown', panelKey); panelKey = null; }
  panelPlace = null;
}

function syncBusy() {
  if (!panelEl) return;
  panelEl.classList.toggle('is-busy', acting);
  for (const b of panelEl.querySelectorAll('.bell-panel__head .btn, .bell-row__tool')) {
    if (acting) b.setAttribute('disabled', '');
    else b.removeAttribute('disabled');
  }
}

// everything before NOW counts as seen — the badge rests
async function markSeen() {
  if (acting) return;
  vibrate(6);
  acting = true;
  const prev = data ? { unseen: data.unseen, events: data.events.map((e) => ({ ...e })) } : null;
  // paint now: the tap answers before the network does
  if (data) {
    data.unseen = 0;
    for (const e of data.events ?? []) e.seen = true;
  }
  paintAll();
  try {
    await api.post('/api/admin/bell/seen');
    loadError = '';
  } catch (e) {
    if (prev && data) { data.unseen = prev.unseen; data.events = prev.events; }
    toast(t('bellActionFailed'), 'err');
  } finally {
    acting = false;
    paintAll();
  }
}

// the whole feed leaves — a fresh page for a fresh mind
async function clearAll() {
  if (acting) return;
  vibrate(8);
  acting = true;
  const prev = data ? { unseen: data.unseen, events: data.events.map((e) => ({ ...e })) } : null;
  if (data) { data.unseen = 0; data.events = []; }
  paintAll();
  try {
    await api.del('/api/admin/bell');
    loadError = '';
  } catch (e) {
    if (prev && data) { data.unseen = prev.unseen; data.events = prev.events; }
    toast(t('bellActionFailed'), 'err');
  } finally {
    acting = false;
    paintAll();
  }
}

// one row is taken in
async function markOne(id) {
  if (acting) return;
  vibrate(5);
  acting = true;
  const row = (data?.events ?? []).find((e) => e.id === id);
  const prevUnseen = data?.unseen ?? 0;
  if (data && row) {
    row.seen = true;
    data.unseen = Math.max(0, (data.unseen ?? 1) - 1);
  }
  paintAll();
  try {
    const r = await api.post(`/api/admin/bell/${encodeURIComponent(id)}/seen`);
    if (data && typeof r?.unseen === 'number') data.unseen = r.unseen;
    loadError = '';
  } catch (e) {
    if (data && row) { row.seen = false; data.unseen = prevUnseen; }
    toast(t('bellActionFailed'), 'err');
  } finally {
    acting = false;
    paintAll();
  }
}

// one row leaves the log
async function removeOne(id) {
  if (acting) return;
  vibrate(8);
  acting = true;
  const prevUnseen = data?.unseen ?? 0;
  const idx = (data?.events ?? []).findIndex((e) => e.id === id);
  const removed = idx >= 0 ? data.events[idx] : null;
  if (data && removed) {
    data.events = data.events.filter((e) => e.id !== id);
    if (!removed.seen) data.unseen = Math.max(0, (data.unseen ?? 1) - 1);
  }
  paintAll();
  try {
    const r = await api.del(`/api/admin/bell/${encodeURIComponent(id)}`);
    if (data && typeof r?.unseen === 'number') data.unseen = r.unseen;
    loadError = '';
  } catch (e) {
    if (data && removed) {
      const list = [...(data.events ?? [])];
      list.splice(Math.max(0, Math.min(idx, list.length)), 0, removed);
      data.events = list.slice(0, 30);
      data.unseen = prevUnseen;
    }
    toast(t('bellActionFailed'), 'err');
  } finally {
    acting = false;
    paintAll();
  }
}

function fillGauges(gauges) {
  clear(gauges);
  if (!data) return;
  const st = data.storage ?? null;
  const cron = data.cron ?? null;
  const mail = data.mail ?? null;
  const line = (icn, label, value, cls = '') => h('div', { class: `bell-gauge ${cls}` },
    h('span', { class: 'bell-gauge__icn' }, icon(icn)),
    h('span', { class: 'bell-gauge__t' }, label),
    h('span', { class: 'bell-gauge__v mono' }, value));

  if (st) {
    const pct = `${st.pct}%`;
    gauges.append(line('database', t('bellStorage'), `${st.used_mb} / ${st.quota_mb} MB · ${pct}`,
      st.full ? 'is-full' : st.low ? 'is-low' : ''));
  }
  gauges.append(line('refresh', t('bellCron'), cron?.last_run ? timeAgo(cron.last_run, t) : t('bellNever')));
  gauges.append(line('inbox', t('bellLastMail'), mail?.last_at ? timeAgo(mail.last_at, t) : t('bellNever')));
}

function fillRows() {
  if (!panelEl) return;
  const list = panelEl.querySelector('.bell-panel__list');
  if (!list) return;
  // live arrivals rebuild the rows; keep the reader's scroll position
  const keep = list.scrollTop;
  clear(list);

  // first fetch still running — show the shape instead of a false "empty"
  if (!data) {
    if (loading || fetching) {
      for (let i = 0; i < 3; i++) {
        list.append(h('div', { class: 'bell-row bell-row--skel', 'aria-hidden': 'true' },
          h('span', { class: 'skel bell-row__icn' }),
          h('span', { class: 'bell-row__body' },
            h('span', { class: 'skel', style: { width: `${[52, 64, 44][i]}%`, height: '11px' } }),
            h('span', { class: 'skel', style: { width: `${[80, 66, 74][i]}%`, height: '9px' } }))));
      }
      return;
    }
    list.append(h('div', { class: 'bell-panel__state' },
      icon('info'),
      h('span', {}, loadError || t('bellOffline')),
      h('button', { class: 'btn btn--sm btn--ghost', onclick: () => refreshBell() }, icon('refresh'), t('retry'))));
    return;
  }

  if (loadError) {
    list.append(h('div', { class: 'bell-panel__offline' },
      icon('info'),
      h('span', {}, t('bellOffline')),
      h('button', { class: 'btn btn--sm btn--ghost', onclick: () => refreshBell() }, icon('refresh'), t('retry'))));
  }

  const events = data.events ?? [];
  if (!events.length) {
    list.append(h('div', { class: 'bell-panel__empty' }, icon('bell'), h('span', {}, t('bellEmpty'))));
    list.scrollTop = keep;
    return;
  }
  for (const ev of events) list.append(bellRow(ev));
  list.scrollTop = keep;
}

// one description shared by the panel row AND the Chrome notification —
// the bell never says two different things about the same moment
function describeEvent(ev) {
  const d = ev.data ?? {};
  let title = '';
  let sub = '';
  let jump = '';
  switch (ev.kind) {
    case 'mail_in': {
      title = t('evMailIn');
      const who = d.name || d.from || '';
      sub = `${who} — ${d.subject ?? ''} · ${d.addr ?? ''}`.trim();
      jump = d.id ? `#/mail/m/${d.id}` : '#/mail';
      break;
    }
    case 'temp_expired': {
      title = t('evTempExpired');
      const boxes = Array.isArray(d.boxes) ? d.boxes.join(lang === 'fa' ? '، ' : lang === 'zh' ? '、' : ', ') : '';
      sub = `${d.n ?? 0} · ${boxes}`.trim();
      jump = '#/addresses';
      break;
    }
    case 'retention': {
      title = t('evRetention');
      sub = `${d.n ?? 0}`;
      jump = '#/settings/general';
      break;
    }
    case 'storage': {
      const full = d.type === 'full';
      title = full ? t('evStorageFull') : t('evStorageCleanup');
      sub = full
        ? `${d.pct ?? ''}%`
        : `${Math.round((d.freed ?? 0) / 1048576 * 10) / 10} MB · ${d.deleted ?? 0}`;
      jump = '#/settings/general';
      break;
    }
    default:
      title = ev.kind;
      sub = '';
      jump = '';
  }
  return { title, sub, jump };
}

function bellRow(ev) {
  const d = ev.data ?? {};
  const { title, sub, jump } = describeEvent(ev);
  const row = h('div', { class: `bell-row ${ev.seen ? 'is-seen' : 'is-new'} ${ev.kind === 'storage' && d.type === 'full' ? 'is-warn' : ''}` });
  const main = h('button', {
    class: 'bell-row__main', title: jump ? t('bellOpen') : '',
  },
    h('span', { class: 'bell-row__icn' }, icon(KIND_ICON[ev.kind] ?? 'info')),
    h('span', { class: 'bell-row__body' },
      h('span', { class: 'bell-row__t' }, title),
      sub ? h('span', { class: 'bell-row__s' }, sub) : ''),
    h('span', { class: 'bell-row__at mono' }, timeAgo(ev.at, t)));
  // v3.3.5 — opening a reported item takes that row in: the badge drops and
  // the panel row turns seen at once (optimistic, rolled back on failure),
  // then the page walks to the letter. The reader marks the letter read on
  // its own GET; the bell no longer keeps shouting about a mail already read.
  if (jump) main.addEventListener('click', () => { markOne(ev.id); closePanel(); location.hash = jump; });
  else main.addEventListener('click', () => closePanel());
  row.append(main);
  // the row's own management pair — the finer hand, one line at a time
  const tools = h('span', { class: 'bell-row__tools' });
  if (!ev.seen) {
    tools.append(h('button', {
      class: 'bell-row__tool', title: t('bellRowSeen'), 'aria-label': t('bellRowSeen'),
      onclick: (e) => { e.stopPropagation(); markOne(ev.id); },
    }, icon('check')));
  }
  tools.append(h('button', {
    class: 'bell-row__tool bell-row__tool--del', title: t('bellRowDelete'), 'aria-label': t('bellRowDelete'),
    onclick: (e) => { e.stopPropagation(); removeOne(ev.id); },
  }, icon('trash')));
  row.append(tools);
  return row;
}
