// Cmail — the admin bell (v3.2.8).
// A little glass bell at the top of the page, for the owner's eyes only.
// The worker records the moments that matter (a letter landed, a temp
// inbox was swept away, retention let old mail go, the auto-clean freed
// room or the disk hit its ceiling); the bell wears the count of the ones
// the admin has not seen yet, and its panel tells each one in a human
// sentence — with a click that walks to the very place it talks about.
// One poll a minute, only while the panel breathes, never in a buried tab.
import { api, state } from './api.js';
import { t } from './i18n.js';
import { h, clear, icon, timeAgo, vibrate } from './ui.js';

let pollT = null;        // the 60 s heartbeat
let data = null;         // the last /api/admin/bell payload
let panelEl = null;      // the open panel
let offDoc = null;       // the outside-click closer
let fetching = false;    // one request at a time

const KIND_ICON = { mail_in: 'mail', temp_expired: 'clock', retention: 'trash', storage: 'database' };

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
  closePanel();
  data = null;
}

function startPolling() {
  if (pollT) return;
  pollT = setInterval(refreshBell, 60_000);
  refreshBell();
}

async function refreshBell() {
  if (document.hidden || !isAdmin()) return;
  if (fetching) return;
  fetching = true;
  try {
    data = await api.get('/api/admin/bell');
    paint(document.getElementById('bell-btn'));
    if (panelEl?.isConnected) fillRows();
  } catch { /* offline — the badge keeps yesterday's count */ }
  fetching = false;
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

// ---------- the panel ----------
function openPanel(btn) {
  closePanel();
  panelEl = h('div', { class: 'bell-panel', role: 'dialog', 'aria-label': t('bellTitle') });

  const head = h('div', { class: 'bell-panel__head' },
    h('b', {}, t('bellTitle')),
    h('button', { class: 'btn btn--sm btn--ghost', onclick: markSeen }, icon('check'), t('bellMarkSeen')));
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

  // the panel is on stage: everything it shows counts as seen
  markSeen();
}

function closePanel() {
  if (!panelEl) return;
  const dead = panelEl;
  panelEl = null;
  dead.remove();
  if (offDoc) { document.removeEventListener('click', offDoc); offDoc = null; }
  window.removeEventListener('resize', closePanel);
}

async function markSeen() {
  paint(document.getElementById('bell-btn'));
  try { await api.post('/api/admin/bell/seen'); if (data) data.unseen = 0; } catch { /* offline — retry on the next poll */ }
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
  for (const ev of events) {
    const row = bellRow(ev);
    list.append(row);
  }
}

function bellRow(ev) {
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
  const row = h('button', { class: `bell-row ${ev.kind === 'storage' && d.type === 'full' ? 'is-warn' : ''}` },
    h('span', { class: 'bell-row__icn' }, icon(KIND_ICON[ev.kind] ?? 'info')),
    h('span', { class: 'bell-row__body' },
      h('span', { class: 'bell-row__t' }, title),
      sub ? h('span', { class: 'bell-row__s' }, sub) : ''),
    h('span', { class: 'bell-row__at mono' }, timeAgo(ev.at, t)));
  if (jump) row.addEventListener('click', () => { closePanel(); location.hash = jump; });
  return row;
}
