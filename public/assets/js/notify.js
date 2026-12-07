// Cmail — Chrome notifications (v3.2.8).
// The panel breathes every 20 s; when a letter lands while the user is
// somewhere else, Chrome can now say so: a real system notification with
// the sender and the subject, and a click on it brings THAT letter back
// on screen (the service worker at /sw.js focuses the living window and
// hands it the deep link, or opens a fresh one).
//
// Honest by design: the toggle in Settings → Notifications is the only
// thing that turns this on, the permission is requested from that very
// tap (a prompt without a gesture is refused by every browser), a denied
// permission is told as it is (with the way back through the browser's
// own settings), and a browser without the API gets a plain word, not a
// broken switch.
import { t } from './i18n.js';
import { toast, vibrate } from './ui.js';

const LS_KEY = 'cmail_notify';       // '1' = the user wants notifications
const LS_BG = 'cmail_notify_bg';     // '1' = only when the panel is not in view (default)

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

// notifications only when the panel itself cannot speak (hidden tab or a
// different page open) — the inbox that is on screen announces with its
// own island; a Chrome bubble on top of the very letter would be noise
export function bgOnly() { return (localStorage.getItem(LS_BG) ?? '1') !== '0'; }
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

// called once at boot — registers the worker if the user already opted in,
// so a fresh page load can show notifications without any extra tap
export function initNotifications() {
  if (!notifySupported()) return;
  if (localStorage.getItem(LS_KEY) === '1') ensureServiceWorker();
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

// one gentle probe for the settings card: a notification that exists for a
// moment and proves the pipe works end to end (permission, worker, chrome)
export async function sendTestNotification() {
  if (!notifyEnabled()) return false;
  const reg = await ensureServiceWorker();
  if (!reg) return false;
  try {
    await reg.showNotification(t('notifTestTitle'), {
      body: t('notifTestBody'),
      icon: 'assets/img/favicon-192.png',
      badge: 'assets/img/favicon-32.png',
      tag: 'cmail-test',
      data: { url: '#/mail' },
    });
    return true;
  } catch {
    // a registration that lost its worker still deserves the toast path
    try {
      new Notification(t('notifTestTitle'), { body: t('notifTestBody'), icon: 'assets/img/favicon-192.png' });
      return true;
    } catch { return false; }
  }
}

// the arrival hook the keepalive calls: decides (wish + grant + visibility)
// and hands Chrome the letter. Never throws into the poll loop.
export async function showMailNotification(mail, unreadCount = 0) {
  try {
    if (!notifyEnabled() || !mail?.id) return;
    const inView = !document.hidden && String(location.hash || '').startsWith('#/mail');
    if (bgOnly() && inView) return;
    const reg = await ensureServiceWorker();
    if (!reg) return;
    const who = mail.from_name || mail.from_addr || t('islandNewT');
    const n = Number(unreadCount) || 0;
    await reg.showNotification(who, {
      body: (mail.subject || t('notifNoSubject')) + (n > 1 ? ` · ${n}` : ''),
      icon: 'assets/img/favicon-192.png',
      badge: 'assets/img/favicon-32.png',
      tag: 'cmail-new-mail',
      renotify: true,
      data: { url: `#/mail/m/${mail.id}` },
    });
  } catch { /* a blocked worker must never break the poll */ }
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
