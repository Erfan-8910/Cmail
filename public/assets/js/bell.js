// Cmail — the admin bell (v3.3.1 — a counter that keeps its own word).
// A little glass bell at the top of the page, for the owner's eyes only.
// The worker records the moments that matter (a letter landed, a temp
// inbox was swept away, retention let old mail go, the disk hit its
// ceiling); the bell wears the count of the ones the admin has not taken
// in yet — per row now (0018): one line can be marked read, one line can
// leave, the whole feed can be cleared, all without touching the others.
// A mail row walks to THAT letter in THAT mailbox — the reader switches
// accounts by itself when the letter lives elsewhere.
// v3.2.9 — the bell no longer keeps its moments to itself: every NEW
// unseen event walks straight into Chrome's own notifications too (the
// owner's rule: «whatever reaches the system notifications reaches the
// user as well»). One poll every 20 s while an admin session lives —
// buried tab included; that is the whole point of a notification.
// v3.3.1 — the field called the counter «confused, saying nonsense» and
// the audit agreed: the live wire could deliver an event the 20-second
// poll had already counted, and the badge climbed a second time (then the
// next poll pulled it back down — up, down, up: nonsense). The feed now
// counts an event ONLY when the current snapshot has never seen its id,
// the stream's payload is forgiven for arriving as an older worker's raw
// string, and `seen` is normalized to a real boolean before any decision.

import { api, state } from './api.js';
import { t } from './i18n.js';
import { h, clear, icon, timeAgo, vibrate } from './ui.js';
import { notifyEnabled, notifyEvent } from './notify.js';

const KIND_ICON = { mail_in: 'mail', temp_expired: 'clock', retention: 'trash', storage: 'database' };

let pollT = null;        // the 20 s heartbeat
let es = null;           // v3.3.0 — the live wire (EventSource)
let data = null;         // the last /api/admin/bell payload
let panelEl = null;      // the open panel
let offDoc = null;       // the outside-click closer
let fetching = false;    // one request at a time
let toldIds = null;      // the ids Chrome already said out loud (null = boot baseline)
let lastTold = 0;        // the newest event time Chrome said, order-safe

function isAdmin() { return !!state.user && state.user.role === 'admin'; }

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
  if (pollT) { clearInterval(pollT); pollT = null; }
  if (es) { try { es.close(); } catch { /* */ } es = null; }
  closePanel();
  data = null;
}

let visHooked = false;
function startPolling() {
  if (pollT) return;
  pollT = setInterval(refreshBell, 20_000);
  startStream(); // v3.3.0 — the second-by-second wire alongside the poll
  // v3.3.4 — a buried tab leans on the SSE wire; the 20 s poll no longer
  // wakes it, and the moment it returns to view the poll catches up
  if (!visHooked && typeof document !== 'undefined') {
    visHooked = true;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshBell(); });
  }
  refreshBell();
}

// ---------- v3.3.0 — the live wire ----------
// One Server-Sent-Events line carries every new bell event the moment the
// worker writes it. Timers on a buried tab are throttled to one tick a
// minute — or one an hour — and that latency was the quiet killer of «the
// notification must rise the instant it happens». A network push is not a
// timer: it fires with the tab buried exactly as it does in front. The
// 20-second poll stays as the safety net for a stream that cannot live
// (an old proxy, a refused upgrade); the two paths share one dedupe table,
// so no moment is ever said twice.
function startStream() {
  if (es || typeof window === 'undefined' || !window.EventSource) return;
  try {
    es = new EventSource('/api/admin/stream');
  } catch { es = null; return; }
  es.onmessage = (m) => {
    try { ingestEvent(JSON.parse(m.data ?? '{}')); } catch { /* a broken line is not news */ }
  };
  es.onerror = () => { /* EventSource reconnects itself; the poll covers the gap */ };
}

