// Cmail — Chrome notifications (v3.2.9 — every event speaks).
// The rule the owner asked for, in one line: whatever lands in the bell
// lands in Chrome too. A fresh letter, an expired temp inbox, a retention
// sweep, a storage warning — the moment the poll sees it, the browser's
// own notification goes up, with the sender/subject on it and the exact
// page one tap away (the service worker at /sw.js focuses the living
// window and hands it the deep link, or opens a fresh one).
//
// Honest by design: the toggle in Settings → Notifications is the only
// thing that turns this on, the permission is requested from that very
// tap (a prompt without a gesture is refused by every browser), a denied
// permission is told as it is (with the way back through the browser's
// own settings), and a browser without the API gets a plain word, not a
// broken switch. If the service worker cannot register, the pipe does
// not go dark: the plain Notification constructor takes over (v3.2.9).
import { t } from './i18n.js';
import { toast, vibrate } from './ui.js';

const LS_KEY = 'cmail_notify';       // '1' = the user wants notifications
const LS_BG = 'cmail_notify_bg';     // '1' = quiet while the panel is in view (opt-in)

let swReg = null;                    // the service worker registration
let registering = null;              // one registration attempt, remembered

export function notifySupported() {
  return typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;
}

export function permissionState() {
  if (!notifySupported()) return 'unsupported';
  try { return Notification.permission; } catch { return 'unsupported'; }
}

// the user's wish (the switch) AND the browser's grant together
export function notifyEnabled() {
  return notifySupported()
    && localStorage.getItem(LS_KEY) === '1'
    && permissionState() === 'granted';
}

// v3.2.9 — the default flipped: notifications are the point, so they fire
// even while the panel stands in view (the owner asked for it in plain
// words: «when notifications are on, every announcement arrives at once»).
// This switch is now the polite opt-OUT: stay silent while the room the
// user is already looking at announces with its own island.
export function bgOnly() { return (localStorage.getItem(LS_BG) ?? '0') === '1'; }
export function setBgOnly(v) { localStorage.setItem(LS_BG, v ? '1' : '0'); }

// register the /sw.js service worker once — quietly, no prompt, no drama
export async function ensureServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  if (swReg) return swReg;
  if (!registering) {
    registering = navigator.serviceWorker.register('/sw.js').then((r) => {
      swReg = r;
      return r;
    }).catch(() => { registering = null; return null; });
  }
  return registering;
}

// called once at boot — v3.3.0 registers the worker UNCONDITIONALLY, not
// only for users who already opted in: a pipe that is built the moment the
// user flips the switch is a pipe that works on the very first event (and a
// stale worker script updates itself well before it is ever needed).
export function initNotifications() {
  if (!notifySupported()) return;
  ensureServiceWorker();
  // the click on a notification lands here (the worker forwards it)
  navigator.serviceWorker?.addEventListener?.('message', (e) => {
    const d = e.data ?? {};
    if (d.type === 'cmail:open' && d.url) {
      try { location.hash = d.url; } catch { /* a malformed link — ignore */ }
    }
  });
}

// the Settings switch: from a real user tap, ask Chrome for the permission.
// Returns the honest end state: 'granted' | 'denied' | 'default' | 'unsupported'
export async function requestEnable() {
  if (!notifySupported()) return 'unsupported';
  vibrate(6);
  let perm = permissionState();
  if (perm === 'default') {
    try { perm = await Notification.requestPermission(); } catch { perm = 'denied'; }
  }
  if (perm === 'granted') {
    localStorage.setItem(LS_KEY, '1');
    await ensureServiceWorker();
  }
  return perm;
}

export function disable() {
  localStorage.setItem(LS_KEY, '0');
}

// the one door every notification walks through (v3.2.9). The service
// worker path first (it survives a buried tab and its click carries the
// deep link); if the worker never registered, the plain constructor takes
// over — a quieter pipe, but a working one. Never throws into the caller.
async function fire({ title, body, url = '', tag = 'cmail-note', force = false, inView = false }) {
  if (!notifyEnabled() || !title) return;
  if (!force && bgOnly() && inView) return;
  const opts = {
    body: body || '',
    icon: 'assets/img/favicon-192.png',
    badge: 'assets/img/favicon-32.png',
    tag,
    renotify: true,
    data: { url },
  };
  const reg = await ensureServiceWorker();
  if (reg) {
    try { await reg.showNotification(title, opts); return; }
    catch { /* a registration that lost its worker — fall through */ }
  }
  try {
    const n = new Notification(title, { body: opts.body, icon: opts.icon, tag: opts.tag, data: opts.data });
    n.onclick = () => {
      try { window.focus(); } catch { /* */ }
      if (url) { try { location.hash = url; } catch { /* */ } }
    };
  } catch { /* the browser refused both paths — the bell still shows it */ }
}

// the Settings card probe: one notification that exists for a moment and
// proves the pipe works end to end (permission, worker, chrome)
export async function sendTestNotification() {
  if (!notifyEnabled()) return false;
  await fire({
    title: t('notifTestTitle'),
    body: t('notifTestBody'),
    url: '#/mail',
    tag: 'cmail-test',
    force: true,
  });
  return true;
}

// a letter landed (the keepalive's hook). The decision lives here: wish +
// grant + the quiet switch — the poll loop never learns about any of it.
// v3.3.0 — the freshness gate lives in the poll (the island keeps its own
// manners); THIS door only asks one question: has THIS letter already
// spoken? A letter that arrives while the tab was throttled to one timer
// per hour still speaks on the poll that finally sees it — late news is
// news; a letter that never rings at all is the bug the owner named.
const LS_SEEN = 'cmail_notified_mail';
export async function showMailNotification(mail, unreadCount = 0) {
  try {
    if (!mail?.id) return;
    try {
      if (sessionStorage.getItem(LS_SEEN) === mail.id) return; // this letter already spoke
      sessionStorage.setItem(LS_SEEN, mail.id);
    } catch { /* a shy storage — the letter still speaks */ }
    const inView = !document.hidden && String(location.hash || '').startsWith('#/mail');
    const who = mail.from_name || mail.from_addr || t('islandNewT');
    const n = Number(unreadCount) || 0;
    await fire({
      title: who,
      body: (mail.subject || t('notifNoSubject')) + (n > 1 ? ` · ${n}` : ''),
      url: `#/mail/m/${mail.id}`,
      tag: 'cmail-new-mail',
      inView,
    });
  } catch { /* a blocked worker must never break the poll */ }
}

// a bell moment reached the browser too (v3.2.9) — the bell's feed calls
// this for every event it has not shown before. `force` rides along: bell
// moments are announcements by nature, the quiet switch still applies.
export async function notifyEvent({ title, body = '', url = '', tag = 'cmail-bell', inView = false }) {
  try { await fire({ title, body, url, tag, inView }); }
  catch { /* bookkeeping never becomes noise */ }
}

// the settings card wants the live truth even while it stays open
export function onPermissionChange(cb) {
  if (!notifySupported() || !navigator.permissions?.query) return () => {};
  let st = null;
  navigator.permissions.query({ name: 'notifications' }).then((s) => {
    st = s;
    st.onchange = () => cb(st.state);
  }).catch(() => {});
  return () => { if (st) st.onchange = null; };
}

// kept for the toast line after a failed test — the honest sentence
export function notifyBrokenToast() { toast(t('notifTestFail'), 'err'); }