// one event walked in through the wire (or the poll — the same door).
// v3.3.1 — the badge only ever counts a moment the current snapshot has
// never met: the wire's three-second look into the database can lose the
// race against the 20-second poll, and a moment both of them saw must be
// ONE moment, not two (that double count, corrected twenty seconds later,
// was exactly the «nonsense numbers» the field reported).
function ingestEvent(ev) {
  if (!ev?.id) return;
  // an older worker's line arrives with the papers as a raw string and
  // `seen` as a bare number — forgive both before any decision is made
  if (typeof ev.data === 'string') {
    try { ev.data = JSON.parse(ev.data); } catch { ev.data = {}; }
  }
  ev.seen = !!ev.seen;
  if (toldIds === null) {
    // the stream opened before the first poll: everything it says here is
    // backlog, the same baseline rule the poll follows
    toldIds = new Set([ev.id]);
    lastTold = Math.max(lastTold, ev.at ?? 0);
    return;
  }
  if (toldIds.has(ev.id) || (ev.at ?? 0) < lastTold) return;
  toldIds.add(ev.id);
  if (toldIds.size > 300) toldIds = new Set([...toldIds].slice(-150));
  lastTold = Math.max(lastTold, ev.at ?? 0);
  // the feed grows one row (newest first), the badge climbs, the panel paints
  if (data) {
    const known = (data.events ?? []).some((x) => x.id === ev.id);
    data.events = [ev, ...(data.events ?? []).filter((x) => x.id !== ev.id)].slice(0, 30);
    if (!ev.seen && !known) data.unseen = (data.unseen ?? 0) + 1;
    paintAll();
  }
  const d = describeEvent(ev);
  if (!d.jump) return;
  notifyEvent({ title: d.title, body: d.sub, url: d.jump, tag: `cmail-bell-${ev.id}` });
}

async function refreshBell() {
  if (!isAdmin()) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  if (fetching) return;
  fetching = true;
  try {
    data = await api.get('/api/admin/bell');
    paint(document.getElementById('bell-btn'));
    if (panelEl?.isConnected) fillRows();
    tellChrome();
  } catch { /* offline — the badge keeps yesterday's count */ }
  fetching = false;
}

// v3.2.9 — the bell speaks twice: every unseen event this poll has never
// told Chrome about goes out as a real system notification, with the same
// title, the same one-line story and the same jump the panel row uses.
// The first fetch after boot is the baseline (a backlog is history, not
// news); after that every fresh moment speaks, at most four at once so a
// busy minute never becomes a wall of bubbles.
// v3.3.0 — the field is `at` (the payload's own name; the old code read
// `created_at`, a key the payload never carried, so the order guard
// compared against NaN and never guarded). The dedupe table also wears a
// ceiling now, so a session that lives for weeks cannot hoard ids forever.
function tellChrome() {
  if (!notifyEnabled() || !data?.events?.length) return;
  const events = data.events;
  if (toldIds === null) {
    toldIds = new Set(events.map((e) => e.id));
    if (toldIds.size > 300) toldIds = new Set(events.slice(0, 150).map((e) => e.id));
    lastTold = events[0]?.at ?? 0;
    return;
  }
  let said = 0;
  for (const ev of events) {
    if (ev.seen || toldIds.has(ev.id) || (ev.at ?? 0) < lastTold) continue;
    if (said >= 4) break;
    const d = describeEvent(ev);
    toldIds.add(ev.id);
    if (!d.jump) continue;
    said++;
    notifyEvent({
      title: d.title,
      body: d.sub,
      url: d.jump,
      tag: `cmail-bell-${ev.id}`,
    });
  }
  if (events[0]?.at) lastTold = Math.max(lastTold, events[0].at);
}

function paint(btn) {
  if (!btn?.isConnected) return;
  const n = data?.unseen ?? 0;
  const badge = btn.querySelector('.bell-badge');
  if (!badge) return;
  badge.textContent = n > 9 ? '9+' : String(n);
  badge.style.display = n > 0 ? '' : 'none';
  btn.classList.toggle('has-news', n > 0);
}

function paintAll() {
  paint(document.getElementById('bell-btn'));
  if (panelEl?.isConnected) fillRows();
}

// ---------- the panel ----------
function openPanel(btn) {
  closePanel();
  panelEl = h('div', { class: 'bell-panel', role: 'dialog', 'aria-label': t('bellTitle') });

  // v3.2.9 — the head now carries the whole management kit: mark everything
  // read, clear the whole feed. The rows carry their own pair (one read, one
  // delete). Opening the panel no longer silently reads everything — the
  // admin decides what counts as taken in, that is the point of a log.
  const head = h('div', { class: 'bell-panel__head' },
    h('b', {}, t('bellTitle')),
    h('span', { class: 'bell-panel__tools' },
      h('button', { class: 'btn btn--sm btn--ghost', title: t('bellMarkSeen'), onclick: markSeen }, icon('check'), t('bellMarkSeen')),
      h('button', { class: 'btn btn--sm btn--ghost bell-panel__clear', title: t('bellClearAll'), onclick: clearAll }, icon('trash'), t('bellClearAll'))));
  panelEl.append(head);

  // the live gauges: the disk's fuel gauge and the two heartbeats
  const gauges = h('div', { class: 'bell-panel__gauges' });
  panelEl.append(gauges);

  const list = h('div', { class: 'bell-panel__list' });
  panelEl.append(list);
  fillRows();
  fillGauges(gauges);

  document.body.append(panelEl);

  // under the bell, clamped to the viewport — the same manners the
  // account switcher follows
  const place = () => {
    const r = btn.getBoundingClientRect();
    const mw = panelEl.offsetWidth, mh = panelEl.offsetHeight;
    const top = Math.min(r.bottom + 10, window.innerHeight - mh - 10);
    panelEl.style.top = `${Math.max(10, top)}px`;
    if (document.documentElement.dir === 'rtl') {
      panelEl.style.left = `${Math.max(9, Math.min(r.left, window.innerWidth - mw - 9))}px`;
      panelEl.style.right = 'auto';
    } else {
      panelEl.style.right = `${Math.max(9, Math.min(window.innerWidth - r.right, window.innerWidth - mw - 9))}px`;
      panelEl.style.left = 'auto';
    }
  };
  place();
  const off = (e) => {
    if (!panelEl) return;
    if (!panelEl.contains(e.target) && e.target !== btn && !btn.contains(e.target)) closePanel();
  };
  offDoc = off;
  setTimeout(() => document.addEventListener('click', off), 0);
  window.addEventListener('resize', closePanel, { once: true });
}

function closePanel() {
  if (!panelEl) return;
  const dead = panelEl;
  panelEl = null;
  dead.remove();
  if (offDoc) { document.removeEventListener('click', offDoc); offDoc = null; }
  window.removeEventListener('resize', closePanel);
}

// everything before NOW counts as seen — the badge rests
async function markSeen() {
  vibrate(6);
  paintAll();
  try {
    await api.post('/api/admin/bell/seen');
    if (data) {
      data.unseen = 0;
      for (const e of data.events ?? []) e.seen = true;
    }
    paintAll();
  } catch { /* offline — retry on the next poll */ }
}

// the whole feed leaves — a fresh page for a fresh mind
async function clearAll() {
  vibrate(8);
  try {
    await api.del('/api/admin/bell');
    if (data) { data.unseen = 0; data.events = []; }
    paintAll();
  } catch { /* offline — retry on the next poll */ }
}

// one row is taken in
async function markOne(id) {
  vibrate(5);
  try {
    const r = await api.post(`/api/admin/bell/${encodeURIComponent(id)}/seen`);
    if (data) {
      data.unseen = typeof r?.unseen === 'number' ? r.unseen : Math.max(0, (data.unseen ?? 1) - 1);
      const row = (data.events ?? []).find((e) => e.id === id);
      if (row) row.seen = true;
    }
    paintAll();
  } catch { /* offline — retry on the next poll */ }
}

// one row leaves the log
async function removeOne(id) {
  vibrate(8);
  try {
    const r = await api.del(`/api/admin/bell/${encodeURIComponent(id)}`);
    if (data) {
      data.events = (data.events ?? []).filter((e) => e.id !== id);
      data.unseen = typeof r?.unseen === 'number' ? r.unseen : data.unseen ?? 0;
    }
    paintAll();
  } catch { /* offline — retry on the next poll */ }
}

function fillGauges(gauges) {
  clear(gauges);
  const st = data?.storage ?? null;
  const cron = data?.cron ?? null;
  const mail = data?.mail ?? null;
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
  clear(list);
  const events = data?.events ?? [];
  if (!events.length) {
    list.append(h('div', { class: 'bell-panel__empty' }, icon('bell'), h('span', {}, t('bellEmpty'))));
    return;
  }
  for (const ev of events) list.append(bellRow(ev));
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
      // v3.2.9 — the walk is exact: the letter's own page, and the reader
      // switches to the letter's own mailbox when the panel is standing in
      // another one (the event even carries the address id since 3.2.9)
      jump = d.id ? `#/mail/m/${d.id}` : '#/mail';
      break;
    }
    case 'temp_expired': {
      title = t('evTempExpired');
      const boxes = Array.isArray(d.boxes) ? d.boxes.join('، ') : '';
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
  if (jump) main.addEventListener('click', () => { closePanel(); location.hash = jump; });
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
