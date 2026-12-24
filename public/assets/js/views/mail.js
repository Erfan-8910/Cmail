// Cmail — mail view: account-style inboxes / list / dedicated email page
// Each mailbox behaves like its own account: its mail, its notes, its 2FA codes.
// Opening an email navigates to its own page (#/mail/m/:id) — never a popup.
// HTML emails are sanitized and rendered in a height-adaptive sandboxed frame.
import { api, state, errText } from '../api.js';
import { t, lang, fmtNum, locale } from '../i18n.js';
import { h, clear, icon, toast, modal, confirmBox, copyText, timeAgo, esc, avatarColor, fmtBytes, fmtCountdown, fmtDate, vibrate, glyphTile, lockBadge, shareFrozen, shareUnfrozen, dropdown } from '../ui.js';
import { entryModal, tempGuard, tempAuthorized, grantTempAuth } from './vault.js';
import { invalidateAccounts, reroute } from '../app.js';
import * as island from '../island.js';
import { sanitizeEmailHtml, detectDir, mailFrameCss, MAIL_FRAME_CSP, rewriteCidRefs } from '../mailtext.js';
import { openPrint } from '../print.js';
import { playTrack, closePlayer } from '../player.js';
import { download } from '../dl.js';
import { dressFrame } from '../cursors.js';

let box = 'inbox';
let search = '';
// v3.3.4 field round 3 — Gmail-style list controls: filter chips (all · unread ·
// starred · attachments) and a sort order (newest · oldest · sender · unread
// first). Both are client-side cuts over the loaded pages; sort is remembered.
let filter = 'all';
let sortBy = (() => { try { return localStorage.getItem('cmail_sort') || 'newest'; } catch { return 'newest'; } })();
let filterBarEl = null;
let sortBtnEl = null;
let filterSig = '';
let selected = new Set();
let cursorIdx = -1;      // keyboard cursor over the visible list
let lastFirstId = null;  // newest known message (auto-refresh)
let newFlashId = null;   // id to highlight when it just arrived
let selecting = false;   // touch selection mode
let autoT = null;        // inbox auto-refresh timer

let emails = [];
let listScroll = null;
let sidebarScroll = null;
let ovalEl = null;       // the account oval in the list header (name + address + copy)
let barEl = null;        // inbox card toolbar (select-all · refresh · counters)
let barMeta = null;
let bulkBarEl = null;
// the honest numbers the shared-delete guard needs: the mailbox's real total
// (from the newest list pull) and whether the current account is covered by
// an active share (cached a minute — the guard is a courtesy, not a gate)
let lastTotal = 0;
let shareFrozenSeen = false;
let shareMap = null, shareMapAt = 0;

// ---------- shared-mailbox delete guard (v3.0.0) ----------
// an email a guest can see never vanishes silently: when the mailbox is
// handed to an active share, the admin gets the honest warning first — and
// when the deletion would empty the mailbox, the warning names the
// suspension (the share suspends and recovers on the next email; it is
// never deleted behind the admin's back)
async function loadShareMap(force = false) {
  if (state.user?.share) return null;
  if (shareMap && !force && Date.now() - shareMapAt < 60_000) return shareMap;
  try {
    const r = await api.get('/api/share');
    const m = new Map();
    for (const s of (r.shares ?? [])) {
      if (!s.active) continue;
      const ids = (s.address_ids ?? []).map(String).filter(Boolean);
      for (const aid of ids) m.set(aid, { multi: ids.length > 1 });
    }
    shareMap = m; shareMapAt = Date.now();
  } catch { shareMap = shareMap ?? new Map(); shareMapAt = Date.now(); }
  return shareMap;
}
async function confirmEmailDelete(count, addrId, run, plain = false, baseText = '') {
  const map = await loadShareMap();
  const sh = map?.get(String(addrId ?? state.currentAddressId ?? ''));
  if (!sh) { if (plain) confirmBox(baseText || t('confirm'), run); else run(); return; }
  const parts = [];
  if (baseText) parts.push(baseText);
  parts.push(t('delSharedWarn'));
  confirmBox(parts.join(' '), run, true);
}
let statusEl = null;     // slow-load status strip inside the card
let listSeq = 0;         // racing list loads — newest wins
let listLoading = false;
let listError = null;
let slowT = null;        // reveals the status strip only when a load drags on
let folders = [];        // this account's own folders — per-account sorting, never global
let foldersSig = '';     // last painted folder rail — skip repaints when nothing changed
let foldersSeq = 0;      // racing folder loads — newest wins
let listSig = '';        // last painted list signature — silent refreshes skip identical repaints
// the last list each box answered with — reopening a box paints instantly
// from here and lets the network quietly catch up (stale-while-revalidate,
// the way the big clients never make you watch a spinner twice)
const listCache = new Map();
const LIST_CACHE_MAX = 24;   // v3.2.5 — a bounded LRU: every (account|box|search)
// combo used to live forever, and long search sessions never stopped growing
let readerSeq = 0;       // v3.2.5 — the reader's stale-render token
let listEnd = false;     // v3.2.5 — the all-mail pull hit its last page
let loadingMore = false; // an "older mail" page is in flight
let moreIO = null;       // the sentinel observer (disconnected on repaint)

const sendReady = () => state.setup?.sending_ready !== false && !!state.setup?.admin_created;
// permission helper — a share guest may only do what its credential allows;
// the owner always passes
const can = (p) => !state.user?.share || (state.user.share.perms || []).includes(p);

// ---------- v3.3.4 round 4: drawer state, swipe actions, local stars ----------
// one helper owns the drawer: the grid class moves the panel, the body class
// lifts the whole app column above the pill bar, the error banners and the
// FAB while the menu is open (a plain class, not :has, so every phone gets it)
function setDrawer(open) {
  const grid = document.querySelector('.mail');
  const on = !!open && !!grid;
  if (grid) grid.classList.toggle('show-sidebar', on);
  document.body.classList.toggle('has-drawer', on);
  if (on) { try { closeCtxMenu(); } catch { /* not built yet */ } }
}

// swipe choices — remembered per device, applied at once on every change
const SWIPE_KEYS = ['archive', 'delete', 'read', 'unread', 'star', 'unstar', 'important'];
const SWIPE_DEFAULT = { left: 'delete', right: 'archive' };
function swipePref(side) {
  try {
    const v = localStorage.getItem(`cmail_swipe_${side}`);
    if (v && (SWIPE_KEYS.includes(v) || v.startsWith('folder:'))) return v;
  } catch { /* private */ }
  return SWIPE_DEFAULT[side];
}
let swipeLeft = swipePref('left');
let swipeRight = swipePref('right');
window.addEventListener('cmail:swipe-changed', () => {
  swipeLeft = swipePref('left'); swipeRight = swipePref('right');
  if (listScroll?.isConnected) drawList();
});

// “important” rides the device (the worker keeps starred/read/folder only) —
// a local set keyed by the signed-in user, so two people on one browser
// never share marks
const IMP_KEY = () => `cmail_important_${state.user?.id ?? 'anon'}`;
function impSet() {
  try { const a = JSON.parse(localStorage.getItem(IMP_KEY()) || '[]'); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); }
}
function impHas(id) { return impSet().has(id); }
function impSetOne(id, on) {
  const s = impSet();
  if (on) s.add(id); else s.delete(id);
  try { localStorage.setItem(IMP_KEY(), JSON.stringify([...s].slice(-2000))); } catch { /* private */ }
  return on;
}

// global cross-module events (command palette → mail)
window.addEventListener('cmail:refresh-mail', () => {
  if (!listScroll?.isConnected) return;
  loadEmails(true);
});

// v3.2.5 — account switches, logout and the privacy wipe leave NOTHING of
// the previous identity behind: cached list pages, the selection, the open
// letter's playlist and the audio player all retire together. This is the
// regression-tested guard — an open letter never survives a switch.
function forgetIdentity() {
  emails = [];
  selected.clear();
  cursorIdx = -1;
  lastFirstId = null;
  newFlashId = null;
  listCache.clear();
  listSig = '';
  listEnd = false;
  loadingMore = false;
  lastTotal = 0;
  lastReaderPeer = '';
  lastPlaylist = [];
  closeLightbox();
  closePlayer();
}
window.addEventListener('cmail:account-switched', forgetIdentity);
window.addEventListener('cmail:wipe-private', forgetIdentity);
window.addEventListener('cmail:unauthorized', forgetIdentity);

export async function renderMail(root, arg) {
  // a specific email has its own page — route level, like the big clients
  if (arg && arg.startsWith('m/')) return renderReader(root, arg.slice(2));

  box = 'inbox';
  search = '';
  filter = 'all';
  selected.clear();
  cursorIdx = -1;
  lastFirstId = null;
  newFlashId = null;
  selecting = false;

  // v3.3.4 — #app already carries `.view`; nesting a second `.view--full`
  // inside it doubled the shell padding (content began 132px/152px from the
  // top instead of 66px/76px) and pushed the page past one viewport. Add
  // the full-height class to the route root and append the grid directly.
  root.classList.add('view--full');
  // the app column is the only scroller while the inbox is up — the page
  // itself never scrolls, so the browser's pull-to-refresh cannot move the
  // top bar (the list scrolls inside its own card)
  document.body.classList.add('app-full');
  const grid = h('div', { class: 'mail' });
  const scrim = h('div', { class: 'mail__scrim', onclick: () => setDrawer(false) });

  const sidebar = buildSidebar();
  const mainCol = buildMain();

  grid.append(sidebar, mainCol, scrim);
  root.append(grid);

  // the compose option is always on stage for those who may send: a frozen
  // lock rides beside the paper plane while no sending provider is connected,
  // and it opens into the real composer the moment sending is configured (or
  // just refuses politely, explaining what is missing). A guest without the
  // compose permission never sees the plane at all — not hidden, just gone.
  if (can('compose')) {
    const fab = h('button', { class: `compose-fab ${sendReady() ? '' : 'is-locked'}`, title: sendReady() ? t('compose') : t('sendLockedTitle'), 'aria-label': sendReady() ? t('compose') : t('sendLockedTitle'), onclick: () => sendReady() ? openCompose() : toast(t('sendLockedToast'), 'err') }, icon('send'));
    if (!sendReady()) fab.append(lockBadge('frozen', t('sendLockedTitle')));
    root.append(fab);
  }

  await loadAddresses();

  // auto-refresh: every 10 seconds the inbox pulls
  // the list and the unread badges, highlights whatever just landed, and
  // stays out of the way while an overlay is open
  clearInterval(autoT);
  autoT = setInterval(async () => {
    // the timer only serves THIS render's list — a stale timer from a
    // previous render must never feed the fresh view (rapid-click safety)
    if (!listScroll?.isConnected) { clearInterval(autoT); return; }
    if (document.hidden || document.querySelector('.modal-back, .cmdk-back')) return;
    loadEmails(true);
    loadAddresses(true);
  }, 10_000);
}

// ---------- the current account ----------
let addrSig = '';  // last painted sidebar signature — skip repaints when nothing changed
async function loadAddresses(quiet = false) {
  try {
    const r = await api.get('/api/addresses');
    state.addresses = r.addresses ?? [];
  } catch (e) { if (!quiet) toast(errText(e), 'err'); state.addresses = state.addresses ?? []; }

  // every mailbox is its own space — the active one survives reloads
  const saved = localStorage.getItem('cmail_acct');
  const savedOk = saved && state.addresses.find((a) => a.id === saved);
  if (savedOk) state.currentAddressId = saved;
  else {
    state.currentAddressId = state.addresses[0]?.id ?? null;
    localStorage.setItem('cmail_acct', state.currentAddressId ?? '');
  }

  // repaint the rails only when something actually changed — the auto-refresh
  // must never yank an open dropdown, a focused row or the scroll position
  // out from under the user
  const sig = JSON.stringify([
    state.addresses.map((a) => [a.id, a.kind, a.label, a.unread, a.total, a.expires_at, tempAuthorized(a.id)]),
    state.currentAddressId,
    emails.length,
  ]);
  if (quiet && sig === addrSig) return;
  addrSig = sig;

  drawSidebar();
  syncAvatarLetter();
  drawOval();
  drawBar();
  drawList();
  loadFolders(quiet);
  if (!quiet) loadEmails();
  // v3.2.6 — the top bar's badge speaks for the OPENED mailbox: the shell
  // listens here and repaints with this account's own unread (incoming only,
  // the same number the oval wears) — never the all-accounts sum again
  const act = activeAccount();
  if (act) {
    state.unread = act.unread ?? 0;
    window.dispatchEvent(new CustomEvent('cmail:unread-changed', { detail: state.unread }));
  }
}

// ---------- this account's own folders ----------
// every folder lives on exactly ONE address; switching accounts swaps the
// whole folder set with it (the same isolation the 2FA vault follows)
async function loadFolders(quiet = false) {
  if (!state.currentAddressId) { folders = []; foldersSig = ''; drawSidebar(); return; }
  const seq = ++foldersSeq;
  try {
    const r = await api.get(`/api/mail-folders?address_id=${encodeURIComponent(state.currentAddressId)}`);
    if (seq !== foldersSeq || !sidebarScroll?.isConnected) return;
    folders = r.folders ?? [];
  } catch { if (seq !== foldersSeq) return; folders = []; }
  // repaint only when something really changed — the auto-refresh must not
  // churn the rail or yank a focus out from under the user
  const sig = JSON.stringify([state.currentAddressId, folders.map((f) => [f.id, f.name, f.color, f.count, f.unread])]);
  if (quiet && sig === foldersSig) return;
  foldersSig = sig;
  drawSidebar();
}

// the shell avatar mirrors the live account
function syncAvatarLetter() {
  const av = document.getElementById('acct-avatar');
  if (!av) return;
  const a = (state.addresses ?? []).find((x) => x.id === state.currentAddressId);
  av.textContent = (a ? (a.label || a.address) : (state.user?.username ?? '?')).slice(0, 1).toUpperCase();
}

const activeAccount = () => (state.addresses ?? []).find((x) => x.id === state.currentAddressId) ?? null;

// switching spaces — one function every entry point funnels through
// (the only switcher in the whole app is the avatar circle in the top bar)
function switchInbox(id, opts = {}) {
  state.currentAddressId = id;
  localStorage.setItem('cmail_acct', id ?? '');
  box = 'inbox'; search = ''; filter = 'all';
  selected.clear(); selecting = false;
  cursorIdx = -1; lastFirstId = null; newFlashId = null;
  folders = []; foldersSig = '';   // the folder set belongs to the account — never bleed across
  const si = document.querySelector('.mail__search');
  if (si) si.value = '';
  drawSidebar(); drawList(); loadFolders(true); loadEmails();
  // the list column announces the active space
  drawOval();
  drawBar();
  drawBulkBar();   // the selection died with the old account — retire its bar too
  syncAvatarLetter();
  // v3.2.6 — the badge follows the switch at once: the new mailbox's own
  // unread is what the top bar wears from this tap forward
  const act = activeAccount();
  state.unread = act?.unread ?? 0;
  window.dispatchEvent(new CustomEvent('cmail:unread-changed', { detail: state.unread }));
  if (!opts.keepClosed) setDrawer(false);
  vibrate(5);
}

// ---------- sidebar: the account rail + its folders ----------
// no account list here anymore — accounts are switched exclusively from the
// avatar circle in the top bar, exactly like the big clients. the identity
// itself (name + full address + copy) lives in the oval above the list; the
// rail carries the account's own folders.
function buildSidebar() {
  sidebarScroll = h('div', { class: 'mail__scroll mail__scroll--rail', id: 'addr-list' });
  const aside = h('aside', { class: 'mail__col glass mail__sidebar' }, sidebarScroll);
  return aside;
}

// the local part of an address — the honest short name of a mailbox
const localPart = (addr) => String(addr ?? '').split('@')[0] || addr;

function drawSidebar() {
  // only ever paint into THIS render's sidebar — a stale async continuation
  // must not reach into the live DOM of a newer render (rapid-click safety)
  if (!sidebarScroll?.isConnected) return;
  const box2 = clear(sidebarScroll);
  const a = activeAccount();

  // ----- compact identity: whose rail this is -----
  if (!a) {
    box2.append(h('div', { class: 'rail-id' },
      h('div', { class: 'empty', style: { padding: '18px 8px' } },
        icon('mail'),
        h('div', { class: 'empty__t' }, t('noAccountsYet')),
        h('div', { class: 'empty__d' }, t('noAccountsSub')),
        state.user?.role === 'share' ? '' : h('button', { class: 'btn btn--primary mt-2', onclick: () => createAddressModal(() => loadAddresses()) }, icon('plus'), t('acctNew')))));
    return;
  }
  const locked = a.kind === 'temp' && !tempAuthorized(a.id);
  const left = a.kind === 'temp' && a.expires_at ? a.expires_at - Date.now() : null;
  box2.append(h('div', { class: 'rail-id' },
    h('div', { class: 'rail-id__row' },
      h('span', { class: 'email-row__ava', style: { background: avatarColor(a.address), width: '36px', height: '36px', borderRadius: '12px', fontSize: '14.5px' } }, (a.label || a.address).slice(0, 1).toUpperCase()),
      h('div', { class: 'rail-id__t' },
        h('b', { class: 'rail-id__name' }, a.label || localPart(a.address)),
        h('span', { class: 'rail-id__meta' },
          h('span', { class: `kind-tag kind-tag--${a.kind === 'temp' ? 'temp' : 'perm'}` }, a.kind === 'temp' ? t('temporary') : t('permanent')),
          a.kind === 'temp' ? lockBadge(locked ? 'frozen' : 'flame', locked ? t('vaultFrozen') : t('vaultFlame')) : '')),
      h('button', { class: 'icon-btn', title: t('acctProfile'), 'aria-label': t('acctProfile'), onclick: () => accountModal(a) }, icon('settings'))),
    left !== null ? h('div', { class: 'rail-id__ttl' }, icon('clock'), h('b', { class: 'mono' }, fmtCountdown(left, t))) : ''));

  // ----- folder rail: this account's own boxes -----
  // v3.2.5 — the rail speaks server truth where the server has some: the
  // All-mail count rides the list's real total, the unread count rides the
  // address summary — the loaded 80-row window only feeds the cuts that the
  // server does not count (starred · noted · sent), and those wear an honest
  // "+" when more pages exist beyond the window
  const sat = !search && !listEnd && emails.length >= 80;
  const curAddr = (state.addresses ?? []).find((a) => a.id === state.currentAddressId);
  const counts = {
    inbox: search ? emails.length : (lastTotal || emails.length),
    unread: curAddr?.unread ?? emails.filter((x) => !x.is_read && x.direction !== 'out').length,
    starred: emails.filter((x) => x.starred).length,
    noted: emails.filter((x) => x.has_note).length,
    sent: emails.filter((x) => x.direction === 'out').length,
  };
  const cntDisp = (key) => {
    const n = counts[key] ?? 0;
    if (n <= 0) return '';
    const openEnded = (key === 'starred' || key === 'noted' || key === 'sent') && sat && n >= emails.length;
    return (n > 99 ? '99+' : String(n)) + (openEnded ? '+' : '');
  };
  const rail = h('nav', { class: 'mail-folders', role: 'navigation' });
  for (const [key, icn, label] of [
    ['inbox', 'inbox', t('allMail')],
    ['unread', 'mail', t('unread')],
    ['sent', 'send', t('railSent')],
    ['starred', 'star', t('starred')],
    ['noted', 'note', t('noted')],
  ]) {
    rail.append(h('button', {
      class: `mfolder ${box === key ? 'is-on' : ''}`,
      onclick: () => { box = key; drawSidebar(); drawList(); drawBar(); setDrawer(false); vibrate(5); },
    },
      h('span', { class: 'mfolder__icn' }, icon(icn)),
      h('span', { class: 'mfolder__t' }, label),
      h('span', { class: `mfolder__n ${key === 'unread' ? 'mfolder__n--hot' : ''}` }, cntDisp(key))));
  }
  box2.append(rail);

  // ----- this account's own folders — filing that never mixes accounts -----
  box2.append(h('div', { class: 'mfolders-head' },
    h('span', {}, t('folders')),
    h('button', { class: 'icon-btn', title: t('folderManage'), 'aria-label': t('folderManage'), onclick: () => folderManager() }, icon('plus'))));
  if (!folders.length) {
    box2.append(h('button', { class: 'mfolder mfolder--ghost', onclick: () => folderManager() },
      h('span', { class: 'mfolder__icn' }, icon('folder')),
      h('span', { class: 'mfolder__t' }, t('noFolders'))));
  } else {
    const frail = h('nav', { class: 'mail-folders mail-folders--sub' });
    for (const f of folders) {
      const mine = emails.filter((x) => x.folder_id === f.id);
      const n = mine.length;
      const u = mine.filter((x) => !x.is_read).length;
      frail.append(h('button', {
        class: `mfolder ${box === `f:${f.id}` ? 'is-on' : ''}`,
        title: f.sort_from ? `${t('folderRule')}: ${f.sort_from}` : '',
        onclick: () => { box = `f:${f.id}`; drawSidebar(); drawList(); drawBar(); setDrawer(false); vibrate(5); },
      },
        h('span', { class: `fdot fdot--${f.color || 'amber'}` }, ''),
        h('span', { class: 'mfolder__t' }, f.name),
        n > 0 ? h('span', { class: `mfolder__n ${u > 0 ? 'mfolder__n--hot' : ''}` }, n > 99 ? '99+' : String(n)) : ''));
    }
    box2.append(frail);
  }

  // ----- footer: the door to the accounts hall (the owner only — a guest
  // has no addresses page of its own to walk into) -----
  if (state.user?.role !== 'share') {
    box2.append(h('button', { class: 'rail-manage', onclick: () => { location.hash = '#/addresses'; } },
      icon('mail'), h('span', {}, t('manageAddresses'))));
  }
}

// ---------- mailbox account modal: identity + notes + its own 2FA ----------
// a guest sees the identity and the synced 2FA codes of the shared mailbox —
// but every owner-only surface (label, notes, purge, delete) is not merely
// disabled here: it does not exist in the modal at all
async function accountModal(a) {
  vibrate(5);
  const color = avatarColor(a.address);
  const isOwner = state.user?.role !== 'share';

  // fetch entries scoped to this mailbox + live codes
  let entries = [];
  try {
    const r = await api.get(`/api/totp?address_id=${encodeURIComponent(a.id)}`);
    entries = r.entries ?? [];
  } catch { /* vault fetch is best-effort here */ }

  const labelIn = h('input', { class: 'input', value: a.label ?? '', placeholder: t('label') });
  const notesIn = h('textarea', { class: 'input acct-notes', rows: 5, placeholder: t('acctNotesPh') });
  notesIn.value = a.notes ?? '';
  // v3.2.5 — the per-account mail signature lives here with the identity
  let sigIn = null;
  let sigT = null;
  if (isOwner) {
    sigIn = h('textarea', { class: 'input acct-notes', rows: 3, placeholder: t('signature') });
    api.get('/api/emails/signatures').then((r) => { sigIn.value = r.signatures?.[a.id] ?? ''; }).catch(() => {});
    sigIn.addEventListener('input', () => {
      clearTimeout(sigT);
      sigT = setTimeout(async () => {
        try { await api.put('/api/emails/signatures', { address_id: a.id, text: sigIn.value }); toast(t('saved'), 'ok', 1200); }
        catch (e) { toast(errText(e), 'err'); }
      }, 700);
    });
  }

  let saveT = null;
  const saveAccount = (immediateToast) => {
    clearTimeout(saveT);
    saveT = setTimeout(async () => {
      try {
        await api.patch(`/api/addresses/${a.id}`, { label: labelIn.value.trim(), notes: notesIn.value });
        const me = state.addresses.find((x) => x.id === a.id);
        if (me) { me.label = labelIn.value.trim() || null; me.notes = notesIn.value; }
        drawSidebar();
        if (immediateToast) toast(t('saved'), 'ok', 1400);
      } catch (e) { toast(errText(e), 'err'); }
    }, immediateToast ? 0 : 550);
  };
  if (isOwner) {
    labelIn.addEventListener('input', () => saveAccount(false));
    notesIn.addEventListener('input', () => saveAccount(false));
  }

  const totpWrap = h('div', { class: 'acct-totps' });
  function drawTotp() {
    clear(totpWrap);
    if (!entries.length) {
      totpWrap.append(h('div', { class: 'acct-totps__empty' }, icon('key'), h('span', {}, t('acct2faEmpty'))));
      return;
    }
    for (const e of entries) {
      const codeEl = h('span', { class: 'acct-totp__code mono', html: esc(e.code ?? '——————') });
      totpWrap.append(h('div', { class: 'acct-totp' },
        glyphTile(e.icon, e.color ?? color, (e.issuer || e.name).slice(0, 1)),
        h('span', { class: 'acct-totp__name' }, e.name),
        codeEl,
        h('button', {
          class: 'icon-btn', title: t('deleteEntry'),
          onclick: async (ev) => {
            ev.stopPropagation();
            confirmBox(t('deleteEntryConfirm'), async () => {
              await api.del(`/api/totp/${e.id}`);
              entries = entries.filter((x) => x.id !== e.id);
              drawTotp(); invalidateAccounts(); toast(t('deletedN'), 'ok', 1500);
            });
          },
        }, icon('trash'))));
    }
  }
  drawTotp();

  const m = modal({
    title: t('acctProfile'), iconName: 'user', wide: true,
    body: [
      h('div', { class: 'acct-head' },
        h('span', { class: 'email-row__ava', style: { background: color, width: '44px', height: '44px', borderRadius: '14px', fontSize: '18px' } }, (a.label || a.address).slice(0, 1).toUpperCase()),
        h('div', { class: 'grow' },
          h('div', { class: 'acct-head__addr mono', onclick: async () => { await copyText(a.address); toast(t('copied'), 'ok', 1300); } }, a.address, icon('copy')),
          h('div', { class: 'small muted' }, `${a.kind === 'temp' ? t('temporary') : t('permanent')} · ${a.total ?? 0} ${t('acctMails')}`)),
      ),
      // label & notes are the owner's pen — a guest reads, never rewrites
      isOwner ? h('div', { class: 'field' }, h('label', {}, t('label')), labelIn) : null,
      isOwner ? h('div', { class: 'field' }, h('label', {}, t('acctNotes')), notesIn) : null,
      isOwner ? h('div', { class: 'field' }, h('label', {}, t('signature')), sigIn) : null,
      h('div', { class: 'acct-2fa' },
        h('div', { class: 'acct-2fa__head' }, icon('key'), h('b', {}, t('acct2fa')),
          (() => {
            // temporary mailboxes keep their vault frozen — codes only go in
            // after the owner accepts they die with the address; once granted,
            // the badge flips to the flame and the dialog never asks again
            const b = h('button', { class: 'btn btn--sm btn--primary' });
            const openEntry = () => { m.close(); entryModal(null, { addressId: a.id, onDone: async () => { invalidateAccounts(); drawSidebar(); } }); };
            const draw = () => {
              clear(b);
              const locked = a.kind === 'temp' && !tempAuthorized(a.id);
              b.className = `btn btn--sm btn--primary ${locked ? 'is-frozen' : ''}`;
              if (locked) {
                b.append(icon('plus'), lockBadge('frozen', t('vaultFrozen')), h('span', { class: 'hide-sm' }, t('acct2faAdd')));
                b.onclick = () => tempGuard(a, () => { draw(); openEntry(); });
              } else {
                b.append(icon('plus'), a.kind === 'temp' ? lockBadge('flame', t('vaultFlame')) : '', h('span', { class: 'hide-sm' }, t('acct2faAdd')));
                b.onclick = openEntry;
              }
            };
            draw();
            return b;
          })()),
        totpWrap),
    ],
    footer: isOwner ? [
      // the whole account lifecycle lives here now: the sidebar kebab is
      // gone, so purge / delete sit beside save — clear and honest
      h('button', { class: 'btn btn--ghost btn--danger-ghost', title: t('acctPurge'), onclick: () => {
        confirmBox(t('acctPurgeConfirm'), async () => {
          try { await api.post(`/api/addresses/${a.id}/purge`); toast(t('acctPurged'), 'ok'); m.close(); switchInbox(state.currentAddressId, { keepClosed: true }); } catch (e) { toast(errText(e), 'err'); }
        });
      } }, icon('archive'), t('acctPurge')),
      h('button', { class: 'btn btn--ghost btn--danger-ghost', title: t('acctDelete'), onclick: async () => {
        const smap = await loadShareMap();
        const parts = [t('acctDeleteConfirm')];
        if (smap?.get(String(a.id))) parts.push(t('acctDeleteShared'));
        confirmBox(parts.join(' '), async () => {
          try {
            await api.del(`/api/addresses/${a.id}`);
            toast(t('deletedN'), 'ok', 1400);
            m.close();
            if (state.currentAddressId === a.id) {
              const rest = state.addresses.filter((x) => x.id !== a.id);
              state.currentAddressId = rest[0]?.id ?? null;
            }
            loadAddresses();
          } catch (e) { toast(errText(e), 'err'); }
        });
      } }, icon('trash'), t('acctDelete')),
      h('span', { style: { flex: '1' } }),
      h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('cancel')),
      h('button', { class: 'btn btn--primary', onclick: () => { saveAccount(true); m.close(); } }, t('save')),
    ] : [
      // the guest's footer: one honest way out — nothing else is theirs
      h('span', { style: { flex: '1' } }),
      h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('cancel')),
    ],
  });
}

// ---------- list ----------
// the compose button in the list header shares the FAB's lock behavior:
// always visible, frozen until a provider is connected — and a guest
// without the compose permission never sees it at all
function composeBtn() {
  if (!can('compose')) return null;
  const ready = sendReady();
  const b = h('button', {
    class: `btn btn--sm btn--primary ${ready ? '' : 'is-locked'}`,
    title: ready ? t('compose') : t('sendLockedTitle'),
    onclick: () => ready ? openCompose() : toast(t('sendLockedToast'), 'err'),
  }, icon('send'), h('span', { class: 'hide-sm' }, t('compose')));
  if (!ready) b.append(lockBadge('frozen', t('sendLockedTitle')));
  return b;
}

function buildMain() {
  // ----- the account oval: name + full address + copy, one clear identity -----
  // never a switcher — switching lives only in the avatar circle at the top
  // of the page, so nothing inside the inbox ever jumps between accounts
  // v3.3.4 — the oval is reserved at its real height before the address
  // fetch lands; the old empty 16px placeholder grew to 50px and pushed the
  // search box and the whole inbox card down on every cold load
  ovalEl = h('div', { class: 'acct-oval acct-oval--skel', 'aria-hidden': 'true' },
    h('span', { class: 'skel acct-oval__ava' }),
    h('span', { class: 'acct-oval__txt' },
      h('span', { class: 'skel', style: { width: '84px', height: '11px' } }),
      h('span', { class: 'skel', style: { width: '128px', height: '9px', marginTop: '5px' } })));
  const ovalRow = h('div', { class: 'mail__ovalrow' },
    ovalEl,
    h('div', { class: 'row', style: { gap: '5px' } },
      composeBtn(),
      h('button', { class: 'icon-btn', title: t('navAddresses'), 'aria-label': t('navAddresses'), 'aria-expanded': 'false', onclick: (e) => { const open = !document.querySelector('.mail')?.classList.contains('show-sidebar'); setDrawer(open); e.currentTarget.setAttribute('aria-expanded', String(open)); }, dataset: { mobile: 'menu' } }, icon('menu')),
    ));

  const searchClear = h('button', {
    class: 'mail__searchclear', type: 'button', title: t('searchClear'), 'aria-label': t('searchClear'), hidden: true,
    onclick: () => {
      searchInput.value = ''; search = ''; searchClear.hidden = true;
      emails = []; listEnd = false; lastTotal = 0; loadEmails(true); searchInput.focus();
    },
  }, icon('x'));
  const searchInput = h('input', {
    class: 'input mail__search', type: 'search', placeholder: t('searchHintShort'), title: t('searchHint'),
    autocomplete: 'off', enterkeyhint: 'search',
    oninput: (e) => {
      search = e.target.value.trim();
      searchClear.hidden = !searchInput.value;
      // v3.2.5 — a new query is a new world: the loaded pages belong to the
      // previous query and are dropped before the fetch (deep scroll from the
      // old results must never bleed into the new ones)
      emails = [];
      listEnd = false;
      lastTotal = 0;
      clearTimeout(searchInput._t); searchInput._t = setTimeout(() => loadEmails(true), 350);
    },
  });
  // Escape surrenders the search: one press wipes the query and hands the
  // list back — no hunting for a little x with the keyboard already there
  searchInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (searchInput.value) { searchInput.value = ''; search = ''; searchClear.hidden = true; loadEmails(true); }
    searchInput.blur();
  });
  const searchWrap = h('div', { class: 'mail__searchwrap' }, icon('search', 'mail__searchicn'), searchInput, searchClear);

  // ----- filter chips + sort (the Gmail-style list header) -----
  filterBarEl = h('div', { class: 'mail-filters', role: 'tablist', 'aria-label': t('filterBy') });
  // v3.3.4 round 4 — the sort key moved to the toolbar: sitting beside the
  // chips it covered the last chip on every phone width. The chips now own
  // the full row, and the sort key keeps its own fixed slot in the toolbar.
  sortBtnEl = h('button', { class: 'icon-btn mail-sortbtn', type: 'button', title: t('sortBy'), 'aria-label': t('sortBy'), onclick: () => openSortMenu(sortBtnEl) });
  const filtersRow = h('div', { class: 'mail-filtersrow' }, filterBarEl);
  filterSig = '';
  drawFilters();

  // ----- the one card the whole inbox lives in -----
  // bulk selection exists for those who may act on it — a guest with no
  // star/archive/delete permission never sees the checkbox machinery
  barMeta = h('span', { class: 'inbox-bar__meta', hidden: true });
  const bulkable = can('star') || can('archive') || can('delete');
  const allBox = bulkable ? h('button', {
    class: 'inbox-selbox', title: t('selectAll'), 'aria-label': t('selectAll'),
    onclick: () => toggleSelectAll(),
  }) : null;
  barEl = h('div', { class: 'inbox-bar' },
    allBox,
    h('button', { class: 'icon-btn', title: t('refresh'), 'aria-label': t('refresh'), onclick: (e) => { e.currentTarget.querySelector('svg')?.classList.add('spin'); loadEmails(true); loadAddresses(true); setTimeout(() => document.querySelector('.inbox-bar .icon-btn svg.spin')?.classList.remove('spin'), 700); } }, icon('refresh')),
    bulkable ? h('button', { class: 'icon-btn mail__selmode', title: t('islandSelect'), 'aria-label': t('islandSelect'), onclick: () => { selecting = !selecting; vibrate(6); syncSelectionUI(); if (selecting) toast(t('selHint'), 'ok', 2200); } }, icon('check')) : null,
    h('span', { class: 'autodot', title: t('autoRefreshOn') }, ''),
    h('span', { class: 'inbox-bar__sp' }),
    sortBtnEl,
    barMeta);

  bulkBarEl = h('div', { class: 'inbox-bulk hidden' });
  statusEl = h('div', { class: 'inbox-status hidden' }, h('span', { class: 'inbox-status__spin' }, icon('refresh')), h('span', {}, t('inboxStillLoading')));
  listScroll = h('div', { class: 'inbox-card__list', id: 'email-list' });

  const card = h('section', { class: 'inbox-card glass' }, barEl, bulkBarEl, statusEl, listScroll);
  attachPullToRefresh(card);
  const sec = h('section', { class: 'mail__main' }, ovalRow, searchWrap, filtersRow, card);
  return sec;
}

// ---------- filter chips + sort menu (v3.3.4 round 3) ----------
const FILTERS = [
  { id: 'all', key: 'filterAll', icon: 'inbox' },
  { id: 'unread', key: 'filterUnread', icon: 'mail' },
  { id: 'starred', key: 'filterStarred', icon: 'star' },
  { id: 'att', key: 'filterAtt', icon: 'paperclip' },
];
const SORTS = ['newest', 'oldest', 'sender', 'unread'];

function openSortMenu(anchor) {
  vibrate(4);
  dropdown(anchor, SORTS.map((s) => ({
    icon: sortBy === s ? 'check' : 'columns',
    label: t(`sort_${s}`),
    fn: () => { sortBy = s; try { localStorage.setItem('cmail_sort', s); } catch { /* private */ } drawFilters(); drawList(); },
  })));
}

// counts come from the box cut (before the filter) so every chip carries its
// own honest number; the bar only repaints when something really changed
function drawFilters() {
  // no isConnected gate: the chips paint with the shell (zero count at first)
  // so the bar never grows from 0 to 40px after the data lands — no shift
  if (!filterBarEl) return;
  const base = boxEmails();
  const counts = {
    all: base.length,
    unread: base.filter((x) => !x.is_read && x.direction !== 'out').length,
    starred: base.filter((x) => !!x.starred).length,
    att: base.filter((x) => !!x.has_att).length,
  };
  const sig = `${filter}|${sortBy}|${counts.all}|${counts.unread}|${counts.starred}|${counts.att}|${lang}`;
  if (sig === filterSig) return;
  filterSig = sig;
  clear(filterBarEl);
  for (const f of FILTERS) {
    const on = filter === f.id;
    filterBarEl.append(h('button', {
      class: `mail-filter ${on ? 'is-on' : ''}`, type: 'button', role: 'tab', 'aria-selected': String(on), dataset: { filter: f.id },
      onclick: () => {
        if (filter === f.id) return;
        filter = f.id; vibrate(5);
        filterSig = ''; drawFilters(); drawList(); drawBar();
        listScroll?.scrollTo({ top: 0 });
      },
    }, icon(f.icon), h('span', { class: 'mail-filter__t' }, t(f.key)), h('span', { class: 'mail-filter__n' }, String(counts[f.id] ?? 0))));
    filterBarEl.lastChild.title = t(f.key);
  }
  if (sortBtnEl) {
    clear(sortBtnEl);
    sortBtnEl.title = `${t('sortBy')}: ${t(`sort_${sortBy}`)}`;
    sortBtnEl.setAttribute('aria-label', sortBtnEl.title);
    sortBtnEl.append(icon('columns'), h('span', { class: 'mail-sortbtn__t' }, t(`sort_${sortBy}`)), icon('chevron', 'mail-sortbtn__chev'));
  }
}

// ---------- pull-to-refresh — the thumb's own refresh button ----------
// at the very top of the list, pulling down stretches a springy indicator;
// release past the mark and the box re-loads with a haptic tick. Horizontal
// gestures (the row swipes) and mid-list scrolls never trigger it.
function attachPullToRefresh(host) {
  const el = h('div', { class: 'ptr', 'aria-hidden': 'true' }, icon('refresh'));
  host.append(el);
  let y0 = 0, x0 = 0, dy = 0, pulling = false, armed = false, busy = false;
  const spring = (to, withTransition = true) => {
    listScroll.style.transition = withTransition ? 'transform .34s var(--spring)' : 'none';
    listScroll.style.transform = to ? `translateY(${to}px)` : '';
    if (withTransition) setTimeout(() => { listScroll.style.transition = ''; }, 360);
  };
  listScroll.addEventListener('touchstart', (e) => {
    if (busy || selecting || selected.size) { pulling = false; return; }
    if (listScroll.scrollTop > 2) { pulling = false; return; }
    const t0 = e.touches[0];
    y0 = t0.clientY; x0 = t0.clientX; dy = 0; pulling = true; armed = false;
  }, { passive: true });
  listScroll.addEventListener('touchmove', (e) => {
    if (!pulling || busy) return;
    const t0 = e.touches[0];
    const my = t0.clientY - y0, mx = t0.clientX - x0;
    if (Math.abs(mx) > Math.abs(my) + 6) { pulling = false; el.classList.remove('is-armed', 'is-ready'); spring(0); return; }
    dy = Math.max(0, my);
    if (dy <= 2) { el.classList.remove('is-armed', 'is-ready'); return; }
    el.classList.add('is-armed');
    el.classList.toggle('is-ready', dy > 72);
    armed = dy > 72;
    el.style.transform = `translateY(${Math.min(dy, 130) * 0.42 - 26}px)`;
    spring(dy * 0.38, false);
    if (dy > 72 && !el._b) { el._b = true; vibrate(10); }
    if (dy <= 72) el._b = false;
  }, { passive: true });
  const done = () => {
    if (!pulling) return;
    pulling = false;
    el.style.transform = '';
    if (armed && !busy) {
      busy = true; armed = false; el._b = false;
      el.classList.add('is-spin');
      el.classList.remove('is-ready');
      vibrate([10, 40, 10]);
      spring(24, false);
      Promise.resolve(loadEmails(true)).finally(() => {
        busy = false;
        spring(0);
        setTimeout(() => el.classList.remove('is-spin', 'is-armed', 'is-ready'), 240);
      });
    } else {
      spring(0);
      setTimeout(() => el.classList.remove('is-armed', 'is-ready'), 180);
    }
  };
  listScroll.addEventListener('touchend', done, { passive: true });
  listScroll.addEventListener('touchcancel', done, { passive: true });
}

// paint the account oval from the live account — name + full address + copy
function drawOval() {
  if (!ovalEl?.isConnected) return;
  const el = clear(ovalEl);
  ovalEl.classList.remove('acct-oval--skel');
  ovalEl.removeAttribute('aria-hidden');
  const a = activeAccount();
  if (!a) { el.append(h('span', { class: 'acct-oval__none muted' }, t('noAccountsYet'))); return; }
  const locked = a.kind === 'temp' && !tempAuthorized(a.id);
  el.append(
    h('span', { class: 'email-row__ava acct-oval__ava', style: { background: avatarColor(a.address) } }, (a.label || a.address).slice(0, 1).toUpperCase()),
    h('span', { class: 'acct-oval__txt' },
      h('b', { class: 'acct-oval__name' }, a.label || localPart(a.address)),
      h('span', { class: 'acct-oval__addr mono' }, a.address)),
    a.kind === 'temp' ? lockBadge(locked ? 'frozen' : 'flame', locked ? t('vaultFrozen') : t('vaultFlame')) : '',
    h('button', { class: 'icon-btn acct-oval__copy', title: t('copyAddress'), 'aria-label': t('copyAddress'), onclick: async (e) => { e.stopPropagation(); await copyText(a.address); toast(t('copied'), 'ok', 1200); } }, icon('copy')),
    a.unread > 0 ? h('span', { class: 'acct-oval__badge' }, a.unread > 99 ? '99+' : String(a.unread)) : '');
}

// the toolbar: select-all box, refresh, breathing auto-refresh dot, counters
function drawBar() {
  if (!barEl?.isConnected) return;
  drawFilters();
  const allBox = barEl.querySelector('.inbox-selbox');
  const vis = visibleEmails().filter((x) => !x.expired);
  const sel = vis.filter((x) => selected.has(x.id)).length;
  if (allBox) {
    allBox.classList.toggle('is-on', vis.length > 0 && sel === vis.length);
    allBox.classList.toggle('is-part', sel > 0 && sel < vis.length);
  }
  clear(barMeta);
  // v3.3.4 — no "0 messages" placeholder before the first page lands: the
  // counter would then grow and reflow the bar; hide it while the list is
  // still on its first (or account-switch) load
  const pending = !emails.length && (listLoading || !listSig);
  if (pending) {
    // reserve the slot; content arrives with the list
  } else if (selected.size) {
    barMeta.append(h('b', {}, String(selected.size)), ' ' + t('selectedN'));
  } else if (box !== 'inbox') {
    // inside a cut (sent · starred · noted · unread · a user folder) the
    // counter speaks for the box you are actually looking at — never the
    // account totals, which belong to the All-mail view alone
    const label = box === 'unread' ? t('unread')
      : box === 'sent' ? t('railSent')
      : box === 'starred' ? t('starred')
      : box === 'noted' ? t('noted')
      : (folders.find((f) => `f:${f.id}` === box)?.name ?? t('folders'));
    barMeta.append(h('b', {}, String(vis.length)), ' ' + label);
  } else {
    // outgoing mail is never "unread" — the badge counts incoming only,
    // the same way the sidebar rail counts it
    const unread = emails.filter((x) => !x.is_read && x.direction !== 'out').length;
    barMeta.append(
      h('span', { class: 'inbox-bar__count' }, `${emails.length} ${t('acctMails')}`),
      unread > 0 ? h('span', { class: 'inbox-bar__warm' }, `· ${unread} ${t('unread')}`) : '',
      // v3.2.5 — the one-tap sweep: everything unread in this account's world
      unread > 0 ? h('button', { class: 'btn btn--sm btn--ghost inbox-bar__markall', onclick: markAllRead }, icon('check'), h('span', { class: 'hide-sm' }, t('markAllRead'))) : '');
  }
  // v3.3.4 — an empty meta node used to take width and then grow, shrinking
  // the icon buttons beside it; hide it until it has content (new content is
  // not counted as a layout shift) and keep the buttons from shrinking
  barMeta.hidden = !barMeta.childNodes.length;
}

// one honest sweep over the whole scoped world (v3.2.5) — the server does
// the UPDATE in a single statement, the list repaints from truth
async function markAllRead() {
  try {
    const r = await api.post('/api/emails/read-all', { address_id: state.currentAddressId });
    toast(`${t('markAllRead')} · ${r.updated ?? 0}`, 'ok', 1600);
    loadEmails(true);
    loadAddresses();
  } catch (e) { toast(errText(e), 'err'); }
}

// select-all — one box, like the big clients: click once selects the
// visible rows, click again releases them
// v3.3.5 — selection never rebuilds the list: rows flip their class and
// checkbox in place, the bulk strip overlays the toolbar (no height change),
// and the scroll position stays exactly where the reader left it.
function setRowSelected(row, on) {
  if (!row) return;
  row.classList.toggle('is-selected', !!on);
  const box = row.querySelector('.select-box');
  if (box) box.setAttribute('aria-checked', String(!!on));
}

function syncSelectionUI() {
  document.querySelector('.mail')?.classList.toggle('is-selecting', selecting || selected.size > 0);
  for (const r of listScroll?.querySelectorAll('.email-row') ?? []) setRowSelected(r, selected.has(r.dataset.id));
  drawBulkBar();
  drawBar();
}

function clearSelection() {
  selected.clear();
  selecting = false;
  syncSelectionUI();
}

function toggleSelectAll() {
  const vis = visibleEmails().filter((x) => !x.expired);
  const every = vis.length && vis.every((x) => selected.has(x.id));
  vis.forEach((x) => { if (every) selected.delete(x.id); else selected.add(x.id); });
  selecting = selected.size > 0;
  vibrate(5);
  syncSelectionUI();
}

function drawBulkBar() {
  const bar = bulkBarEl;
  if (!bar?.isConnected) return;
  if (!selected.size) { bar.classList.add('hidden'); clear(bar); return; }
  bar.classList.remove('hidden');
  clear(bar);
  // one read key that tells the truth for this selection: every chosen
  // letter already read → the key offers “mark as unread”; otherwise it
  // offers “mark as read” (a mixed or unread selection becomes read)
  const chosen = emails.filter((x) => selected.has(x.id));
  const allRead = chosen.length > 0 && chosen.every((x) => x.is_read);
  bar.append(
    h('span', { class: 'chip is-on' }, `${selected.size}`),
    // delete leads the bar — the action people pick must be the first one
    // there (a guest without the delete permission never sees it)
    can('delete') ? h('button', { class: 'chip chip--danger', dataset: { act: 'delete' }, onclick: () => confirmEmailDelete(selected.size, state.currentAddressId, () => bulkAction('delete'), true, t('deleteSelConfirm')) }, icon('trash'), t('deleteSel')) : '',
    can('archive') ? h('button', { class: 'chip', dataset: { act: 'move' }, onclick: () => bulkMoveModal() }, icon('archive'), t('moveTo')) : '',
    h('button', { class: 'chip', dataset: { act: 'all' }, onclick: () => toggleSelectAll() }, icon('check'), t('selectAll')),
    h('button', { class: 'chip', dataset: { act: allRead ? 'unread' : 'read' }, onclick: () => bulkAction(allRead ? 'unread' : 'read') }, icon(allRead ? 'mail' : 'eye'), allRead ? t('markUnread') : t('markSelRead')),
    h('button', { class: 'chip', dataset: { act: 'clear' }, onclick: () => { vibrate(5); clearSelection(); } }, icon('x'), t('clearSel')),
  );
}

async function bulkAction(action, fid) {
  const ids = [...selected];
  if (!ids.length) return;
  if (action === 'delete') {
    // v3.2.5 — the bulk delete is optimistic with a real undo window: the
    // rows leave the screen at once, the server statement waits 6 s
    vibrate([10, 40, 10]);
    const goneMap = new Map(emails.filter((x) => ids.includes(x.id)).map((x) => [x.id, x]));
    const restore = () => {
      emails = emails.concat([...goneMap.values()]);
      drawList(); drawSidebar(); drawBar();
    };
    emails = emails.filter((x) => !ids.includes(x.id));
    selected.clear();
    selecting = false;
    drawList(); drawSidebar(); drawBar(); drawBulkBar();
    const timer = setTimeout(async () => {
      try {
        await api.post('/api/emails/bulk', { ids, action });
        loadAddresses();
      } catch (e) {
        restore();
        toast(errText(e), 'err');
      }
    }, 6000);
    toast(t('deletedN'), 'ok', 6000, { label: t('undo'), fn: () => { clearTimeout(timer); restore(); } });
    return;
  }
  const readToggle = action === 'read' || action === 'unread';
  const on = action === 'read' ? 1 : 0;
  // optimistic: the chosen rows and the counters flip at once; a failed
  // request rolls them back to the server's truth
  const before = readToggle ? emails.filter((x) => ids.includes(x.id)).map((x) => [x, x.is_read]) : [];
  if (readToggle) {
    for (const [em] of before) em.is_read = on;
    for (const r of listScroll?.querySelectorAll('.email-row') ?? []) {
      if (ids.includes(r.dataset.id)) r.classList.toggle('is-unread', !on);
    }
  }
  const refilter = readToggle && (box === 'unread' || filter === 'unread' || sortBy === 'unread');
  const done = () => {
    selected.clear();
    selecting = false;
    if (refilter) drawList();
    syncSelectionUI();
  };
  if (readToggle) done();
  try {
    await api.post('/api/emails/bulk', { ids, action, folder_id: fid });
    toast(t('saved'), 'ok', 1400);
    if (!readToggle) done();
    // unread badges, per-account counts and the list itself stay honest
    loadAddresses(true);
  } catch (e) {
    if (readToggle) {
      for (const [em, was] of before) em.is_read = was;
      for (const r of listScroll?.querySelectorAll('.email-row') ?? []) {
        const prev = before.find(([em]) => em.id === r.dataset.id)?.[1];
        if (prev !== undefined) r.classList.toggle('is-unread', !prev);
      }
      drawBar();
    } else {
      drawBulkBar();
    }
    toast(errText(e), 'err');
  }
}

// v3.2.5 — one letter leaves the screen at once; the DELETE request itself
// waits 6 s, and the toast's Undo puts it back exactly where it came from.
// Hard delete stays a server fact — a slip just never becomes permanent.
function optimisticDelete(em) {
  const at = emails.findIndex((x) => x.id === em.id);
  const gone = at >= 0 ? emails.splice(at, 1)[0] : em;
  selected.delete(gone.id);
  if (cursorIdx >= visibleEmails().length) cursorIdx = visibleEmails().length - 1;
  drawList(); drawSidebar(); drawBar(); drawBulkBar();
  const back = () => {
    clearTimeout(timer);
    const idx = Math.min(at < 0 ? emails.length : at, emails.length);
    emails.splice(idx, 0, gone);
    drawList(); drawSidebar(); drawBar();
  };
  vibrate([10, 40, 10]);
  const timer = setTimeout(async () => {
    try { await api.del(`/api/emails/${gone.id}`); loadAddresses(); }
    catch (e) { back(); toast(errText(e), 'err'); }
  }, 6000);
  toast(t('deletedN'), 'ok', 6000, { label: t('undo'), fn: back });
}

// the bulk “move to folder” picker — one tap files the whole selection
function bulkMoveModal() {
  if (!folders.length) { folderManager(); return; }
  let m = null;
  m = modal({
    title: t('moveTo'), iconName: 'folder',
    body: [h('div', { class: 'menu-stack' },
      folders.map((f) => h('button', { class: 'btn menu-act', onclick: () => { m.close(); bulkAction('move', f.id); } },
        h('span', { class: `fdot fdot--${f.color || 'amber'}` }, ''), f.name)))],
    footer: [h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('cancel'))],
  });
}

// ---------- folder manager: create / rename / rule / delete, all per account ----------
const FOLDER_COLORS = ['amber', 'mint', 'sky', 'rose', 'violet'];

function folderManager() {
  const list = h('div', { class: 'fm-list' });
  const nameIn = h('input', { class: 'input', placeholder: t('folderName'), maxlength: 40 });
  const create = async () => {
    const name = nameIn.value.trim();
    if (!name) { nameIn.focus(); return; }
    try {
      await api.post('/api/mail-folders', { address_id: state.currentAddressId, name });
      nameIn.value = '';
      await loadFolders(true);
      drawRows();
      toast(t('saved'), 'ok', 1200);
    } catch (e) { toast(errText(e)?.includes('folder_limit') ? t('folderLimit') : errText(e), 'err'); }
  };
  nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); create(); } });

  function drawRows() {
    clear(list);
    if (!folders.length) list.append(h('div', { class: 'small muted', style: { padding: '4px 2px 10px' } }, t('noFolders')));
    for (const f of folders) {
      const nm = h('input', { class: 'input', value: f.name, maxlength: 40 });
      const rule = h('input', { class: 'input ltr', value: f.sort_from ?? '', placeholder: 'news, updates, bills…' });
      const dot = h('button', { class: `fdot fdot--btn fdot--${f.color || 'amber'}`, title: t('folderRule'), onclick: async () => {
        const next = FOLDER_COLORS[(FOLDER_COLORS.indexOf(f.color || 'amber') + 1) % FOLDER_COLORS.length];
        try { await api.patch(`/api/mail-folders/${f.id}`, { color: next }); f.color = next; drawRows(); drawSidebar(); } catch (e) { toast(errText(e), 'err'); }
      } });
      const row = h('div', { class: 'fm-row' },
        dot,
        h('div', { class: 'fm-row__fields' },
          h('div', { class: 'fm-row__line' }, nm, h('span', { class: 'fm-row__n' }, `${f.count ?? 0} ${t('acctMails')}`)),
          h('div', { class: 'small muted', style: { margin: '4px 0 3px' } }, t('folderRule')),
          rule),
        h('button', { class: 'icon-btn', title: t('delete'), 'aria-label': t('delete'), onclick: () => confirmBox(t('folderDeleteConfirm'), async () => {
          try {
            await api.del(`/api/mail-folders/${f.id}`);
            if (box === `f:${f.id}`) { box = 'inbox'; drawList(); drawBar(); }
            await loadFolders(true);
            drawRows();
            toast(t('deletedN'), 'ok', 1300);
          } catch (e) { toast(errText(e), 'err'); }
        }) }, icon('trash')));
      let t1 = null;
      nm.addEventListener('input', () => { clearTimeout(t1); t1 = setTimeout(async () => {
        try { await api.patch(`/api/mail-folders/${f.id}`, { name: nm.value.trim() || f.name }); f.name = nm.value.trim() || f.name; drawSidebar(); } catch (e) { toast(errText(e), 'err'); }
      }, 600); });
      let t2 = null;
      rule.addEventListener('input', () => { clearTimeout(t2); t2 = setTimeout(async () => {
        try { await api.patch(`/api/mail-folders/${f.id}`, { sort_from: rule.value }); f.sort_from = rule.value; } catch (e) { toast(errText(e), 'err'); }
      }, 600); });
      list.append(row);
    }
  }
  drawRows();

  const m = modal({
    title: t('folderManage'), iconName: 'folder', wide: true,
    body: [
      h('div', { class: 'field' }, h('label', {}, t('folderNew')), h('div', { class: 'row' }, nameIn, h('button', { class: 'btn btn--primary', onclick: create }, icon('plus'), t('create')))),
      h('div', { class: 'small muted', style: { margin: '0 0 10px' } }, t('folderRuleHint')),
      list,
    ],
    footer: [h('span', { style: { flex: '1' } }), h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('done'))],
  });
}

const cacheKey = () => `${state.currentAddressId ?? ''}|${box}|${search}`;

// v3.2.5 — the inbox finally pages: the first 80 rows paint fast, and an
// IntersectionObserver sentinel at the bottom pulls "older mail" page by
// page (offset-based — the server has answered offset queries since
// forever). Deep scroll survives background refreshes: the fresh page
// merges ON TOP of the already-loaded rows instead of replacing them.
async function loadEmails(silent, append = false) {
  if (!state.currentAddressId) {
    emails = []; listLoading = false; listError = null; listEnd = false; loadingMore = false;
    hideSlow(); drawList(); drawSidebar(); drawBar(); return;
  }
  // racing loads (fast clicks, auto-refresh, account switches) — only the
  // newest request may paint the list; older responses bail out silently
  const seq = ++listSeq;
  if (!document.body.contains(listScroll ?? document.body)) return;
  // Gmail-speed first paint: whatever this box answered with last time is
  // already on screen before the network even wakes up
  if (!append && !silent && !emails.length && listCache.has(cacheKey())) {
    emails = listCache.get(cacheKey());
    listLoading = false; listError = null;
    drawList(); drawSidebar(); drawBar();
  }
  if (append) {
    if (listEnd || loadingMore) return;
    loadingMore = true;
    drawList(); // the sentinel reveals its own spinner
  } else if (!silent) {
    listLoading = true; listError = null;
    if (!emails.length) drawList();
    drawBar();
  }
  if (!append) {
    // even a background refresh tells the truth when it drags on —
    // the status strip (and the top bar) appear, the old rows stay put
    showSlow();
  }
  const PAGE = 80;
  try {
    const params = new URLSearchParams({ limit: String(PAGE) });
    params.set('address_id', state.currentAddressId);
    if (search) params.set('q', search);
    if (append) params.set('offset', String(emails.length));
    const r = await api.get(`/api/emails?${params}`);
    if (seq !== listSeq || !document.body.contains(listScroll ?? document.body)) return;
    if (append) loadingMore = false;
    // the total only arrives on page 0 — deeper pages answer with the honest
    // -1 ("unknown") and the last page reveals the end by being short
    if (typeof r.total === 'number' && r.total >= 0) lastTotal = r.total;
    // the suspended share: the room freezes (idempotent) with the reason and
    // the remaining time on the card; when the admin unsuspends or re-assigns
    // mailboxes, it melts and the guest gets the hello toast — no reload
    if (state.user?.share && typeof r.suspended === 'boolean') {
      if (r.suspended) { shareFrozenSeen = true; shareFrozen(state.user.share); }
      else if (shareFrozenSeen) { shareFrozenSeen = false; shareUnfrozen(true); }
    }
    const fresh = r.emails ?? [];
    if (append) {
      // stitch the older page onto what is on screen (ids can repeat across
      // concurrent arrival — deduped by id)
      const have = new Set(emails.map((x) => x.id));
      emails = emails.concat(fresh.filter((x) => !have.has(x.id)));
      listEnd = fresh.length < PAGE;
      listLoading = false; listError = null;
      hideSlow();
      drawList(); drawBar();
      return;
    }
    // auto-refresh detection: the newest id changed without any user action —
    // the dynamic island announces the arrival the moment it lands
    if (silent && fresh.length && !search) {
      if (lastFirstId && fresh[0].id !== lastFirstId) {
        newFlashId = fresh[0].id;
        const m = fresh[0];
        const seen = sessionStorage.getItem('cmail_seen_mail') ?? '';
        if (m.direction !== 'out' && m.id !== seen && Date.now() - (m.received_at ?? 0) < 120_000) {
          sessionStorage.setItem('cmail_seen_mail', m.id);
          island.arrived(m);
        }
      }
      lastFirstId = fresh[0].id;
    }
    if (silent && emails.length > PAGE) {
      // deep scroll: the fresh first page merges on top, the loaded older
      // rows stay in place — a background refresh never truncates the list
      const have = new Set(fresh.map((x) => x.id));
      emails = fresh.concat(emails.filter((x) => !have.has(x.id)));
    } else {
      emails = fresh;
      listEnd = fresh.length < PAGE;
      if (!search) lastFirstId = fresh[0]?.id ?? null;
    }
    if (listCache.has(cacheKey())) listCache.delete(cacheKey());
    listCache.set(cacheKey(), fresh);
    while (listCache.size > LIST_CACHE_MAX) listCache.delete(listCache.keys().next().value);
    listLoading = false; listError = null;
    hideSlow();
    if (cursorIdx >= visibleEmails().length) cursorIdx = visibleEmails().length - 1;
    // a silent refresh that saw nothing new never repaints — the rows, the
    // scroll position and any hover state survive untouched (no flicker)
    const sig = JSON.stringify(emails.map((x) => [x.id, x.is_read, x.starred, x.folder_id, x.subject, x.preview, x.direction, x.has_note]));
    if (!(silent && sig === listSig)) drawList();
    listSig = sig;
    drawSidebar();
    drawBar();
  } catch (e) {
    if (seq !== listSeq) return;
    if (append) { loadingMore = false; hideSlow(); return; } // the sentinel retries on the next tap
    hideSlow();
    if (silent) return; // a background refresh never wipes a good list
    listLoading = false;
    listError = errText(e);
    drawList();
    drawBar();
  }
}

// the status strip only appears when a load really drags on —
// a blink of loading must never flash a spinner in the user's face
function showSlow() {
  clearTimeout(slowT);
  slowT = setTimeout(() => statusEl?.classList.remove('hidden'), 900);
}
function hideSlow() {
  clearTimeout(slowT);
  statusEl?.classList.add('hidden');
}

// the box cut alone — fixed folders cut client-side, user folders file by id
function boxEmails() {
  if (box.startsWith('f:')) { const fid = box.slice(2); return emails.filter((x) => x.folder_id === fid); }
  if (box === 'unread') return emails.filter((x) => !x.is_read && x.direction !== 'out');
  if (box === 'sent') return emails.filter((x) => x.direction === 'out');
  if (box === 'starred') return emails.filter((x) => x.starred);
  if (box === 'noted') return emails.filter((x) => x.has_note);
  return emails;
}

function matchesFilter(x, f) {
  if (f === 'unread') return !x.is_read && x.direction !== 'out';
  if (f === 'starred') return !!x.starred;
  if (f === 'att') return !!x.has_att;
  if (f === 'noted') return !!x.has_note;
  return true;
}

function sortEmails(list) {
  const arr = [...list];
  if (sortBy === 'oldest') arr.sort((a, b) => (a.received_at ?? 0) - (b.received_at ?? 0));
  else if (sortBy === 'sender') arr.sort((a, b) => String(a.from_name || a.from_addr || '').localeCompare(String(b.from_name || b.from_addr || ''), undefined, { sensitivity: 'base' }));
  else if (sortBy === 'unread') arr.sort((a, b) => (Number(!!a.is_read) - Number(!!b.is_read)) || ((b.received_at ?? 0) - (a.received_at ?? 0)));
  else arr.sort((a, b) => (b.received_at ?? 0) - (a.received_at ?? 0));
  return arr;
}

// the visible cut of the box + the active filter chip, in the chosen order
function visibleEmails() {
  const base = boxEmails().filter((x) => matchesFilter(x, filter));
  if (filter === 'all' && sortBy === 'newest') return base;
  return sortEmails(base);
}

function drawList() {
  if (!listScroll?.isConnected) return;   // stale render — touch nothing
  if (moreIO) { moreIO.disconnect(); moreIO = null; }
  // the reader's place survives the repaint — a refresh never throws the
  // user's scroll back to the top, and a new letter inserted above keeps the
  // same row under the eye (anchor by id instead of a raw scrollTop, which
  // jumped by one row height whenever the list grew at the top)
  const keep = listScroll.scrollTop;
  // measured BEFORE the rows are removed — a repaint over an existing list
  // must never replay the one-time staggered entrance (that animation is
  // what made a plain selection click look like the page jumped)
  const hadRows = !!listScroll.querySelector('.email-row');
  const oldBox = listScroll.getBoundingClientRect();
  let anchorId = null;
  let anchorOff = 0;
  for (const r of listScroll.querySelectorAll('.email-row')) {
    const rb = r.getBoundingClientRect();
    if (rb.bottom > oldBox.top + 1) {
      anchorId = r.dataset.id || null;
      anchorOff = rb.top - oldBox.top;
      break;
    }
  }
  const list = clear(listScroll);
  document.querySelector('.mail')?.classList.toggle('is-selecting', selecting || selected.size > 0);
  const center = (inner) => h('div', { class: 'inbox-card__center' }, inner);

  // ----- no accounts at all: the honest door in -----
  if (!state.addresses?.length) {
    list.append(center(h('div', { class: 'empty' }, icon('mail'),
      h('div', { class: 'empty__t' }, t('noAccountsYet')),
      h('div', { class: 'empty__d' }, t('noAccountsSub')),
      state.user?.role === 'share' ? '' : h('button', { class: 'btn btn--primary mt-2', onclick: () => createAddressModal(() => loadAddresses()) }, icon('plus'), t('acctNew')))));
    return;
  }

  // ----- no account picked: point at the avatar circle up top -----
  if (!state.currentAddressId) {
    list.append(center(h('div', { class: 'empty' }, h('span', { class: 'empty__point' }, icon('user')),
      h('div', { class: 'empty__t' }, t('noAcctPicked')),
      h('div', { class: 'empty__d' }, t('noAcctPickedSub')))));
    cursorIdx = -1;
    return;
  }

  // ----- first paint: skeleton rows that breathe (exact final row height) -----
  if (listLoading && !emails.length) {
    for (let i = 0; i < 9; i++) list.append(skelRow(i));
    cursorIdx = -1;
    return;
  }

  // ----- a load that failed: say so, with a way back -----
  if (listError) {
    list.append(center(h('div', { class: 'empty' }, icon('mail'),
      h('div', { class: 'empty__t' }, t('loadFail')),
      h('div', { class: 'empty__d' }, listError),
      h('button', { class: 'btn btn--primary mt-2', onclick: () => loadEmails() }, icon('refresh'), t('retry')))));
    cursorIdx = -1;
    return;
  }

  const visible = visibleEmails();
  if (!visible.length) {
    // an empty folder, an empty user folder and a search that found nothing
    // deserve different words
    if (search) {
      list.append(center(h('div', { class: 'empty' }, icon('search'),
        h('div', { class: 'empty__t' }, t('noMatch')),
        h('div', { class: 'empty__d' }, t('noMatchSub')),
        h('button', { class: 'btn btn--sm mt-2', onclick: () => { search = ''; const si = document.querySelector('.mail__search'); if (si) si.value = ''; const sc = document.querySelector('.mail__searchclear'); if (sc) sc.hidden = true; emails = []; loadEmails(true); } }, icon('x'), t('searchClear')))));
    } else if (filter !== 'all') {
      const fmap = { unread: ['mail', 'emptyUnreadT', 'emptyUnreadD'], starred: ['star', 'emptyStarredT', 'emptyStarredD'], att: ['paperclip', 'emptyAttT', 'emptyAttD'], noted: ['note', 'emptyNotedT', 'emptyNotedD'] };
      const [icn, tk, dk] = fmap[filter] ?? ['inbox', 'noEmails', 'noEmailsSub'];
      list.append(center(h('div', { class: 'empty' }, icon(icn),
        h('div', { class: 'empty__t' }, t(tk)), h('div', { class: 'empty__d' }, t(dk)),
        h('button', { class: 'btn btn--sm mt-2', onclick: () => { filter = 'all'; filterSig = ''; drawFilters(); drawList(); drawBar(); } }, icon('inbox'), t('filterAll')))));
    } else if (box.startsWith('f:')) {
      list.append(center(h('div', { class: 'empty' }, icon('folder'),
        h('div', { class: 'empty__t' }, t('folderEmpty')), h('div', { class: 'empty__d' }, t('folderEmptySub')))));
    } else {
      list.append(center(h('div', { class: 'empty' }, icon(box === 'inbox' ? 'inbox' : box === 'starred' ? 'star' : box === 'noted' ? 'note' : 'mail'),
        h('div', { class: 'empty__t' }, t('noEmails')), h('div', { class: 'empty__d' }, t('noEmailsSub')))));
    }
    cursorIdx = -1;
    return;
  }
  // rows that arrive after a skeleton (or an empty hand-off) get the one-time
  // staggered entrance — repaints from background refreshes stay perfectly still
  visible.forEach((em, i) => {
    const row = emailRow(em);
    if (!hadRows) row.style.setProperty('--i', String(i));
    if (i === cursorIdx) row.classList.add('is-cursor');
    if (newFlashId && em.id === newFlashId && i === 0) row.classList.add('is-new');
    list.append(row);
  });
  if (!hadRows) {
    listScroll.classList.add('animate-in');
    setTimeout(() => listScroll.classList.remove('animate-in'), 950);
  }
  listScroll.scrollTop = keep;
  if (anchorId) {
    const ar = [...listScroll.querySelectorAll('.email-row')].find((r) => r.dataset.id === anchorId);
    if (ar) {
      const off = ar.getBoundingClientRect().top - listScroll.getBoundingClientRect().top;
      listScroll.scrollTop = Math.max(0, listScroll.scrollTop + (off - anchorOff));
    }
  }
  if (newFlashId) setTimeout(() => { newFlashId = null; list.querySelector('.swipe-row.is-new')?.classList.remove('is-new'); }, 1600);

  // v3.2.5 — the older-mail sentinel: pages past the first 80 rows load
  // themselves when it scrolls into view (a tap works too — the observer
  // never lies about being optional)
  if (!listEnd && !search && emails.length >= 80) {
    const sentinel = h('button', { class: 'list-more' },
      h('span', { class: 'spin spin--inline', style: { display: loadingMore ? '' : 'none' } }, icon('refresh')),
      h('span', { class: 'list-more__t' }, loadingMore ? t('loadingOlder') : t('loadOlder')));
    sentinel.addEventListener('click', () => loadEmails(false, true));
    list.append(sentinel);
    moreIO = new IntersectionObserver((es) => {
      if (es.some((x) => x.isIntersecting) && !loadingMore && !listEnd) {
        moreIO?.disconnect(); moreIO = null;
        loadEmails(false, true);
      }
    }, { root: listScroll, rootMargin: '480px' });
    moreIO.observe(sentinel);
  }
}

// one shimmering placeholder row — the list announces its exact shape before
// the data arrives: same grid areas, same line heights, same fixed row height
// as a real row, so the swap from skeleton to mail moves nothing at all
function skelRow(i) {
  const w = [96, 72, 120, 64, 88][i % 5];
  return h('div', { class: 'skel-row', 'aria-hidden': 'true' },
    h('span', { class: 'select-box' }),
    h('span', { class: 'skel skel-row__ava' }),
    h('span', { class: 'skel-row__line skel-row__line--1' }, h('span', { class: 'skel', style: { width: `${w}px`, height: '11px' } })),
    h('span', { class: 'skel-row__line skel-row__line--2' },
      h('span', { class: 'skel', style: { width: `${[36, 52, 44, 60, 40][i % 5]}%`, height: '11px' } }),
      h('span', { class: 'skel skel-row__inline' })),
    h('span', { class: 'skel-row__line skel-row__line--3' }, h('span', { class: 'skel', style: { width: `${[62, 80, 70, 54, 74][i % 5]}%`, height: '10px' } })),
    h('span', { class: 'skel-row__end' }, h('span', { class: 'skel', style: { width: '36px', height: '10px' } })));
}

// Gmail-style date column: time today, “yesterday”, short date this year,
// full date before that — cached Intl formatters, one call per row
const _timeFmt = {};
function fmtSmart(ts, opts) {
  const loc = locale();
  const key = `${loc}|${JSON.stringify(opts)}`;
  try { return (_timeFmt[key] ||= new Intl.DateTimeFormat(loc, opts)).format(new Date(ts)); } catch { return ''; }
}
export function smartTime(ts) {
  const d = new Date(ts), now = new Date();
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) {
    return fmtSmart(ts, { hour: '2-digit', minute: '2-digit' });
  }
  const yd = new Date(now); yd.setDate(now.getDate() - 1);
  if (d.getFullYear() === yd.getFullYear() && d.getMonth() === yd.getMonth() && d.getDate() === yd.getDate()) return t('yesterday');
  if (d.getFullYear() === now.getFullYear()) return fmtSmart(ts, { month: 'short', day: 'numeric' });
  return fmtSmart(ts, { year: 'numeric', month: 'short', day: 'numeric' });
}

function emailRow(em) {
  const outgoing = em.direction === 'out';
  const who = outgoing ? (em.to_addr || '—') : (em.from_name || em.from_addr || '?');
  const color = avatarColor(outgoing ? `out:${who}` : em.from_addr);
  const flags = h('div', { class: 'email-row__flags' });
  if (outgoing) flags.append(h('span', { class: 'flag-sent', title: t('flagSentTitle') }, icon('send')));
  if (em.folder_id) {
    const f = folders.find((x) => x.id === em.folder_id);
    flags.append(h('span', { class: `flag-folder fdot fdot--${f?.color || 'amber'}`, title: f?.name ?? '' }, ''));
  }
  if (em.has_note) flags.append(h('span', { class: 'flag-note' }, icon('note')));
  // v3.2.2 — the paperclip is the attachment's own truth now (the list API
  // answers has_att), not a size guess that flagged heavy letters that
  // carried no files at all
  if (em.has_att) flags.append(h('span', { class: 'flag-clip' }, icon('paperclip')));
  if (impHas(em.id)) flags.append(h('span', { class: 'flag-imp', title: t('swipeImportant') }, icon('zap')));

  // bulk selection machinery only exists where an action can follow — a
  // guest with no star/archive/delete permission reads without checkboxes
  const bulkable = can('star') || can('archive') || can('delete');

  // hover quick actions — replace the time slot on pointer devices.
  // every action the credential does not grant is simply not there.
  // v3.2.0 — the star now wears its own truth: an already-starred mail
  // shows the filled amber star in the pill too (the old pill star looked
  // unstarred even when it was), and clicking it flips the row in place
  // instead of repainting the whole list under the pointer — the flicker
  // that made the pill vanish mid-click and the tap land on nothing
  const qaBtns = [];
  const qaStar = can('star') ? h('button', {
    class: `email-row__qa-star ${em.starred ? 'is-on' : ''}`,
    title: t('star'), 'aria-label': t('star'),
  }, icon('star')) : null;
  if (qaStar) qaBtns.push(qaStar);
  if (can('delete')) qaBtns.push(h('button', {
    title: t('delete'), 'aria-label': t('delete'),
    onclick: async (e) => {
      e.stopPropagation(); vibrate([10, 40, 10]);
      confirmEmailDelete(1, em.address_id, () => optimisticDelete(em));
    },
  }, icon('trash')));
  const qa = qaBtns.length ? h('div', { class: 'email-row__qa' }, ...qaBtns) : null;

  // touch: the star lives beside the time — one tap, never opens the mail
  const starSlot = can('star') ? h('button', {
    class: `email-row__star ${em.starred ? 'is-on' : ''}`, title: t('star'), 'aria-label': t('star'),
    onclick: async (e) => {
      e.stopPropagation(); vibrate(6);
      flipStar(em, { qaStar, slot: e.currentTarget });
    },
  }, icon('star')) : null;

  // one honest star flip, shared by every surface (hover pill · time-slot
  // star · keyboard s): PATCH fires once, the row answers instantly, and
  // the list only reloads when membership really changed (the Starred box)
  function flipStar(em, hints = {}) {
    const on = !em.starred;
    em.starred = on ? 1 : 0;
    // paint now — network latency never holds the star hostage
    const paint = (root) => {
      if (!root) return;
      root.classList.toggle('is-on', on);
      root.classList.remove('star-pop'); void root.offsetWidth; root.classList.add('star-pop');
    };
    paint(hints.slot);
    paint(hints.qaStar);
    vibrate(6);
    api.patch(`/api/emails/${em.id}`, { starred: on })
      .then(() => { if (box === 'starred' || filter === 'starred') { filterSig = ''; drawFilters(); drawList(); drawBar(); } })
      .catch((err) => { em.starred = on ? 0 : 1; paint(hints.slot); paint(hints.qaStar); toast(errText(err), 'err'); });
  }
  if (qaStar) qaStar.addEventListener('click', (e) => {
    e.stopPropagation();
    flipStar(em, { qaStar, slot: starSlot });
  });

  // per-row overflow menu — the touch-proof way to star / mark / delete
  const kebab = h('button', {
    class: 'email-row__kebab', title: t('more'), 'aria-label': t('more'),
    onclick: (e) => { e.stopPropagation(); vibrate(5); rowMenu(em, e.currentTarget); },
  }, icon('more'));

  // Gmail-style row: [box] [avatar] Sender · date  /  Subject — snippet
  // the same DOM reads as a 2-line desktop row and a 3-line phone row through
  // CSS grid areas, so nothing is duplicated and no height ever jumps
  const row = h('div', {
    class: `email-row ${em.is_read ? '' : 'is-unread'} ${selected.has(em.id) ? 'is-selected' : ''}`,
    dataset: { id: em.id },
    onclick: () => {
      if (bulkable && (selecting || selected.size)) { toggleSelect(em.id); return; }
      cursorIdx = visibleEmails().findIndex((x) => x.id === em.id);
      // every email gets its own page — a real route, a real back button
      location.hash = `#/mail/m/${em.id}`;
    },
  },
    bulkable ? h('span', { class: 'select-box', role: 'checkbox', 'aria-checked': String(selected.has(em.id)), onclick: (e) => { e.stopPropagation(); toggleSelect(em.id); } }) : null,
    h('span', { class: 'email-row__ava', style: { background: color }, title: bulkable ? t('selHint') : '',
      onclick: (e) => { if (!bulkable) return; e.stopPropagation(); toggleSelect(em.id); } },
      who.slice(0, 1).toUpperCase()),
    h('span', { class: 'email-row__from', title: outgoing ? `${t('detailsTo')} ${who}` : (em.from_addr || who) }, outgoing ? `${t('detailsTo')} ${who}` : who),
    h('span', { class: 'email-row__mid' },
      h('span', { class: 'email-row__subj' }, em.subject || t('noSubject')),
      em.preview ? h('span', { class: 'email-row__sep' }, '—') : '',
      em.preview ? h('span', { class: 'email-row__prev' }, em.preview) : ''),
    h('span', { class: 'email-row__end' },
      flags,
      starSlot,
      h('span', { class: 'email-row__time', title: fmtDate(em.received_at) }, smartTime(em.received_at)),
      kebab),
    qa);

  // bulk selection machinery only exists where an action can follow — a
  // guest with no star/archive/delete permission reads without checkboxes

  // touch: long-press enters multi-select mode
  let lpT = null;
  let moved = false;
  if (bulkable) {
    row.addEventListener('touchstart', () => { moved = false; lpT = setTimeout(() => {
      if (moved || selecting) return;
      selecting = true;
      vibrate(12);
      toggleSelect(em.id);
      toast(t('selHint'), 'ok', 2200);
    }, 480); }, { passive: true });
    row.addEventListener('touchmove', () => { moved = true; clearTimeout(lpT); }, { passive: true });
    row.addEventListener('touchend', () => clearTimeout(lpT), { passive: true });
  }

  // v3.1.5 — right-click is the desktop's management surface: the full
  // context menu opens at the pointer. In selection mode the native menu
  // stays suppressed so the checkboxes keep charge.
  row.addEventListener('contextmenu', (e) => {
    if (selecting || selected.size) { e.preventDefault(); return; }
    openCtxMenu(e, em);
  });

  // touch: swipe actions (v3.3.4 round 4). The row follows the finger, the
  // action it is about to run is named in colour behind it BEFORE release,
  // a clear pull past the mark releases it, and a soft pull springs back.
  // Only the touched row ever moves; vertical scroll cancels the gesture;
  // one row answers at a time; a second release can never fire twice.
  if (impHas(em.id)) row.classList.add('is-important');
  const shellRow = h('div', { class: 'swipe-row' }, swipeLayer('l'), swipeLayer('r'), row);
  attachSwipe(shellRow, row, em);
  return shellRow;
}

// ---------- swipe actions: the layer, the config, the runner ----------
// physical direction: a finger moving LEFT (dx < 0) slides the row left and
// exposes the layer on its right (class .swipe-act--l = the left-swipe action).
const SWIPE_THRESHOLD = 64;
const SWIPE_META = {
  archive: { icon: 'archive', tone: 'acc', label: () => t('archiveFolder') },
  delete: { icon: 'trash', tone: 'danger', label: () => t('delete') },
  read: { icon: 'eye', tone: 'acc', label: () => t('markRead') },
  unread: { icon: 'mail', tone: 'acc', label: () => t('markUnread') },
  star: { icon: 'star', tone: 'warn', label: () => t('star') },
  unstar: { icon: 'star', tone: 'muted', label: () => t('unstar') },
  important: { icon: 'zap', tone: 'warn', label: () => t('swipeImportant') },
};
function swipeSpec(spec) {
  if (typeof spec === 'string' && spec.startsWith('folder:')) {
    const fid = spec.slice(7);
    const f = folders.find((x) => x.id === fid);
    return { kind: 'folder', fid, icon: 'folder', tone: 'acc', label: f?.name ?? t('swipeMove') };
  }
  const key = SWIPE_META[spec] ? spec : 'delete';
  const m = SWIPE_META[key];
  return { kind: key, icon: m.icon, tone: m.tone, label: m.label() };
}
function swipeAllowed(kind) {
  if (kind === 'archive' || kind === 'folder') return can('archive');
  if (kind === 'delete') return can('delete');
  if (kind === 'star' || kind === 'unstar') return can('star');
  if (kind === 'read' || kind === 'unread') return can('read');
  return true; // important is a local mark
}
function swipeLayer(dir) {
  const spec = dir === 'l' ? swipeLeft : swipeRight;
  const a = swipeSpec(spec);
  const on = swipeAllowed(a.kind);
  return h('div', { class: `swipe-act swipe-act--${dir} swipe-act--${a.tone} ${on ? '' : 'is-off'}`, 'aria-hidden': 'true', dataset: { action: on ? a.kind : '' } },
    h('span', { class: 'swipe-act__in' }, h('span', { class: 'swipe-act__icn' }, icon(a.icon)), h('span', { class: 'swipe-act__t' }, on ? a.label : '')),
    h('span', { class: 'swipe-act__hint' }, icon('chevron')));
}

// only one row may be in motion; a new touch retires the previous one
let activeSwipe = null;
function resetSwipe(row, layerL, layerR) {
  row.style.transition = 'transform .28s var(--spring)'; void row.offsetWidth;
  row.style.transform = '';
  row.classList.remove('is-swiping');
  layerL?.classList.remove('is-ready', 'is-hot');
  layerR?.classList.remove('is-ready', 'is-hot');
  setTimeout(() => { if (!row.classList.contains('is-swiping')) row.style.transition = ''; }, 320);
}

function attachSwipe(shell, row, em) {
  let sx = 0, sy = 0, dx = 0, armed = false, buzzed = false, lockId = null, done = false;
  const layerL = shell.querySelector('.swipe-act--l');
  const layerR = shell.querySelector('.swipe-act--r');
  const settle = () => {
    lockId = null;
    if (activeSwipe && activeSwipe.row === row) activeSwipe = null;
  };
  const snapBack = () => {
    row.style.transition = 'transform .3s var(--spring)';
    row.style.transform = '';
    row.classList.remove('is-swiping', 'is-armed');
    shell.classList.remove('is-swiping');
    layerL?.classList.remove('is-ready', 'is-hot');
    layerR?.classList.remove('is-ready', 'is-hot');
    setTimeout(() => { if (!row.classList.contains('is-swiping')) row.style.transition = ''; }, 320);
    settle();
  };

  row.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) return;           // pinch/zoom never swipes
    if (selecting || selected.size || document.querySelector('.modal-back, .menu, .ctxmenu')) return;
    const t0 = e.touches[0];
    sx = t0.clientX; sy = t0.clientY; dx = 0; armed = false; buzzed = false; done = false; lockId = t0.identifier ?? null;
    row.style.transition = 'none';
    // another row still open or mid-swipe springs back first
    if (activeSwipe && activeSwipe.row !== row) { activeSwipe.close(); }
    activeSwipe = { row, close: snapBack };
  }, { passive: true });

  row.addEventListener('touchmove', (e) => {
    if (sx === 0 && !armed) return;
    if (done || !activeSwipe || activeSwipe.row !== row) return;
    // find our own finger (a second finger touching the screen is ignored)
    let t0 = e.touches[0];
    if (lockId != null) { for (const tt of e.touches) if (tt.identifier === lockId) { t0 = tt; break; } }
    const mx = t0.clientX - sx, my = t0.clientY - sy;
    if (!armed) {
      if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx) * 1.05) { snapBack(); sx = 0; return; } // vertical scroll owns this gesture
      if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.25) {
        armed = true;
        row.classList.add('is-swiping');
        shell.classList.add('is-swiping');
      } else return;
    }
    const dir = mx < 0 ? 'l' : 'r';
    const layer = dir === 'l' ? layerL : layerR;
    // an action the credential does not grant keeps the row inert
    if (!layer || layer.classList.contains('is-off')) { dx = 0; row.style.transform = ''; return; }
    e.preventDefault?.();
    dx = Math.max(-140, Math.min(140, mx * 0.9));
    row.style.transform = `translateX(${dx}px)`;
    const pass = Math.abs(dx) >= SWIPE_THRESHOLD;
    layer.classList.toggle('is-ready', pass);
    row.classList.toggle('is-armed', pass);
    if (pass && !buzzed) { buzzed = true; vibrate(9); }
  }, { passive: true });

  const end = async () => {
    if (sx === 0 && !armed) { settle(); return; }
    if (done) return;
    if (activeSwipe && activeSwipe.row !== row) { settle(); return; }
    const fire = armed && Math.abs(dx) >= SWIPE_THRESHOLD;
    const dir = dx < 0 ? 'l' : 'r';
    const layer = dir === 'l' ? layerL : layerR;
    armed = false;
    if (!fire || !layer || layer.classList.contains('is-off')) {
      dx = 0;
      snapBack();
      return;
    }
    done = true;
    const run = async () => {
      const spec = dir === 'l' ? swipeLeft : swipeRight;
      const a = swipeSpec(spec);
      if (!swipeAllowed(a.kind)) { snapBack(); return; }
      vibrate([10, 40, 10]);
      layer.classList.add('is-hot');
      try {
        if (a.kind === 'delete') {
          // slide the row out, then delete with the undo window
          row.style.transition = 'transform .2s var(--ease), opacity .2s var(--ease)';
          row.style.transform = `translateX(${dir === 'l' ? -104 : 104}%)`;
          row.style.opacity = '.15';
          await new Promise((r) => setTimeout(r, 170));
          confirmEmailDelete(1, em.address_id, () => optimisticDelete(em));
        } else if (a.kind === 'archive') {
          row.style.transition = 'transform .26s var(--spring), opacity .26s var(--ease)';
          row.style.transform = `translateX(${dir === 'l' ? -104 : 104}%)`;
          row.style.opacity = '.2';
          await archiveMail(em, true);
        } else if (a.kind === 'folder') {
          const f = folders.find((x) => x.id === a.fid);
          if (!f) { toast(t('swipeNoFolder'), 'err'); snapBack(); return; }
          await swipePatch(em, { folder_id: f.id });
          toast(t('swipeDoneMove').replace('{f}', f.name), 'ok', 1600);
          if (box === 'inbox' || box.startsWith('f:') || box === 'unread') loadEmails(true);
          else snapBack();
        } else if (a.kind === 'important') {
          const on = impSetOne(em.id, true);
          row.classList.add('is-important');
          row.classList.remove('is-flash'); void row.offsetWidth; row.classList.add('is-flash');
          toast(t('swipeDoneImportant'), 'ok', 1600);
          snapBack();
        } else {
          await mailQuickAction(em, a.kind, row);
          snapBack();
        }
      } catch (err) {
        toast(errText(err), 'err');
        snapBack();
      }
    };
    run();
  };
  row.addEventListener('touchend', end, { passive: true });
  row.addEventListener('touchcancel', () => { dx = 0; snapBack(); }, { passive: true });
}

async function swipePatch(em, patch) {
  await api.patch(`/api/emails/${em.id}`, patch);
  Object.assign(em, patch.folder_id !== undefined ? { folder_id: patch.folder_id } : patch);
  drawSidebar(); drawBar();
}

// the one-place runner for the quick swipe actions (read/unread/star/important)
async function mailQuickAction(em, kind, row) {
  if (kind === 'read' || kind === 'unread') {
    const on = kind === 'read';
    em.is_read = on ? 1 : 0;
    row.classList.toggle('is-unread', !on);
    drawBar(); drawFilters();
    try {
      await api.patch(`/api/emails/${em.id}`, { is_read: on });
      toast(on ? t('swipeDoneRead') : t('swipeDoneUnread'), 'ok', 1500);
      if ((box === 'unread' || filter === 'unread') || (sortBy === 'unread' && !on)) loadEmails(true);
      else drawSidebar();
    } catch (e) { em.is_read = on ? 0 : 1; row.classList.toggle('is-unread', on); toast(errText(e), 'err'); drawBar(); throw e; }
    return;
  }
  if (kind === 'star' || kind === 'unstar') {
    const on = kind === 'star';
    const prev = em.starred ? 1 : 0;
    em.starred = on ? 1 : 0;
    row.querySelectorAll('.email-row__star, .email-row__qa-star').forEach((s) => s.classList.toggle('is-on', on));
    drawBar(); drawFilters();
    try {
      await api.patch(`/api/emails/${em.id}`, { starred: on });
      toast(on ? t('swipeDoneStar') : t('unstar'), 'ok', 1500);
      if (box === 'starred' || filter === 'starred' || sortBy === 'unread') { if (!on && (box === 'starred' || filter === 'starred')) loadEmails(true); else if (on && filter === 'starred') loadEmails(true); }
      drawSidebar();
    } catch (e) { em.starred = prev; row.querySelectorAll('.email-row__star, .email-row__qa-star').forEach((s) => s.classList.toggle('is-on', !!prev)); toast(errText(e), 'err'); drawBar(); drawFilters(); }
  }
}

function toggleSelect(id) {
  if (selected.has(id)) selected.delete(id); else selected.add(id);
  vibrate(5);
  if (!selected.size) selecting = false;
  syncSelectionUI();
}

// ---------- the floating context menu (right-click / kebab) ----------
// v3.1.5: row actions moved out of the heavy dialog into a real context
// menu — right-click a letter (or press the row's kebab) and the menu opens
// exactly where the pointer is, clamped inside the viewport, RTL-aware; on
// phones it docks to the bottom as a sheet. One menu, every management
// action the credential allows — nothing a guest may not do is ever shown.
let ctxEl = null;
function closeCtxMenu() {
  if (!ctxEl) return;
  const el = ctxEl; ctxEl = null;
  el.classList.remove('is-open');
  setTimeout(() => el.remove(), 180);
  window.removeEventListener('pointerdown', ctxOutside, true);
  window.removeEventListener('keydown', ctxEsc, true);
  window.removeEventListener('scroll', ctxCloseScroll, true);
  window.removeEventListener('resize', closeCtxMenu);
}
function ctxOutside(e) { if (ctxEl && !ctxEl.contains(e.target)) closeCtxMenu(); }
function ctxEsc(e) { if (e.key === 'Escape') { e.stopPropagation(); closeCtxMenu(); } }
function ctxCloseScroll() { if (ctxEl) closeCtxMenu(); }

function openCtxMenu(ev, em, anchor) {
  ev.preventDefault?.(); ev.stopPropagation?.();
  closeCtxMenu();
  const items = ctxItems(em);
  if (!items.length) return;
  const menu = h('div', { class: 'ctxmenu glass', role: 'menu' });
  for (const it of items) {
    if (it.sep) { menu.append(h('div', { class: 'ctxmenu__sep', role: 'separator' })); continue; }
    if (it.head) { menu.append(h('div', { class: 'ctxmenu__head' }, it.head)); continue; }
    menu.append(h('button', {
      class: `ctxmenu__it ${it.danger ? 'ctxmenu__it--danger' : ''}`, role: 'menuitem',
      onclick: () => { closeCtxMenu(); vibrate(5); it.fn(); },
    }, icon(it.icn), h('span', {}, it.label)));
  }
  document.body.append(menu);
  ctxEl = menu;
  // position: at the pointer for a real right-click, or above/below the
  // kebab that was pressed — always clamped inside the viewport
  const r = menu.getBoundingClientRect();
  const vw = window.innerWidth, vh = window.innerHeight;
  let x, y;
  if (anchor?.getBoundingClientRect) {
    const a = anchor.getBoundingClientRect();
    x = a.left + a.width / 2 - r.width / 2;
    y = a.bottom + 6;
    if (y + r.height > vh - 8) y = a.top - r.height - 6;
  } else {
    x = ev.clientX ?? 40; y = ev.clientY ?? 40;
  }
  x = Math.max(8, Math.min(x, vw - r.width - 8));
  y = Math.max(8, Math.min(y, vh - r.height - 8));
  menu.style.left = `${Math.round(x)}px`;
  menu.style.top = `${Math.round(y)}px`;
  menu.classList.add('is-open');
  window.addEventListener('pointerdown', ctxOutside, true);
  window.addEventListener('keydown', ctxEsc, true);
  window.addEventListener('scroll', ctxCloseScroll, true);
  window.addEventListener('resize', closeCtxMenu);
}

// the menu's contents — the full management set of one letter, permission-
// filtered. Filing options ride in as a labeled group when folders exist.
function ctxItems(em) {
  const items = [];
  items.push({ icn: 'mail', label: t('openMail'), fn: () => { cursorIdx = emails.findIndex((x) => x.id === em.id); location.hash = `#/mail/m/${em.id}`; } });
  if (can('compose') && sendReady()) {
    items.push({ icn: 'arrow', label: t('reply'), fn: () => replyToMail(em) });
  }
  // v3.2.0 — the star flips in place (optimistic paint, no full-list repaint
  // flicker under the pointer), the same honest flip the hover pill uses
  if (can('star')) items.push({ icn: 'star', label: em.starred ? t('unstar') : t('star'), fn: async () => {
    em.starred = em.starred ? 0 : 1;
    try { await api.patch(`/api/emails/${em.id}`, { starred: !!em.starred }); if (box === 'starred') loadEmails(true); else drawList(); } catch (e) { em.starred = em.starred ? 0 : 1; toast(errText(e), 'err'); }
  } });
  items.push({ icn: 'eye', label: em.is_read ? t('markUnread') : t('markRead'), fn: async () => {
    // v3.2.5 — optimistic: the row flips at once, the network catches up;
    // a failure rolls the flip back instead of leaving a lie on screen
    const prev = em.is_read;
    em.is_read = prev ? 0 : 1;
    drawList(); drawBar();
    try {
      await api.patch(`/api/emails/${em.id}`, { is_read: !prev });
      if (!em.is_read) loadEmails(true); // coming back to unread re-ranks the list
    } catch (e) {
      em.is_read = prev;
      drawList(); drawBar();
      toast(errText(e), 'err');
    }
  } });
  items.push({ sep: true });
  // v3.2.0 — the print studio replaces the 3.1.5 exporter: textured paper,
  // the maker's mark, and the official stamp with the device's own date/time
  items.push({ icn: 'printer', label: t('printBtn'), fn: () => openPrint(em) });
  const peer = em.direction === 'out' ? (em.to_addr || em.from_addr) : (em.from_addr || em.to_addr);
  if (peer) items.push({ icn: 'copy', label: `${t('copyAddress')}: ${peer}`, fn: () => { copyText(peer); toast(t('copied'), 'ok', 1200); } });
  if (can('archive') && folders.length) {
    const movable = folders.filter((f) => f.id !== em.folder_id).slice(0, 4);
    if (movable.length || em.folder_id) {
      items.push({ sep: true });
      items.push({ head: t('moveTo') });
      for (const f of movable) items.push({ icn: 'folder', label: f.name, fn: () => moveMail(em, f.id) });
      if (em.folder_id) items.push({ icn: 'x', label: t('folderRemove'), fn: () => moveMail(em, null) });
    }
  }
  if (can('delete')) {
    items.push({ sep: true });
    items.push({ icn: 'trash', label: t('delete'), danger: true, fn: () => confirmEmailDelete(1, em.address_id, () => optimisticDelete(em), true) });
  }
  return items;
}

// reply with a real quote — the original text rides into the composer under
// a dated header, prefixed line by line, the way a proper mail client does
async function replyToMail(em) {
  let text = em.preview ?? '';
  try { const full = await api.get(`/api/emails/${em.id}`); text = full.email?.text_body ?? text; }
  catch { /* the preview is an honest fallback */ }
  const subject = em.subject && /^re:/i.test(em.subject.trim()) ? em.subject : `Re: ${em.subject ?? ''}`;
  openCompose({
    to: em.direction === 'out' ? (em.to_addr || em.from_addr) : em.from_addr,
    subject,
    quote: { from: em.direction === 'out' ? (em.to_addr || em.from_addr) : (em.from_name ? `${em.from_name} <${em.from_addr}>` : em.from_addr), date: em.received_at, text },
  });
}

// ---------- per-row action sheet (touch-proof star / read / file / delete) ----------
function rowMenu(em, anchor) {
  openCtxMenu({ preventDefault() {}, stopPropagation() {}, clientX: 40, clientY: 40 }, em, anchor);
}

// file one message — folder_id null puts it back in the plain inbox
async function moveMail(em, fid) {
  try {
    await api.patch(`/api/emails/${em.id}`, { folder_id: fid });
    em.folder_id = fid || null;
    toast(t('saved'), 'ok', 1200);
    loadEmails(true);
  } catch (e) { toast(errText(e), 'err'); }
}

// ---------- keyboard navigation (j/k/Enter/x/s + v3.2.5: #/r/c/e/?) ----------
document.addEventListener('keydown', (e) => {
  const onReader = !!document.querySelector('.reader');
  if (!document.getElementById('email-list') && !onReader) return;   // only in mail context
  if (document.querySelector('.modal-back, .cmdk-back, .menu, .ctxmenu')) return; // nothing overlaying
  const typing = /^(input|textarea|select)$/i.test(e.target.tagName) || e.target.isContentEditable;
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;

  if (onReader) {
    if (e.key === 'Escape') { e.preventDefault(); location.hash = '#/mail'; }
    return;
  }

  if (e.key === 'j' || e.key === 'ArrowDown') { e.preventDefault(); moveCursor(1); }
  else if (e.key === 'k' || e.key === 'ArrowUp') { e.preventDefault(); moveCursor(-1); }
  else if (e.key === 'Enter' || e.key === 'o') { openCursor(); }
  else if (e.key === '/') {  // the grown-up shortcut: slash jumps to search
    const si = document.querySelector('.mail__search');
    if (si) { e.preventDefault(); si.focus(); }
  }
  else if (e.key.toLowerCase() === 'x') { const em = visibleEmails()[cursorIdx]; if (em) { e.preventDefault(); toggleSelect(em.id); } }
  else if (e.key.toLowerCase() === 's') {
    const em = visibleEmails()[cursorIdx];
    if (em) {
      e.preventDefault(); vibrate(6);
      em.starred = em.starred ? 0 : 1;
      api.patch(`/api/emails/${em.id}`, { starred: !!em.starred })
        .then(() => { if (box === 'starred') loadEmails(true); else drawList(); })
        .catch(() => { em.starred = em.starred ? 0 : 1; });
    }
  }
  else if (e.key === '#') { // v3.2.5 — delete, with the undo window
    const em = visibleEmails()[cursorIdx];
    if (em && can('delete')) { e.preventDefault(); confirmEmailDelete(1, em.address_id, () => optimisticDelete(em), true); }
  }
  else if (e.key.toLowerCase() === 'r') { // v3.2.5 — reply
    const em = visibleEmails()[cursorIdx];
    if (em && can('compose') && sendReady()) { e.preventDefault(); replyToMail(em); }
  }
  else if (e.key.toLowerCase() === 'c') { // v3.2.5 — compose
    if (can('compose') && sendReady()) { e.preventDefault(); openCompose(); }
  }
  else if (e.key.toLowerCase() === 'e') { // v3.2.5 — archive into the account's Archive folder
    const em = visibleEmails()[cursorIdx];
    if (em && can('archive')) { e.preventDefault(); archiveMail(em); }
  }
  else if (e.key === '?') { // v3.2.5 — the shortcut sheet
    e.preventDefault(); shortcutsModal();
  }
  else if (e.key === 'Escape') {
    if (selected.size || selecting) clearSelection();
  }
});

// the account's Archive folder, born on first use — `e` and the archive
// swipe both file the letter there. The folder is found by any of its
// names, so switching language never creates a second Archive.
async function archiveMail(em, quiet = false) {
  const names = [t('archiveFolder'), 'Archive', 'آرشیو', '归档'];
  let f = folders.find((x) => names.includes(x.name));
  if (!f) {
    try {
      await api.post('/api/mail-folders', { address_id: state.currentAddressId, name: t('archiveFolder') });
      await loadFolders(true);
      f = folders.find((x) => names.includes(x.name));
    } catch (e2) { toast(errText(e2), 'err'); return false; }
  }
  if (!f) return false;
  try {
    await api.patch(`/api/emails/${em.id}`, { folder_id: f.id });
    em.folder_id = f.id;
  } catch (e3) { toast(errText(e3), 'err'); return false; }
  if (!quiet) vibrate(6);
  toast(t('archivedToast'), 'ok', 1800);
  // an inbox view no longer holds the letter — repaint; another cut keeps it
  if (box === 'inbox' || box === 'unread' || box.startsWith('f:')) loadEmails(true);
  else drawList();
  drawSidebar(); drawBar();
  return true;
}

// the shortcut sheet — every key the panel answers to, one dialog
function shortcutsModal() {
  const row = (keys, label) => h('div', { class: 'kb-row' },
    h('span', { class: 'kb-keys' }, keys.map((k) => h('kbd', { class: 'kbd' }, k))),
    h('span', { class: 'kb-lbl' }, label));
  const m = modal({
    title: t('kbTitle'), iconName: 'zap',
    body: [h('div', { class: 'kb-grid' },
      row(['J', 'K'], t('kbNext')),
      row(['Enter'], t('kbOpen')),
      row(['X'], t('kbSelect')),
      row(['S'], t('kbStar')),
      row(['#'], t('kbDelete')),
      row(['E'], t('kbArchive')),
      row(['R'], t('kbReply')),
      row(['C'], t('kbCompose')),
      row(['/'], t('kbSearch')),
      row(['?'], t('kbHelp')),
      row(['esc'], t('kbClose')))],
    footer: [h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('done'))],
  });
}

function moveCursor(dir) {
  const visible = visibleEmails();
  if (!visible.length) return;
  cursorIdx = Math.min(visible.length - 1, Math.max(0, cursorIdx + dir));
  drawList();
  document.querySelector('.email-row.is-cursor')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function openCursor() {
  const em = visibleEmails()[cursorIdx];
  if (!em) return;
  location.hash = `#/mail/m/${em.id}`;
}

/* ============================================================
   the dedicated email page — #/mail/m/:id
   a real route with a real back button, exactly like the big clients
   ============================================================ */
async function renderReader(root, id) {
  // v3.2.5 — a stale-render token for the reader at last: a slow letter that
  // comes back after navigation bails instead of painting into a detached
  // node (and instead of handing its playlist to the audio player)
  const seq = ++readerSeq;
  const stale = () => seq !== readerSeq || !wrap.isConnected;
  const wrap = h('div', { class: 'reader' });
  root.append(wrap);
  // skeleton reserves the top bar and card head too — the old 2-line sketch
  // made the whole card jump down when the real reader mounted
  wrap.append(h('div', { class: 'reader__top' },
    h('span', { class: 'skel', style: { height: '34px', width: '104px', borderRadius: '999px' } })));
  wrap.append(h('div', { class: 'reader__card glass card', style: { padding: '18px' } },
    h('div', { class: 'skel', style: { height: '22px', width: '55%' } }),
    h('div', { class: 'skel mt-2', style: { height: '14px', width: '38%' } }),
    h('div', { class: 'skel mt-2', style: { height: '300px' } })));

  let r;
  try { r = await api.get(`/api/emails/${id}`); }
  catch (e) {
    if (stale()) return;
    clear(wrap);
    wrap.append(h('div', { class: 'reader__top' }, backBtn()));
    wrap.append(h('div', { class: 'reader__card glass card reader__empty' },
      h('div', { class: 'empty' }, icon('mail'), h('div', { class: 'empty__t' }, t('error')), h('div', { class: 'empty__d' }, errText(e) || (e.message ?? '')))));
    return;
  }
  if (stale()) return;
  // v3.2.5 — the ownership guard: a letter of another account (deep link,
  // stale hash after a switch, a bell row) is no longer turned away — the
  // reader now SWITCHES to the letter's own mailbox the way the account
  // switcher does (state + persistence + cache sweep) and re-routes once.
  // The letter opens exactly where the click pointed; the bounce to #/mail
  // only remains for letters that truly cannot be opened.
  if (state.currentAddressId && r.email?.address_id && r.email.address_id !== state.currentAddressId) {
    state.currentAddressId = r.email.address_id;
    try { localStorage.setItem('cmail_acct', r.email.address_id ?? ''); } catch { /* private mode */ }
    window.dispatchEvent(new CustomEvent('cmail:account-switched'));
    reroute();
    return;
  }
  clear(wrap);
  await drawReader(wrap, r);
  if (stale()) return;

  // reading counts: the badge speaks for the letter's own mailbox (v3.2.6)
  // — the /me answer is scoped to this address, so the top bar never mixes
  // the other accounts' unread into the number it wears
  const scopeId = r.email?.address_id ?? state.currentAddressId;
  const me = await api.get(`/api/auth/me${scopeId ? `?address_id=${encodeURIComponent(scopeId)}` : ''}`).catch(() => null);
  if (stale()) return;
  if (me) { state.unread = me.unread ?? 0; window.dispatchEvent(new CustomEvent('cmail:unread-changed', { detail: state.unread })); }
  // the summary lines (oval, rail) refresh quietly too
  loadAddresses(true);
}

function backBtn() {
  return h('button', { class: 'btn btn--ghost', onclick: () => { location.hash = '#/mail'; } },
    icon('arrow'), h('span', {}, t('backToInbox')));
}

async function drawReader(wrap, r) {
  const em = r.email;
  // the player's subtitle — whose letter this sound rode in with.
  // v3.2.5 — both module states only advance while the letter is really on
  // screen: a stale reader could hand the player another letter's queue
  if (wrap.isConnected) {
    lastReaderPeer = (em.from_name || em.from_addr || '').slice(0, 40);
    // v3.2.9 — and the player's details strip now carries the letter's own
    // papers: who wrote it, what it is called, when it landed. The owner
    // asked the details to name the email whose content plays.
    lastReaderMail = {
      from: em.direction === 'out'
        ? `${t('detailsTo')} ${em.to_addr || ''}`.trim()
        : (em.from_name ? `${em.from_name} · ${em.from_addr || ''}` : (em.from_addr || '')),
      subject: em.subject || '',
      date: em.received_at ?? null,
    };
  }

  // ----- top bar: back · older/newer · star · delete -----
  let navIds = null;
  if (em.address_id) {
    try {
      // the already-painted list answers for free — a network round trip
      // only happens when the reader was entered cold (deep link)
      let ids;
      if (emails.length && emails[0]?.address_id === em.address_id) {
        ids = emails.map((x) => x.id);
      } else {
        const lr = await api.get(`/api/emails?address_id=${encodeURIComponent(em.address_id)}&limit=80`);
        ids = (lr.emails ?? []).map((x) => x.id);
      }
      const at = ids.indexOf(em.id);
      if (at > -1) navIds = { prev: ids[at + 1] ?? null, next: ids[at - 1] ?? null };
    } catch { /* context nav is best-effort */ }
  }

  // the reader's own actions obey the credential too — a permission the
  // guest does not hold simply has no button here
  const starBtn = can('star') ? h('button', { class: `btn btn--sm btn--ghost ${em.starred ? 'is-on' : ''}`, title: t('star') }, icon('star'), h('span', { class: 'hide-sm' }, t('star'))) : null;
  if (starBtn) starBtn.onclick = async () => {
    const on = !em.starred;
    try {
      await api.patch(`/api/emails/${em.id}`, { starred: on });
      em.starred = on ? 1 : 0;
      starBtn.classList.toggle('is-on', on);
    } catch (e) { toast(errText(e), 'err'); }
  };
  const delBtn = can('delete') ? h('button', { class: 'btn btn--sm btn--ghost', title: t('delete') }, icon('trash'), h('span', { class: 'hide-sm' }, t('delete'))) : null;
  if (delBtn) delBtn.onclick = () => confirmEmailDelete(1, em.address_id, async () => {
    optimisticDelete(em);
    toast(t('deletedN'), 'ok', 1400);
    location.hash = '#/mail';
  }, true);

  const navBtns = h('div', { class: 'reader__navbtns' });
  navBtns.append(
    h('button', { class: 'btn btn--sm btn--ghost', title: t('olderEmail'), disabled: !navIds?.prev, onclick: () => { if (navIds?.prev) location.hash = `#/mail/m/${navIds.prev}`; } }, icon('chevron')),
    h('button', { class: 'btn btn--sm btn--ghost', title: t('newerEmail'), disabled: !navIds?.next, onclick: () => { if (navIds?.next) location.hash = `#/mail/m/${navIds.next}`; } }, icon('chevron', 'rot-180')),
  );

  wrap.append(h('div', { class: 'reader__top' },
    backBtn(),
    navBtns,
    starBtn, delBtn));
  // ----- the email card -----
  const card = h('div', { class: 'reader__card glass' });
  wrap.append(card);

  const actions = h('div', { class: 'viewer__actions' });
  // reply obeys the same sending lock as the compose button — and a guest
  // without the compose permission never sees the plane at all. replying
  // to your own sent mail goes to the person it was sent TO, never to yourself
  const replyTo = em.direction === 'out' ? (em.to_addr || em.from_addr) : em.from_addr;
  if (can('compose')) {
    actions.append(
      h('button', {
        class: `btn btn--sm btn--ghost ${sendReady() ? '' : 'is-frozen'}`,
        title: sendReady() ? t('reply') : t('sendLockedTitle'),
        onclick: () => sendReady()
          ? openCompose({
              to: replyTo,
              subject: em.subject && /^re:/i.test(em.subject.trim()) ? em.subject : `Re: ${em.subject ?? ''}`,
              quote: { from: replyTo, date: em.received_at, text: em.text_body ?? '' },
            })
          : toast(t('sendLockedToast'), 'err'),
      }, icon('arrow'), h('span', { class: 'hide-sm' }, t('reply')), sendReady() ? '' : lockBadge('frozen', t('sendLockedTitle'))));
  }
  actions.append(
    h('button', { class: 'btn btn--sm btn--ghost', title: t('printBtn'), onclick: () => openPrint(em, r.attachments ?? null) },
      icon('printer'), h('span', { class: 'hide-sm' }, t('printBtn'))),
    h('button', { class: 'btn btn--sm btn--ghost', title: t('markUnread'), onclick: async () => {
      try {
        await api.patch(`/api/emails/${em.id}`, { is_read: false });
        toast(t('saved'), 'ok', 1200);
        location.hash = '#/mail';
      } catch (e) { toast(errText(e), 'err'); }
    } }, icon('eye'), h('span', { class: 'hide-sm' }, t('markUnread'))),
    h('button', { class: 'btn btn--sm btn--ghost', title: t('copy'), onclick: async () => { await copyText(em.from_addr); toast(t('copied'), 'ok', 1400); } }, icon('copy')),
  );

  const meta = h('div', { class: 'viewer__meta' },
    h('span', { class: 'avatar', style: { background: avatarColor(em.from_addr), width: '38px', height: '38px', borderRadius: '12px' } }, (em.from_name || em.from_addr).slice(0, 1).toUpperCase()),
    h('div', { class: 'grow' },
      h('div', { style: { fontWeight: 700, fontSize: '13px' } }, em.from_name ? `${em.from_name} · ${em.from_addr}` : em.from_addr),
      h('div', { class: 'small muted' }, `${t('to')} ${em.to_addr} — ${new Date(em.received_at).toLocaleString(locale())}`)),
    actions);

  card.append(h('div', { class: 'viewer__head' },
    h('h2', { class: 'viewer__subj reader__subj' }, em.subject || t('noSubject')),
    meta));

  // attachments (above body, mail-client style) — v3.2.2: the full studio.
  // Images preview right here and open in a lightbox; audio gets the panel's
  // own player; video and pdf/text open in the viewer; everything downloads.
  // The cid: map rides along so embedded pictures render inside the letter.
  // v3.2.3 — the map keys are stripped to bare ids (postal-mime keeps the
  // header's angle brackets, so the old keys never matched the references)
  // and the audio files travel as ONE playlist — the player's next/prev
  // walks every sound the letter brought, not just the tapped one.
  const cidMap = new Map();
  const attList = r.attachments ?? [];
  for (const a of attList) {
    if (!a.available) continue;
    const cidKey = String(a.content_id ?? '').toLowerCase().replace(/(^\s*cid:)|[<>\s]/g, '').trim();
    if (cidKey) cidMap.set(cidKey, `/api/emails/attachment/${a.id}?disp=inline`);
  }
  const playlist = attList.filter((a) => a.available && attKind(a) === 'audio')
    .map((a) => ({ url: attUrl(a, 'inline'), dl: attUrl(a, 'attach'), title: a.filename ?? 'audio' }));
  if (wrap.isConnected) lastPlaylist = playlist;
  if (attList.length) card.append(buildAttArea(attList));

  // ----- render mode state -----
  let mode = em.html_body ? 'html' : 'text';
  let narrow = false;
  const bodyWrap = h('div', { class: 'viewer__body' });

  const seg = h('div', { class: 'seg' });
  const bHtml = h('button', { type: 'button' }, icon('eye'), t('viewRendered'));
  const bText = h('button', { type: 'button' }, icon('code'), t('viewSource'));
  const bWidth = h('button', { type: 'button', class: 'chip', title: t('viewNarrow') }, icon('columns'), h('span', { class: 'hide-sm' }, t('viewNarrow')));
  seg.append(bHtml, bText);

  function drawSeg() {
    bHtml.classList.toggle('is-on', mode === 'html');
    bText.classList.toggle('is-on', mode === 'text');
    bHtml.style.display = em.html_body ? '' : 'none';
    bWidth.querySelector('span:not(.icn)').textContent = narrow ? t('viewWide') : t('viewNarrow');
    bWidth.style.display = mode === 'html' ? '' : 'none';
  }
  bHtml.onclick = () => { mode = 'html'; drawSeg(); drawBody(); };
  bText.onclick = () => { mode = 'text'; drawSeg(); drawBody(); };
  bWidth.onclick = () => { narrow = !narrow; drawBody(); };
  drawSeg();

  card.append(h('div', { class: 'mtools' }, seg, bWidth));

  function buildFrame() {
    const doc = rewriteCidRefs(sanitizeEmailHtml(em.html_body), cidMap);
    const dir = detectDir(doc);
    const f = h('iframe', {
      class: `mail-frame ${narrow ? 'mail-frame--narrow' : ''}`,
      sandbox: 'allow-same-origin allow-popups allow-popups-to-escape-sandbox',
      referrerpolicy: 'no-referrer',
      title: em.subject || 'email',
    });
    f.setAttribute('srcdoc',
      `<!doctype html><html dir="${dir}" lang="${doc.documentElement.getAttribute('lang') || 'en'}"><head>` +
      `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${MAIL_FRAME_CSP}">` +
      `<meta name="viewport" content="width=device-width, initial-scale=1"><base target="_blank">` +
      `<style>${mailFrameCss()}</style>${doc.head.innerHTML}</head>` +
      `<body>${doc.body.innerHTML}</body></html>`);
    f.addEventListener('load', () => {
      try {
        dressFrame(f);
        const d = f.contentDocument;
        if (!d) return;
        const hh = Math.max(d.documentElement?.scrollHeight ?? 0, d.body?.scrollHeight ?? 0);
        if (hh > 120) f.style.height = `${hh + 20}px`;
        else f.style.height = '100%';
      } catch { f.style.height = '100%'; }
    });
    return f;
  }

  function drawBody() {
    clear(bodyWrap);
    if (mode === 'html' && em.html_body) {
      const frame = buildFrame();
      bodyWrap.append(h('div', { class: 'mail-frame-wrap' }, frame));
    } else {
      bodyWrap.append(h('div', { class: 'mail-frame-wrap' },
        h('div', { class: 'viewer__plain', style: { flex: '1', fontSize: '14.5px' } }, em.text_body || em.preview || '—')));
    }
  }
  drawBody();
  card.append(bodyWrap);

  // note panel — collapsible everywhere; open by default only when a note exists
  const noteBody = h('textarea', { class: 'input', rows: 3, placeholder: t('notePlaceholder') });
  if (r.note) noteBody.value = r.note.body;
  let noteColor = r.note?.color ?? 'amber';
  const colorRow = h('div', { class: 'note-colors' });
  for (const c of ['amber', 'mint', 'sky', 'rose', 'violet']) {
    colorRow.append(h('button', {
      class: `note-dot note-dot--${c} ${noteColor === c ? 'is-on' : ''}`,
      onclick: (e) => { noteColor = c; colorRow.querySelectorAll('.note-dot').forEach((d) => d.classList.remove('is-on')); e.currentTarget.classList.add('is-on'); saveNote(); },
    }));
  }
  let saveT = null;
  function saveNote() {
    clearTimeout(saveT);
    saveT = setTimeout(async () => {
      try { await api.put(`/api/emails/${em.id}/note`, { body: noteBody.value, color: noteColor }); } catch (e) { toast(errText(e), 'err'); }
    }, 600);
  }
  noteBody.addEventListener('input', saveNote);

  // a guest without the notes permission reads the note but cannot touch it
  const noteReadonly = !can('notes');
  if (noteReadonly) { noteBody.readOnly = true; noteBody.setAttribute('placeholder', t('noteLocked')); colorRow.style.display = 'none'; }
  const notePanel = h('div', { class: `note-panel ${r.note?.body ? 'has-note is-open' : ''}` });
  notePanel.append(
    h('button', { class: 'note-panel__head', onclick: () => notePanel.classList.toggle('is-open') },
      icon('note'), h('span', {}, t('noteTitle')),
      noteBody.value ? h('span', { class: 'note-panel__dot' }, '') : '',
      h('span', { class: 'note-panel__chev icn' }, icon('chevron'))),
    h('div', { class: 'note-panel__in' }, noteBody, colorRow));
  card.append(notePanel);

  // ----- advanced details: the message's paperwork, one tap away -----
  card.append(buildMailx(r, em));
}

// the "advanced details" drawer — for received mail: the delivery path and
// the authentication verdicts (SPF · DKIM · DMARC); for sent mail: who it
// went to and how it left. Everything copyable, nothing in the way.
function buildMailx(r, em) {
  const headers = Array.isArray(r.headers) ? r.headers : [];
  const rows = h('div', { class: 'mailx__in' });

  const addRow = (k, v, copyable = true) => {
    if (!v) return;
    const val = h('span', { class: 'mailx__v' }, String(v));
    rows.append(h('div', { class: 'mailx__row' },
      h('span', { class: 'mailx__k' }, k),
      val,
      copyable ? h('button', { class: 'icon-btn mailx__copy', title: t('copy'), 'aria-label': t('copy'), onclick: async () => { await copyText(String(v)); toast(t('copied'), 'ok', 1100); } }, icon('copy')) : ''));
  };

  const outgoing = em.direction === 'out';
  addRow(t('detailsFrom'), outgoing ? em.from_addr : (em.from_name ? `${em.from_name} — ${em.from_addr}` : em.from_addr));
  addRow(t('detailsTo'), em.to_addr);
  addRow(t('detailsDate'), new Date(em.received_at).toLocaleString(locale()));
  addRow(t('detailsSize'), fmtBytes(em.size ?? 0), false);
  if (outgoing && em.provider) addRow(t('detailsVia'), em.provider);

  // the authentication verdicts, lifted out of Authentication-Results
  const authRaw = headers.filter((h2) => ['authentication-results', 'arc-authentication-results', 'received-spf'].includes(h2.k))
    .map((h2) => h2.v).join(' ');
  const verdict = (re) => authRaw.match(re)?.[1]?.toLowerCase() ?? null;
  const spf = verdict(/\bspf\s*=\s*(pass|fail|softfail|neutral|none|temperror|permerror)/i);
  const dkim = verdict(/\bdkim\s*=\s*(pass|fail|none|temperror|permerror)/i);
  const dmarc = verdict(/\bdmarc\s*=\s*(pass|fail|none|temperror|permerror)/i);
  if (spf || dkim || dmarc) {
    const chipRow = h('div', { class: 'mailx__auth' });
    for (const [name, val] of [['SPF', spf], ['DKIM', dkim], ['DMARC', dmarc]]) {
      if (!val) continue;
      chipRow.append(h('span', { class: `chip ${val === 'pass' ? 'is-on' : 'chip--warn'}` }, `${name} · ${val}`));
    }
    rows.append(h('div', { class: 'mailx__row' },
      h('span', { class: 'mailx__k' }, t('detailsAuth')), chipRow));
  }

  for (const h2 of headers) {
    if (['from', 'to', 'subject'].includes(h2.k)) continue;
    addRow(h2.k, h2.v, false);
  }

  const head = h('summary', {},
    icon('code'), h('span', {}, t('detailsTitle')),
    h('span', { class: 'mailx__chev' }, icon('chevron')));
  const details = h('details', { class: 'mailx' }, head, rows);
  if (!headers.length && !outgoing) {
    rows.append(h('div', { class: 'small muted', style: { padding: '2px 0 6px' } }, t('detailsEmpty')));
  }
  if (headers.length) {
    head.append(h('button', {
      class: 'icon-btn mailx__copy', title: t('detailsCopyAll'), 'aria-label': t('detailsCopyAll'),
      onclick: (e) => {
        e.preventDefault(); e.stopPropagation();
        copyText(headers.map((x) => `${x.k}: ${x.v}`).join('\n')).then(() => toast(t('copied'), 'ok', 1200));
      },
    }, icon('copy')));
  }
  return details;
}

/* ============================================================
   the attachment studio (v3.2.2)
   An attachment stopped being a dead chip: images preview and
   open in a lightbox, audio rides the panel's own player, video
   and pdf/text open in the viewer, and every file downloads.
   The area sits above the body, the way a mail client does it.
   ============================================================ */

const attKind = (a) => {
  const ct = String(a.content_type ?? '').toLowerCase().split(';')[0].trim();
  if (/^image\/(png|jpeg|jpg|gif|webp|bmp|avif)/.test(ct)) return 'image';
  if (/^image\//.test(ct)) return 'imageOther'; // svg & friends: never rendered, download only
  if (/^audio\//.test(ct)) return 'audio';
  if (/^video\//.test(ct)) return 'video';
  if (ct === 'application/pdf') return 'pdf';
  if (/^text\/plain/.test(ct)) return 'text';
  return 'file';
};
const attUrl = (a, disp) => `/api/emails/attachment/${a.id}${disp ? `?disp=${disp}` : ''}`;
// the forced-download twin of an inline URL — one place owns the swap
const attDlUrl = (a) => attUrl(a, 'attach');

// the area itself: one header, then the cards — thumbnails for pictures,
// kind glyphs for the rest, honest "refused" chips for files that could
// never be stored
function buildAttArea(atts) {
  const viewable = atts.filter((a) => a.available);
  const images = viewable.filter((a) => attKind(a) === 'image');

  const head = h('div', { class: 'atts__head' },
    icon('paperclip'),
    h('b', {}, `${t('attachTitle')} · ${fmtNum(atts.length)}`));

  const grid = h('div', { class: 'atts__grid' });
  const imageIdx = (a) => images.indexOf(a);

  for (const a of atts) {
    const kind = attKind(a);
    const name = a.filename ?? 'file';
    if (!a.available) {
      grid.append(h('span', {
        class: 'att-card att-card--dead', title: t('attachmentTooBig'),
      }, h('span', { class: 'att-card__glyph is-dead' }, icon('paperclip')),
        h('span', { class: 'att-card__meta' }, h('b', {}, name), h('span', { class: 'faint small' }, t('attRefused')))));
      continue;
    }
    if (kind === 'image') {
      const card = h('button', { class: 'att-card att-card--img', title: name, onclick: () => { vibrate(5); openLightbox(images, imageIdx(a)); } },
        h('img', { class: 'att-card__thumb', src: attUrl(a, 'inline'), alt: name, loading: 'lazy', decoding: 'async', width: '128', height: '76', draggable: 'false' }),
        h('span', { class: 'att-card__meta' }, h('b', {}, name), h('span', { class: 'faint small' }, fmtBytes(a.size ?? 0))));
      grid.append(card);
      continue;
    }
    // v3.2.6 — video cards wear a REAL frame: the first moment of the film
    // previews through a range request (the server serves single ranges),
    // so the card looks alive without downloading the whole movie
    if (kind === 'video') {
      const frame = h('video', {
        class: 'att-card__thumb att-card__thumb--video', src: `${attUrl(a, 'inline')}#t=0.1`,
        preload: 'metadata', muted: true, playsinline: true, tabindex: '-1', 'aria-hidden': 'true',
      });
      frame.addEventListener('loadeddata', () => { try { frame.currentTime = 0.1; } catch { /* some codecs refuse — the glyph stays */ } });
      const card = h('button', {
        class: 'att-card att-card--img att-card--video', title: name,
        onclick: () => { vibrate(5); openVideoViewer(a); },
      },
        frame,
        h('span', { class: 'att-card__playflag', 'aria-hidden': 'true' }, icon('play')),
        h('span', { class: 'att-card__meta att-card__meta--over' }, h('b', {}, name), h('span', { class: 'faint small' }, fmtBytes(a.size ?? 0))),
        h('button', {
          class: 'att-card__act att-card__act--corner', title: t('attDownload'), 'aria-label': t('attDownload'),
          onclick: (e) => { e.stopPropagation(); download(attDlUrl(a), { name, fallbackHref: attUrl(a) }); },
        }, icon('download')));
      grid.append(card);
      continue;
    }
    // the row shape: kind glyph · name+size · open · download
    const rowAtts = { class: 'att-card att-card--row' };
    const glyph = kind === 'audio' ? 'music' : kind === 'video' ? 'film' : kind === 'pdf' ? 'pdf' : kind === 'text' ? 'fileText' : 'zip';
    const card = h('div', rowAtts,
      h('span', { class: `att-card__glyph att-card__glyph--${kind}` }, icon(glyph)),
      h('span', { class: 'att-card__meta' }, h('b', {}, name), h('span', { class: 'faint small' }, fmtBytes(a.size ?? 0))));
    if (kind === 'audio') {
      card.append(h('button', { class: 'att-card__act att-card__act--go', title: t('playerTitle'), 'aria-label': t('playerTitle'), onclick: () => playTrack({ url: attUrl(a, 'inline'), dl: attUrl(a, 'attach'), title: name, subtitle: emPeerLabel(), mail: lastReaderMail, list: lastPlaylist, index: lastPlaylist.findIndex((x) => x.url === attUrl(a, 'inline')) }) }, icon('play')));
    } else if (kind === 'pdf' || kind === 'text') {
      card.append(h('button', { class: 'att-card__act att-card__act--go', title: t('attOpen'), 'aria-label': t('attOpen'), onclick: () => openFileViewer(a, kind) }, icon('eye')));
    }
    // v3.2.6 — the download rides the honest pipeline: fetch with the
    // session, name from the server's disposition, never a useless file
    card.append(h('button', { class: 'att-card__act', title: t('attDownload'), 'aria-label': t('attDownload'), onclick: () => download(attUrl(a, 'attach'), { name, fallbackHref: attUrl(a) }) }, icon('download')));
    grid.append(card);
  }

  return h('div', { class: 'atts' }, head, grid);
}

// the peer label under the player's title — whose letter this sound came in with
let lastReaderPeer = '';
function emPeerLabel() { return lastReaderPeer; }
// v3.2.9 — the reader's letter facts for the player's details strip
let lastReaderMail = null;
// the letter's audio playlist (v3.2.3) — the player's next/prev walks it;
// drawReader fills it in, the studio's play keys hand it to the player
let lastPlaylist = [];

// ---------- the lightbox: a letter's pictures, edge to edge ----------
let lbEl = null;
function closeLightbox() {
  if (!lbEl) return;
  const el = lbEl; lbEl = null;
  el.classList.remove('is-in');
  setTimeout(() => el.remove(), 240);
  window.removeEventListener('keydown', lbKeys, true);
}
function lbKeys(e) {
  if (!lbEl) return;
  if (e.key === 'Escape') { e.stopPropagation(); closeLightbox(); }
  if (e.key === 'ArrowLeft') { e.stopPropagation(); lbEl._step(-1); }
  if (e.key === 'ArrowRight') { e.stopPropagation(); lbEl._step(1); }
}
// v3.2.6 — the lightbox grows hands: double-tap (or wheel) zoom, pinch to
// scale, one-finger pan while zoomed, swipe to flip pages, and the next and
// previous pictures preload in the background so the swipe never waits.
function openLightbox(images, at) {
  closeLightbox();
  if (!images.length) return;
  vibrate(6);
  let idx = Math.max(0, Math.min(images.length - 1, at));
  let scale = 1, px = 0, py = 0;   // the pinch state
  let pinch = null;               // active two-finger gesture
  let panStart = null;            // active one-finger pan/flip
  const MAXS = 4, MINS = 1;

  const frame = h('div', { class: 'lightbox__frame' });
  const counter = h('span', { class: 'lightbox__counter mono' }, '');
  const zoomEl = h('span', { class: 'lightbox__zoom mono' }, '100%');
  const img = h('img', { class: 'lightbox__img', alt: '', draggable: 'false' });
  frame.append(img);
  const stage = h('div', { class: 'lightbox__stage' }, frame);

  const apply = () => {
    img.style.transform = `translate(${px}px, ${py}px) scale(${scale})`;
    img.classList.toggle('is-zoom', scale > 1.05);
    // v3.2.8 — the zoom reads itself honestly, no guessing
    zoomEl.textContent = `${Math.round(scale * 100)}%`;
  };
  const reset = () => { scale = 1; px = 0; py = 0; img.classList.remove('is-live'); apply(); };

  // v3.2.8 — the filmstrip: every picture of the letter as a tiny thumb,
  // the live one lit; a click jumps straight there. Desktop and phone both
  // get it — swiping stays, hopping joins.
  const strip = h('div', { class: 'lightbox__strip', role: 'tablist', 'aria-label': t('attachTitle') });
  images.forEach((im, i) => {
    const th = h('button', { class: 'lightbox__thumb', tabindex: '-1', 'aria-label': String(i + 1) },
      h('img', { src: attUrl(im, 'inline'), alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' }));
    th.addEventListener('click', (e) => { e.stopPropagation(); idx = i; paint(); vibrate(3); });
    strip.append(th);
  });
  strip.style.display = images.length > 1 ? '' : 'none';

  const dl = h('button', { class: 'icon-btn', title: t('attDownload'), 'aria-label': t('attDownload') }, icon('download'));
  dl.addEventListener('click', () => download(attDlUrl(images[idx]), { name: images[idx].filename ?? 'image', fallbackHref: attUrl(images[idx]) }));
  const prev = h('button', { class: 'lightbox__nav lightbox__nav--prev', 'aria-label': t('olderEmail') }, icon('chevron'));
  const next = h('button', { class: 'lightbox__nav lightbox__nav--next', 'aria-label': t('newerEmail') }, icon('chevron', 'rot-180'));
  const close = h('button', { class: 'icon-btn lightbox__close', title: t('close'), 'aria-label': t('close') }, icon('x'));

  const paint = () => {
    const a = images[idx];
    img.src = attUrl(a, 'inline');
    img.alt = a.filename ?? '';
    reset();
    counter.textContent = `${idx + 1} / ${images.length}`;
    const many = images.length > 1;
    prev.style.visibility = next.style.visibility = many ? '' : 'hidden';
    const nameEl = lbEl.querySelector('.lightbox__name');
    if (nameEl) nameEl.textContent = a.filename ?? '';
    // the strip's live thumb lights up and keeps itself in view
    [...strip.children].forEach((c2, i) => c2.classList.toggle('is-on', i === idx));
    strip.children[idx]?.scrollIntoView?.({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    // the neighbours load quietly — a swipe never shows a blank frame
    if (many) for (const d of [-1, 1]) {
      const nb = images[(idx + d + images.length) % images.length];
      if (nb) { const pre = new Image(); pre.src = attUrl(nb, 'inline'); }
    }
  };
  const step = (d) => { idx = (idx + d + images.length) % images.length; paint(); };
  prev.addEventListener('click', (e) => { e.stopPropagation(); step(-1); });
  next.addEventListener('click', (e) => { e.stopPropagation(); step(1); });
  close.addEventListener('click', closeLightbox);

  // --- the gestures: pinch zoom · double-tap · pan · swipe-flip ---
  const dist2 = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { stage.setPointerCapture?.(e.pointerId); } catch { /* synthetic or vanished pointer — the window-wide events still bubble */ }
    img.classList.add('is-live');   // gestures answer instantly — no spring lag
    if (stage._pts?.size >= 1) stage._pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    else stage._pts = new Map([[e.pointerId, { x: e.clientX, y: e.clientY }]]);
    const pts = [...stage._pts.values()];
    if (pts.length === 2) {
      pinch = { d0: dist2(pts), s0: scale };
      panStart = null;
    } else if (pts.length === 1) {
      panStart = { x: e.clientX, y: e.clientY, px, py, t: Date.now(), moved: false };
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!stage._pts?.has(e.pointerId)) return;
    stage._pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...stage._pts.values()];
    if (pts.length === 2 && pinch) {
      const d = dist2(pts);
      scale = Math.min(MAXS, Math.max(MINS, pinch.s0 * (d / Math.max(1, pinch.d0))));
      apply();
    } else if (pts.length === 1 && panStart) {
      const dx = e.clientX - panStart.x, dy = e.clientY - panStart.y;
      if (scale > 1.05) {
        px = panStart.px + dx; py = panStart.py + dy;
        panStart.moved = true;
        apply();
      } else if (Math.abs(dx) > 12) {
        panStart.moved = true;
        img.style.transform = `translate(${dx * 0.35}px, 0)`;
        img.style.opacity = String(1 - Math.min(.35, Math.abs(dx) / 700));
      }
    }
  });
  const endGesture = (e) => {
    if (stage._pts) { stage._pts.delete(e.pointerId); if (!stage._pts.size) stage._pts = null; }
    if (pinch && (!stage._pts || stage._pts.size < 2)) { pinch = null; if (scale <= 1.02) reset(); }
    if (panStart && (!stage._pts || stage._pts.size < 2)) {
      const dx = e.clientX - panStart.x;
      const quick = Date.now() - panStart.t < 420 && Math.abs(dx) > 48;
      if (scale <= 1.05 && quick && lbEl) { step(dx < 0 ? 1 : -1); }
      else { img.style.opacity = ''; reset(); }
      panStart = null;
    }
  };
  stage.addEventListener('pointerup', endGesture);
  stage.addEventListener('pointercancel', endGesture);
  // desktop wheel zoom + double-tap
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    scale = Math.min(MAXS, Math.max(MINS, scale * (e.deltaY < 0 ? 1.14 : 0.88)));
    if (scale === 1) reset(); else apply();
  }, { passive: false });
  let lastTap = 0;
  stage.addEventListener('pointerup', (e) => {
    if (panStart?.moved) return;
    const now = Date.now();
    if (now - lastTap < 300) {
      scale = scale > 1.05 ? 1 : 2.4;
      if (scale === 1) reset();
      else { px = 0; py = 0; apply(); }
      vibrate(4);
    }
    lastTap = now;
  });

  const el = h('div', { class: 'lightbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('attachTitle') },
    stage,
    h('div', { class: 'lightbox__bar' },
      h('span', { class: 'lightbox__name' }, ''),
      counter,
      zoomEl,
      h('span', { style: { flex: '1' } }),
      dl, close),
    prev, next,
    strip);
  el._step = step;
  document.body.append(el);
  lbEl = el;
  paint();
  requestAnimationFrame(() => el.classList.add('is-in'));
  window.addEventListener('keydown', lbKeys, true);
}

// ---------- the viewer: video / pdf / text in the panel's glass ----------
// v3.2.6 — the video viewer is a real player now: the film keeps the
// platform's native controls (the touch gestures phones already taught),
// and beneath it a Cmail strip answers the rest — ten-second skippers,
// playback speed, fullscreen, picture-in-picture (desktop), and the honest
// download. Leaving the modal pauses the film; nothing keeps decoding.
function openVideoViewer(a) {
  vibrate(5);
  const name = a.filename ?? 'video';
  // v3.2.8 — the dedicated video player, drawn in Cmail's glass: no more
  // the browser's bare controls — a railed seek with a buffered trail and
  // commit-on-release scrubbing, fa-digit clocks, big center play, skip ±10,
  // volume with mute memory, speed cycling, PiP, true fullscreen and the
  // keyboard (Space · ←/→ · M · F). The resume memory stays: the film
  // remembers where the eye left it.
  const v = h('video', { class: 'vplayer__video', playsinline: true, preload: 'metadata' });
  v.src = attUrl(a, 'inline');

  // ----- shared volume/speed memory with the audio player -----
  let vol = 1;
  try { const s = +localStorage.getItem('cmail_vol'); if (Number.isFinite(s) && s > 0) vol = s; } catch { /* */ }
  v.volume = vol; v.muted = vol === 0;

  // ----- resume memory -----
  const memoKey = `cmail_vpos:${a.id}`;
  try { const at = +localStorage.getItem(memoKey); if (at > 3 && Number.isFinite(at)) v.addEventListener('loadedmetadata', () => { try { v.currentTime = Math.min(at, v.duration - 1); } catch { /* */ } }, { once: true }); } catch { /* */ }
  let memoT = 0;
  v.addEventListener('timeupdate', () => {
    const n = Date.now();
    if (n - memoT < 3000) return;
    memoT = n;
    try { localStorage.setItem(memoKey, String(Math.floor(v.currentTime))); } catch { /* */ }
  });

  // ----- the seek rail (commit-on-release, the audio player's own manners) -----
  const rail = h('div', { class: 'vplayer__rail', role: 'slider', 'aria-label': t('playerSeek'), tabindex: '0' },
    h('span', { class: 'vplayer__trail' }, ''));
  const fill = h('span', { class: 'vplayer__fill' }, '');
  const knob = h('span', { class: 'vplayer__knob' }, '');
  rail.append(fill, knob);
  const timeEl = h('span', { class: 'vplayer__clock mono' }, faClock(0));
  const durEl = h('span', { class: 'vplayer__dur mono' }, faClock(0));
  const isRtl = () => document.documentElement.dir === 'rtl';
  let dragging = false;
  let dragRatio = 0;
  const ratioAt = (clientX) => {
    const r = rail.getBoundingClientRect();
    const raw = Math.min(1, Math.max(0, (clientX - r.left) / Math.max(1, r.width)));
    return isRtl() ? 1 - raw : raw;
  };
  const paintRail = () => {
    const d = Number.isFinite(v.duration) ? v.duration : 0;
    const r = dragging ? dragRatio : (d > 0 ? Math.min(1, (v.currentTime || 0) / d) : 0);
    fill.style.width = `${r * 100}%`;
    knob.style.insetInlineStart = `${r * 100}%`;
    timeEl.textContent = faClock(r * d);
    let buf = 0;
    try { for (let i = 0; i < v.buffered.length; i++) { if (v.buffered.start(i) <= (v.currentTime || 0) + 0.5) buf = Math.max(buf, v.buffered.end(i)); } } catch { /* no ranges yet */ }
    rail.querySelector('.vplayer__trail')?.style.setProperty('--buf', d > 0 ? `${Math.min(100, (buf / d) * 100)}%` : '0%');
  };
  rail.addEventListener('pointerdown', (e) => {
    if (!Number.isFinite(v.duration)) return;
    try { rail.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer */ }
    dragging = true;
    dragRatio = ratioAt(e.clientX);
    paintRail();
    const move = (ev) => { dragRatio = ratioAt(ev.clientX); paintRail(); };
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (!dragging) return;
      dragging = false;
      try { v.currentTime = ratioAt(ev.clientX) * v.duration; } catch { /* dead stream */ }
      paintRail();
      vibrate(3);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });
  rail.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { v.currentTime = Math.min(v.duration || 1e9, v.currentTime + 5); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { v.currentTime = Math.max(0, v.currentTime - 5); e.preventDefault(); }
  });

  // ----- the keys -----
  const playBtn = h('button', { class: 'vplayer__key', 'aria-label': t('playerPlay') }, icon('play'), icon('pause'));
  const centerPlay = h('button', { class: 'vplayer__center', 'aria-label': t('playerPlay') }, icon('play'));
  const toggle = () => {
    if (v.paused) v.play().catch(() => { });
    else v.pause();
    vibrate(5);
  };
  playBtn.addEventListener('click', toggle);
  centerPlay.addEventListener('click', toggle);
  v.addEventListener('click', toggle);

  const skip = (d) => () => { try { v.currentTime = Math.min(v.duration || 1e9, Math.max(0, v.currentTime + d)); vibrate(3); } catch { /* */ } };
  const backBtn = h('button', { class: 'vplayer__key vplayer__key--ghost', title: t('videoBack10'), 'aria-label': t('videoBack10') }, icon('back10'));
  backBtn.addEventListener('click', skip(-10));
  const fwdBtn = h('button', { class: 'vplayer__key vplayer__key--ghost', title: t('videoFwd10'), 'aria-label': t('videoFwd10') }, icon('fwd10'));
  fwdBtn.addEventListener('click', skip(10));

  const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
  let sIdx = Math.max(0, SPEEDS.indexOf(1));
  const speedBtn = h('button', { class: 'vplayer__key vplayer__key--ghost mono', title: t('playerSpeed'), 'aria-label': t('playerSpeed') }, `${SPEEDS[sIdx]}×`);
  speedBtn.addEventListener('click', () => {
    sIdx = (sIdx + 1) % SPEEDS.length;
    v.playbackRate = SPEEDS[sIdx];
    speedBtn.textContent = `${SPEEDS[sIdx]}×`;
    vibrate(3);
  });
  try { const r0 = +localStorage.getItem('cmail_vrate'); if (Number.isFinite(r0) && SPEEDS.includes(r0)) { sIdx = SPEEDS.indexOf(r0); v.playbackRate = r0; speedBtn.textContent = `${r0}×`; } } catch { /* */ }

  const volBtn = h('button', { class: 'vplayer__key vplayer__key--ghost', title: t('playerVolume'), 'aria-label': t('playerVolume') }, icon('volume2'));
  const volIn = h('input', { class: 'vplayer__vol', type: 'range', min: '0', max: '1', step: '0.01', value: String(vol), 'aria-label': t('playerVolume') });
  const volPaint = () => {
    volBtn.classList.toggle('is-mute', v.muted || v.volume === 0);
    volIn.value = String(v.muted ? 0 : v.volume);
  };
  volBtn.addEventListener('click', () => { v.muted = !v.muted; volPaint(); });
  volIn.addEventListener('input', () => {
    v.volume = +volIn.value; v.muted = +volIn.value === 0;
    try { localStorage.setItem('cmail_vol', volIn.value); } catch { /* */ }
    volPaint();
  });

  const fullBtn = h('button', { class: 'vplayer__key vplayer__key--ghost', title: t('videoFull'), 'aria-label': t('videoFull') }, icon('maximize'));
  fullBtn.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (stage?.requestFullscreen) await stage.requestFullscreen();
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();   // iPhone's own door
    } catch { /* the platform refused — the bar still answers */ }
  });
  const pipBtn = h('button', { class: 'vplayer__key vplayer__key--ghost', title: t('videoPip'), 'aria-label': t('videoPip') }, icon('pip'));
  pipBtn.addEventListener('click', async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if ('requestPictureInPicture' in v) await v.requestPictureInPicture();
      else toast(t('videoPip'), 'info', 1800);
    } catch { toast(t('videoPip'), 'info', 1800); }
  });
  const dlBtn = h('button', { class: 'btn btn--sm', title: t('attDownload'), 'aria-label': t('attDownload') }, icon('download'), h('span', { class: 'hide-sm' }, t('attDownload')));
  dlBtn.addEventListener('click', () => download(attDlUrl(a), { name, fallbackHref: attUrl(a) }));

  // ----- state paints: play/pause faces, buffering, the center key -----
  const statePaint = () => {
    const playing = !v.paused && !v.ended;
    stage.classList.toggle('is-playing', playing);
    stage.classList.toggle('is-buffer', playing && v.readyState < 3);
  };
  for (const ev of ['play', 'pause', 'playing', 'waiting', 'canplay', 'ended']) v.addEventListener(ev, () => { statePaint(); paintRail(); });
  for (const ev of ['timeupdate', 'loadedmetadata', 'durationchange', 'progress']) v.addEventListener(ev, paintRail);
  v.addEventListener('error', () => toast(t('playerError'), 'err', 3000));

  // ----- the keyboard: Space · arrows · M · F — only while this stage lives -----
  const keys = (e) => {
    const tgt = e.target;
    if (tgt && tgt.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.key === ' ') { e.preventDefault(); toggle(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); skip(isRtl() ? 10 : -10)(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); skip(isRtl() ? -10 : 10)(); }
    else if (e.key.toLowerCase() === 'm') { v.muted = !v.muted; volPaint(); }
    else if (e.key.toLowerCase() === 'f') fullBtn.click();
  };
  document.addEventListener('keydown', keys, true);

  const stage = h('div', { class: 'vplayer' },
    v,
    h('span', { class: 'vplayer__buf', 'aria-hidden': 'true' }, h('span', { class: 'spin--inline' }, icon('refresh'))),
    centerPlay,
    h('div', { class: 'vplayer__bar' },
      playBtn,
      backBtn, fwdBtn,
      timeEl,
      rail,
      durEl,
      h('span', { class: 'vplayer__volwrap' }, volBtn, volIn),
      speedBtn, pipBtn, fullBtn));

  const m = modal({
    title: name, iconName: 'film', wide: true, cls: 'attview attview--video',
    body: [stage],
    footer: [dlBtn, h('span', { style: { flex: '1' } }),
      h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('close'))],
    onClose: () => {
      document.removeEventListener('keydown', keys, true);
      try { v.pause(); } catch { /* */ }
      try { localStorage.setItem(memoKey, String(Math.floor(v.currentTime))); } catch { /* */ }
    },
  });
  // a guest without the download permission simply never held the button —
  // the strip's keys all degrade politely on engines that lack them
  if (!('requestPictureInPicture' in HTMLVideoElement.prototype)) pipBtn.style.display = 'none';
  if (!document.fullscreenEnabled && !v.webkitEnterFullscreen) fullBtn.style.display = 'none';
  volPaint();
  statePaint();
  paintRail();
}

// the fa-digit video clock — the same voice as the audio player
function faClock(sec) {
  if (!Number.isFinite(sec)) sec = 0;
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  const raw = `${m}:${String(s).padStart(2, '0')}`;
  return fmtNum(raw);
}

async function openFileViewer(a, kind) {
  vibrate(5);
  const dlBtn = h('button', { class: 'btn btn--sm', title: t('attDownload'), 'aria-label': t('attDownload') }, icon('download'), h('span', { class: 'hide-sm' }, t('attDownload')));
  dlBtn.addEventListener('click', () => download(attDlUrl(a), { name: a.filename ?? 'file', fallbackHref: attUrl(a) }));
  if (kind === 'pdf') {
    const frame = h('iframe', { class: 'attview__pdf', title: a.filename ?? 'pdf', src: attUrl(a, 'inline') });
    const m = modal({
      title: a.filename ?? 'pdf', iconName: 'pdf', wide: true, cls: 'attview',
      body: [frame],
      footer: [dlBtn, h('span', { style: { flex: '1' } }),
        h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('close'))],
    });
    return;
  }
  // plain text — fetch and set, word-wrap like the reader does
  let text = '';
  try {
    const res = await fetch(attUrl(a, 'inline'), { credentials: 'same-origin' });
    text = (await res.text()).slice(0, 200_000);
  } catch { text = ''; }
  const pre = h('pre', { class: 'attview__text mono' }, text || '—');
  const m = modal({
    title: a.filename ?? 'text', iconName: 'fileText', wide: true, cls: 'attview',
    body: [pre],
    footer: [dlBtn, h('span', { style: { flex: '1' } }),
      h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('close'))],
  });
}

// leaving the reader retires its floating surfaces — a lightbox must never
// haunt the next page. v3.2.5 — the AUDIO PLAYER stays: it is mounted
// outside the router precisely so a song keeps playing while you browse
// (leaving the letter no longer stops the music); it retires on logout,
// the privacy wipe and account switches instead.
window.addEventListener('hashchange', () => { closeLightbox(); });

// ---------- compose — the writing table, done the way the big clients do it ----------
// one honest window: inline rows instead of stacked labels, a body that grows
// with the message, a draft that survives a closed tab, mistakes said out loud
// next to the field instead of shouted from a toast.
// v3.2.0 — the composer grew teeth: files and images ride along as real
// attachments (image chips carry a live thumbnail), the whole sheet carries
// the studio polish — a gradient paper-plane sigil, icon rails beside the
// fields, a footer where the send key leads and the tools trail behind it.
const ATT_MAX_B64 = 26_666_668;   // matches the server's per-file budget (~20 MB raw)
const ATT_MAX_COUNT = 20;
const ATT_MAX_TOTAL_B64 = 26_666_668; // ~20 MB of attachments per letter

function fileToB64(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result || ''));
    fr.onerror = () => reject(new Error('read_failed'));
    fr.readAsDataURL(file);
  });
}

export async function openCompose(prefill = {}) {
  // a double-click used to stack two composers — one is enough
  if (document.querySelector('.modal--compose')) return;
  if (!state.addresses.length) await api.get('/api/addresses').then((r) => state.addresses = r.addresses ?? []).catch(() => {});

  // v3.3.2 — the sending gate made visible BEFORE anything is written: ask
  // the server which mailbox domains a sending service actually knows.
  // A mailbox on any other domain is the exact origin of the silent 422
  // the providers used to answer — here it is said in plain sight instead.
  // null (endpoint unreachable) keeps the old behaviour, no gating.
  if (!Array.isArray(state.sendDomains)) {
    const r = await api.get('/api/emails/sendable-domains').catch(() => null);
    state.sendDomains = r && Array.isArray(r.domains) ? r.domains : null;
    state.sendSenders = r && Array.isArray(r.senders) ? r.senders : [];
  }
  const senders = Array.isArray(state.sendSenders) ? state.sendSenders : [];
  const domOfAddr = (a) => String(a?.address ?? '').split('@')[1]?.trim().toLowerCase() ?? '';
  const sendList = Array.isArray(state.sendDomains) ? state.sendDomains : null;
  const canSend = (a) => !sendList || sendList.includes(domOfAddr(a));
  const sendableCount = state.addresses.filter(canSend).length;
  const sendBlocked = !!(sendList && sendableCount === 0);

  const DRAFT_KEY = 'cmail_draft';
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null'); } catch { saved = null; }
  const useSaved = !!(saved && (saved.to || saved.subject || saved.body) && !prefill.to && !prefill.subject);

  // v3.2.5 — signatures and templates live server-side (settings KV), one
  // fetch each, both optional: the composer works identically when neither
  // ever existed
  let sigs = {};
  let tpls = [];
  api.get('/api/emails/signatures').then((r) => { sigs = r.signatures ?? {}; syncSig(); }).catch(() => {});
  api.get('/api/emails/templates').then((r) => { tpls = r.templates ?? []; }).catch(() => {});

  const fromSel = h('select', { class: 'input compose__sel' },
    state.addresses.map((a) => {
      const ok = canSend(a);
      // a domain no sending service knows cannot carry the letter — the
      // option wears the fact on its face, and loses its click when a
      // registered sender exists to choose instead
      const label = ok ? a.address : `${a.address} — ${t('domainNotSendingShort')}`;
      return h('option', { value: a.id, disabled: !ok && sendableCount > 0 ? true : undefined, selected: a.id === state.currentAddressId || undefined }, label);
    }));
  // prefer the active account, but only when it can actually send — never
  // boot the sheet with a sender the provider will refuse
  const bootPick = (state.addresses.some((a) => a.id === state.currentAddressId && canSend(a)))
    ? state.currentAddressId
    : (state.addresses.find((a) => canSend(a))?.id ?? state.addresses[0]?.id ?? '');
  if (bootPick && state.addresses.some((a) => a.id === bootPick)) fromSel.value = bootPick;
  else if (fromSel.options[0]) fromSel.value = fromSel.options[0].value;
  fromSel.addEventListener('change', () => { fromErr.classList.add('hidden'); });
  const fromAva = h('span', { class: 'email-row__ava', style: { width: '26px', height: '26px', borderRadius: '9px', fontSize: '12px' } }, '');
  const syncFromAva = () => {
    const a = state.addresses.find((x) => x.id === fromSel.value);
    fromAva.textContent = (a?.address ?? '?').slice(0, 1).toUpperCase();
    fromAva.style.background = a ? avatarColor(a.address) : 'var(--acc)';
  };
  fromSel.addEventListener('change', () => { syncFromAva(); saveDraft(); });
  syncFromAva();

  // v3.3.3 — the letter names the service that carries it. One line under
  // the From row shows the exact API + sender email; several services on
  // one domain become a real, visible choice instead of a silent guess.
  const provLabel = (p) => (String(p) === 'resend' ? 'Resend' : 'Brevo');
  const viaWrap = h('div', { class: 'compose__viarow hidden' });
  let viaSel = null;
  const drawVia = () => {
    clear(viaWrap);
    viaSel = null;
    const a = state.addresses.find((x) => x.id === fromSel.value);
    if (!a || !sendList || !sendList.includes(domOfAddr(a))) { viaWrap.classList.add('hidden'); return; }
    const matched = senders.filter((s) => domOfAddr({ address: s.from_email ?? '' }) === domOfAddr(a));
    if (!matched.length) { viaWrap.classList.add('hidden'); return; }
    viaWrap.classList.remove('hidden');
    if (matched.length === 1) {
      viaWrap.append(
        h('span', { class: 'faint' }, `${t('composeVia')}:`),
        h('span', { class: 'compose__viachip mono ltr' }, icon('key'), `${provLabel(matched[0].provider)} · ${matched[0].from_email}`));
    } else {
      viaSel = h('select', { class: 'input compose__via-sel ltr', 'aria-label': t('composeVia') },
        matched.map((s) => h('option', { value: s.id }, `${provLabel(s.provider)} · ${s.from_email}${s.from_name ? ` — ${s.from_name}` : ''}`)));
      viaWrap.append(h('span', { class: 'faint' }, `${t('composeVia')}:`), viaSel);
    }
  };
  fromSel.addEventListener('change', drawVia);
  drawVia(); // the boot pick already sits in the selector

  const to = h('input', { class: 'input ltr compose__in', placeholder: 'name@example.com', value: useSaved ? (saved.to ?? '') : (prefill.to ?? '') });
  const subj = h('input', { class: 'input compose__in', placeholder: t('subject'), value: useSaved ? (saved.subject ?? '') : (prefill.subject ?? '') });
  // v3.2.5 — Cc/Bcc: folded away until the chip says otherwise
  const ccIn = h('input', { class: 'input ltr compose__in', placeholder: 'a@x.com, b@y.com', value: useSaved ? (saved.cc ?? '') : '' });
  const bccIn = h('input', { class: 'input ltr compose__in', placeholder: 'c@z.com', value: useSaved ? (saved.bcc ?? '') : '' });
  const ccRow = h('div', { class: 'compose__line compose__line--cc', style: { display: 'none' } },
    h('span', { class: 'compose__k' }, t('cc')), h('div', { class: 'compose__v' }, ccIn));
  const bccRow = h('div', { class: 'compose__line compose__line--cc', style: { display: 'none' } },
    h('span', { class: 'compose__k' }, t('bcc')), h('div', { class: 'compose__v' }, bccIn));
  const ccBtn = h('button', {
    class: 'btn btn--sm btn--ghost compose__ccbtn', title: t('ccBcc'),
    onclick: () => {
      const show = ccRow.style.display === 'none';
      ccRow.style.display = bccRow.style.display = show ? '' : 'none';
      if (show) setTimeout(() => ccIn.focus(), 30);
    },
  }, t('ccBcc'));
  const body = h('textarea', { class: 'input compose__body', placeholder: t('body') });
  if (useSaved) body.value = saved.body ?? '';
  else if (prefill.quote) {
    // v3.1.5 — reply carries the original letter with it: a dated header and
    // the text, prefixed line by line, ready under the cursor
    const q = String(prefill.quote.text ?? '');
    if (q.trim()) {
      const head = `${t('quoteHead')} ${prefill.quote.from} (${new Date(prefill.quote.date ?? Date.now()).toLocaleString(locale())}):`;
      body.value = `\n\n${head}\n${q.split('\n').map((l) => `> ${l}`).join('\n')}`;
    }
  }
  // a desktop-only resize grip on the composer body: dragging it changes the
  // writing area height; the pointer wears the resize-y face over the grip
  const bodyGrip = h('span', { class: 'compose__grip', 'data-cur': 'resize-y', title: t('composeResize'), 'aria-hidden': 'true' },
    h('i'), h('i'), h('i'));
  let gripY = 0, gripH = 0, gripOn = false;
  bodyGrip.addEventListener('pointerdown', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    gripOn = true; gripY = e.clientY; gripH = body.getBoundingClientRect().height;
    try { bodyGrip.setPointerCapture(e.pointerId); } catch { /* old */ }
    e.preventDefault();
  });
  bodyGrip.addEventListener('pointermove', (e) => {
    if (!gripOn) return;
    const h2 = Math.max(130, Math.min(320, gripH + (e.clientY - gripY)));
    body.style.height = `${h2}px`;
  });
  const gripEnd = () => { gripOn = false; };
  bodyGrip.addEventListener('pointerup', gripEnd);
  bodyGrip.addEventListener('pointercancel', gripEnd);

  const toErr = h('div', { class: 'compose__err hidden' }, icon('x'), h('span', {}, ''));
  // v3.3.2 — the From row gets its own honest error line, and the registered
  // domains sit under the picker in plain sight
  const fromErr = h('div', { class: 'compose__err hidden' }, icon('x'), h('span', {}, ''));
  const fromNote = sendList && sendList.length
    ? h('div', { class: 'compose__sendnote' },
        h('span', { class: 'faint' }, `${t('sendDomainsNote')}:`),
        h('span', { class: 'mono ltr' }, sendList.join(', ')))
    : null;
  const gateBanner = sendBlocked
    ? h('div', { class: 'compose__gate' },
        icon('lock'),
        h('span', { class: 'grow-1' }, t('noSendableAddr')),
        h('span', { class: 'mono ltr' }, sendList.length ? sendList.join(', ') : '—'))
    : null;

  // v3.2.5 — the signature follows the account: auto-appended while the
  // sheet is still empty, insertable later with its own tool key
  const syncSig = () => {
    const sig = sigs[fromSel.value];
    if (sig && !body.value.trim() && !prefill.quote && !body.dataset.sigDone) {
      body.dataset.sigDone = '1';
      body.value = sig;
      grow();
    }
  };

  // ---------- attachments — files and images ride along ----------
  // v3.3.4 round 4 — every file carries its own live upload state: ready →
  // uploading with a real percent from the request's upload progress → done,
  // or error with a retry key. Cancelling aborts the live request.
  const atts = []; // { name, type, b64 (dataURL), size, isImg, status, pct }
  const attList = h('div', { class: 'compose__atts', 'aria-label': t('attachTitle') });
  const fileInput = h('input', { type: 'file', multiple: true, style: { display: 'none' }, accept: '*/*' });
  let meterEl = null; // the letter's total attachment meter (v3.2.2)
  let xhr = null;     // the live send request — cancel aborts it
  let sending = false;

  const totalB64 = () => atts.reduce((n, a) => n + (a.b64.split(',')[1]?.length ?? 0), 0);

  function drawMeter() {
    if (!meterEl) return;
    const tot = totalB64();
    clear(meterEl);
    if (!atts.length) { meterEl.style.display = 'none'; return; }
    meterEl.style.display = '';
    const pct = Math.min(100, Math.round((tot / ATT_MAX_TOTAL_B64) * 100));
    meterEl.append(
      h('span', { class: 'compose__meter-rail' }, h('span', { class: `compose__meter-fill ${pct >= 100 ? 'is-hot' : ''}`, style: { width: `${pct}%` } })),
      h('span', { class: 'faint small mono' }, `${fmtBytes(Math.floor(tot * 0.75))} / ${fmtBytes(Math.floor(ATT_MAX_TOTAL_B64 * 0.75))}`));
  }

  function drawAtts() {
    clear(attList);
    if (!atts.length) { attList.style.display = 'none'; drawMeter(); return; }
    attList.style.display = '';
    for (const a of atts) {
      const st = a.status || 'ready';
      let progFill = null, progPct = null;
      const chip = h('div', { class: `att-chip--new ${a.isImg ? 'has-thumb' : ''} is-${st}` },
        a.isImg
          ? h('span', { class: 'att-chip__thumb', style: { backgroundImage: `url(${a.b64})` } }, '')
          : h('span', { class: 'att-chip__glyph' }, icon(st === 'error' ? 'info' : 'paperclip')),
        h('span', { class: 'att-chip__meta' },
          h('b', {}, a.name.length > 28 ? `${a.name.slice(0, 26)}…` : a.name),
          st === 'uploading'
            ? (progFill = h('span', { class: 'att-chip__fill', style: { width: `${Math.round(a.pct || 0)}%` } }),
               progPct = h('span', { class: 'att-chip__pct mono' }, `${Math.round(a.pct || 0)}%`),
               h('span', { class: 'att-chip__prog' }, h('span', { class: 'att-chip__rail' }, progFill), progPct))
            : st === 'error'
              ? h('span', { class: 'att-chip__err' }, icon('info'), t('attachUploadFail'))
              : st === 'done'
                ? h('span', { class: 'att-chip__ok' }, icon('check'), `${fmtBytes(a.size)}`)
                : h('span', { class: 'faint' }, fmtBytes(a.size))),
        st === 'uploading'
          ? h('button', { class: 'att-chip__x', title: t('attachRemove'), 'aria-label': t('attachRemove'), onclick: () => { a._cancelled = true; try { xhr?.abort(); } catch { /* gone */ } } }, icon('x'))
          : st === 'error'
            ? h('button', { class: 'btn btn--sm btn--ghost att-chip__retry', onclick: () => retryUpload() }, icon('refresh'), h('span', {}, t('retry')))
            : h('button', {
                class: 'att-chip__x', title: t('attachRemove'), 'aria-label': t('attachRemove'),
                onclick: () => { if (sending) return; atts.splice(atts.indexOf(a), 1); drawAtts(); vibrate(5); },
              }, icon('x')));
      a._fill = progFill; a._pct = progPct;
      attList.append(chip);
    }
    if (!meterEl) {
      meterEl = h('div', { class: 'compose__meter', 'aria-hidden': 'true' });
      attList.append(meterEl);
    } else attList.append(meterEl);
    drawMeter();
    attList.append(h('span', { class: 'compose__att-hint' }, t('attachHint')));
  }

  async function addFiles(list) {
    if (sending) return;
    for (const f of Array.from(list ?? [])) {
      if (atts.length >= ATT_MAX_COUNT) { toast(t('attachCountMax').replace('{n}', String(ATT_MAX_COUNT)), 'err'); break; }
      try {
        const url = await fileToB64(f);
        const b64 = url.split(',')[1] ?? '';
        if (!b64) continue;
        if (b64.length > ATT_MAX_B64) { toast(t('attachTooBig').replace('{n}', f.name), 'err'); continue; }
        if (totalB64() + b64.length > ATT_MAX_TOTAL_B64) { toast(t('attachTotalMax'), 'err'); break; }
        atts.push({ name: f.name || 'file', type: f.type || 'application/octet-stream', b64: url, size: f.size || Math.floor(b64.length * .75), isImg: /^image\//.test(f.type), status: 'ready', pct: 0 });
      } catch { /* unreadable file — skip it */ }
    }
    drawAtts();
  }
  fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });
  // drop a file straight on the body — the same gesture the desktop mail
  // clients taught the world
  ['dragover', 'dragenter'].forEach((ev) => body.addEventListener(ev, (e) => { e.preventDefault(); body.classList.add('is-drop'); }));
  ['dragleave', 'drop'].forEach((ev) => body.addEventListener(ev, (e) => { e.preventDefault(); body.classList.remove('is-drop'); }));
  body.addEventListener('drop', (e) => { if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files); });

  // the draft rides in localStorage — closed tab, reload, nothing is lost
  // (attachments stay session-local on purpose: no multi-megabyte base64
  // blobs parked in localStorage behind the user's back)
  const dNote = h('span', { class: 'compose__draft' }, useSaved ? t('draftRestored') : '');
  let dT = null;
  function saveDraft() {
    clearTimeout(dT);
    dT = setTimeout(() => {
      const d = { from: fromSel.value, to: to.value, subject: subj.value, body: body.value, at: Date.now() };
      if (ccRow.style.display !== 'none') d.cc = ccIn.value;
      if (bccRow.style.display !== 'none') d.bcc = bccIn.value;
      if (d.to || d.subject || d.body) { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); dNote.textContent = t('draftSaved'); }
      else { localStorage.removeItem(DRAFT_KEY); dNote.textContent = ''; }
    }, 500);
  }
  to.addEventListener('input', saveDraft);
  subj.addEventListener('input', saveDraft);
  ccIn.addEventListener('input', saveDraft);
  bccIn.addEventListener('input', saveDraft);

  // the body grows with the message, up to a sane ceiling
  const grow = () => { body.style.height = 'auto'; body.style.height = `${Math.min(300, Math.max(140, body.scrollHeight))}px`; };
  body.addEventListener('input', () => { grow(); saveDraft(); });
  setTimeout(grow, 0);

  const btn = h('button', { class: 'btn btn--primary compose__send', type: 'button' }, icon('send'), h('span', {}, t('send')));

  // v3.2.5 — the signature and template tools ride the footer rail beside
  // the attach key
  const sigBtn = h('button', {
    class: 'icon-btn compose__tool', title: t('signature'), 'aria-label': t('signature'),
    onclick: () => {
      const sig = sigs[fromSel.value];
      if (!sig) { toast(t('signatureNone'), 'info', 2600); return; }
      body.value = `${body.value.replace(/\s*$/, '')}\n\n${sig}`;
      grow(); saveDraft();
      toast(t('signatureInserted'), 'ok', 1200);
    },
  }, icon('note'));
  const tplBtn = h('button', {
    class: 'icon-btn compose__tool', title: t('tplTitle'), 'aria-label': t('tplTitle'),
    onclick: () => openTplPicker(),
  }, icon('copy'));
  function openTplPicker() {
    const listWrap = h('div', { class: 'menu-stack' });
    const drawList = () => {
      clear(listWrap);
      if (!tpls.length) listWrap.append(h('div', { class: 'small muted', style: { padding: '4px 2px 10px' } }, t('tplNone')));
      for (const tp of tpls) {
        listWrap.append(h('div', { class: 'row' },
          h('button', { class: 'btn menu-act', onclick: () => { if (tp.subject) subj.value = tp.subject; body.value = tp.body; grow(); saveDraft(); m.close(); } }, tp.name),
          h('button', { class: 'icon-btn', title: t('delete'), 'aria-label': t('delete'), onclick: async () => {
            try { const r2 = await api.del(`/api/emails/templates/${tp.id}`); tpls = r2.templates ?? []; drawList(); } catch (e2) { toast(errText(e2), 'err'); }
          } }, icon('trash'))));
      }
    };
    drawList();
    const nameIn = h('input', { class: 'input', placeholder: t('tplName'), maxlength: 80 });
    const saveNow = async () => {
      if (!body.value.trim()) { nameIn.focus(); return; }
      try {
        const r2 = await api.put('/api/emails/templates', {
          name: nameIn.value.trim() || `${t('tplTitle')} ${tpls.length + 1}`,
          subject: subj.value, body: body.value,
        });
        tpls = r2.templates ?? [];
        toast(t('tplSaved'), 'ok', 1400);
        m.close();
      } catch (e2) { toast(errText(e2), 'err'); }
    };
    nameIn.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); saveNow(); } });
    const m = modal({
      title: t('tplTitle'), iconName: 'note',
      body: [
        listWrap,
        h('div', { class: 'field mt-2' }, h('div', { class: 'row' }, nameIn,
          h('button', { class: 'btn btn--sm btn--primary', onclick: saveNow }, icon('plus'), t('tplSave')))),
      ],
      footer: [h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('cancel'))],
    });
  }

  // the footer is the send row: the send button LEADS the row (the first
  // thing the eye meets in RTL and LTR alike), the attach tool rides beside
  // it, the quiet cancel follows, and the draft note trails at the far end
  const m = modal({
    title: t('composeTitle'), iconName: 'send', wide: true, cls: 'modal--compose',
    body: [
      h('div', { class: 'compose' },
        ...(gateBanner ? [gateBanner] : []),
        h('div', { class: 'compose__line' },
          h('span', { class: 'compose__k' }, t('from')),
          h('div', { class: 'compose__v compose__fromrow' }, fromAva, fromSel, fromErr)),
        viaWrap,
        ...(fromNote ? [fromNote] : []),
        h('div', { class: 'compose__line' },
          h('span', { class: 'compose__k' }, t('to_')),
          h('div', { class: 'compose__v compose__toRow' }, to, ccBtn, toErr)),
        ccRow,
        bccRow,
        h('div', { class: 'compose__line' },
          h('span', { class: 'compose__k' }, t('subject')),
          h('div', { class: 'compose__v' }, subj)),
        attList,
        body,
        bodyGrip,
        fileInput),
    ],
    footer: [
      h('div', { class: 'compose__foot' },
        btn,
        h('div', { class: 'compose__tools' },
          h('button', {
            class: 'icon-btn compose__tool', title: t('attachAdd'), 'aria-label': t('attachAdd'),
            onclick: () => fileInput.click(),
          }, icon('paperclip')),
          sigBtn,
          tplBtn,
          h('button', {
            class: 'icon-btn compose__tool compose__tool--discard', title: t('discardDraft'), 'aria-label': t('discardDraft'),
            onclick: () => {
              confirmBox(t('discardDraft'), () => {
                localStorage.removeItem(DRAFT_KEY);
                to.value = subj.value = body.value = '';
                atts.length = 0; drawAtts();
                dNote.textContent = t('draftDiscarded');
                toast(t('draftDiscarded'), 'ok', 1400);
              }, true);
            },
          }, icon('trash')),
          h('button', { class: 'btn btn--ghost compose__cancel', onclick: () => m.close() }, t('cancel'))),
        h('span', { class: 'compose__foot-note' }, dNote, h('kbd', { class: 'compose__kbd' }, 'Ctrl ↵'))),
    ],
  });

  vibrate(6);
  const send = async () => {
    const fromAddr = state.addresses.find((a) => a.id === fromSel.value);
    // v3.3.2 — the gate is the server's word too: a sender whose domain no
    // sending service knows is stopped HERE, with the sentence, not with a
    // provider's 422 after the fact
    if (sendList && !canSend(fromAddr)) {
      fromErr.querySelector('span').textContent = t('domainNotSending');
      fromErr.classList.remove('hidden');
      fromSel.focus();
      return;
    }
    const toVal = to.value.trim();
    const badTo = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toVal);
    const emptyBody = !body.value.trim();
    // v3.2.5 — Cc/Bcc validate exactly like the server does: comma-separated,
    // every address whole, ten per field
    const rcpsOk = (raw) => {
      const list = raw.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
      return list.length <= 10 && list.every((a) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a));
    };
    const badCc = ccRow.style.display !== 'none' && ccIn.value.trim() && !rcpsOk(ccIn.value);
    const badBcc = bccRow.style.display !== 'none' && bccIn.value.trim() && !rcpsOk(bccIn.value);
    if (badTo || emptyBody || badCc || badBcc) {
      toErr.querySelector('span').textContent = badTo ? t('invalidRecipient')
        : (badCc || badBcc) ? t('invalidCcBcc')
        : t('emptyBodyWarn');
      toErr.classList.remove('hidden');
      (badCc ? ccIn : badBcc ? bccIn : badTo ? to : body).focus();
      return;
    }
    if (sending) return;   // the send waits for the live upload to finish
    toErr.classList.add('hidden');
    btn.disabled = true;
    vibrate(14);
    // v3.3.4 round 4.1 — the live percent never spins: a still rail and a
    // fixed-width number slot, with no rotating glyph beside or around it
    clear(btn);
    btn.append(
      h('span', { class: 'compose__sendprog' },
        h('span', { class: 'compose__sendrail', 'aria-hidden': 'true' }, h('i', { class: 'compose__sendfill' })),
        h('span', { class: 'compose__sendpct' }, '0%')));
    island.sending();   // the island takes the news from here on
    sending = true;
    for (const a of atts) { a.status = 'uploading'; a.pct = 0; }
    drawAtts();
    try {
      const r = await sendViaXhr({
        from_address_id: fromSel.value, to: toVal, subject: subj.value, text: body.value,
        ...(viaSel && viaSel.value ? { identity_id: viaSel.value } : {}),
        ...(ccRow.style.display !== 'none' && ccIn.value.trim() ? { cc: ccIn.value } : {}),
        ...(bccRow.style.display !== 'none' && bccIn.value.trim() ? { bcc: bccIn.value } : {}),
        attachments: atts.map((a) => ({ filename: a.name, content_type: a.type, content_b64: a.b64 })),
      });
      sending = false;
      for (const a of atts) { a.status = 'done'; a.pct = 100; }
      localStorage.removeItem(DRAFT_KEY);
      vibrate([10, 40, 10, 40, 18]);
      island.sent(r.id ?? '', toVal);
      if (atts.length) toast(t('attachSent').replace('{n}', fmtNum(atts.length)), 'ok', 2600);
      m.close();
      // the sent mail joins the account immediately — the list tells the truth
      window.dispatchEvent(new CustomEvent('cmail:refresh-mail'));
    } catch (e) {
      sending = false;
      island.hide();
      const aborted = e?.code === 'aborted';
      // the live request ended early: files go back to ready on a cancel,
      // and wear an honest error + retry key on a real failure
      // a file removed with its × mid-upload leaves the list completely
      if (aborted) for (let i = atts.length - 1; i >= 0; i--) if (atts[i]._cancelled) atts.splice(i, 1);
      for (const a of atts) {
        if (a.status === 'uploading' || a.status === 'done') a.status = aborted ? 'ready' : 'error';
        if (aborted) a.pct = 0;
      }
      drawAtts();
      if (aborted) {
        toast(t('cancel'), 'info', 1200);
      } else {
        // the server's domain verdict lands next to the picker it belongs to
        if (e?.code === 'domain_not_sending') {
          fromErr.querySelector('span').textContent = e.detail ? `${t('domainNotSending')} (${String(e.detail).slice(0, 100)})` : t('domainNotSending');
          fromErr.classList.remove('hidden');
        }
        toast(errText(e), 'err');
      }
      btn.disabled = false;
      clear(btn);
      btn.append(icon('send'), h('span', {}, t('send')));
    }
  };
  // the send rides one real XHR so the upload has a real byte meter: each
  // attachment's share of the request body maps to its own percentage, and
  // the live request is kept so Cancel can abort it.
  function sendViaXhr(payload) {
    return new Promise((resolve, reject) => {
      const bodyStr = JSON.stringify(payload);
      const spans = [];
      let pos = 0;
      for (const a of atts) {
        const needle = `"content_b64":"${a.b64}"`;
        let idx = bodyStr.indexOf(needle, pos);
        if (idx < 0) idx = pos;
        spans.push({ a, start: idx, end: idx + needle.length });
        pos = idx + needle.length;
      }
      const tick = (loaded) => {
        for (const sp of spans) {
          const span = Math.max(1, sp.end - sp.start);
          const pct = Math.max(0, Math.min(100, ((loaded - sp.start) / span) * 100));
          sp.a.pct = pct;
          if (sp.a._fill) sp.a._fill.style.width = `${Math.round(pct)}%`;
          if (sp.a._pct) sp.a._pct.textContent = `${Math.round(pct)}%`;
        }
        const all = `${Math.round((loaded / Math.max(1, bodyStr.length)) * 100)}%`;
        const l = btn.querySelector('.compose__sendpct');
        if (l) l.textContent = all;
        const f = btn.querySelector('.compose__sendfill');
        if (f) f.style.width = all;
      };
      const x = new XMLHttpRequest();
      xhr = x;
      x.open('POST', '/api/emails/send', true);
      x.withCredentials = true;
      x.setRequestHeader('content-type', 'application/json');
      x.upload.onprogress = (e) => { if (e.lengthComputable) tick(e.loaded); };
      x.onload = () => {
        if (xhr === x) xhr = null;
        let data = null;
        try { data = JSON.parse(x.responseText); } catch { data = null; }
        if (x.status >= 200 && x.status < 300 && data && data.ok !== false) { tick(bodyStr.length); resolve(data || { ok: true }); return; }
        const err = new Error(data?.error || `HTTP ${x.status}`);
        err.code = data?.error || 'http_error';
        err.detail = data?.detail;
        reject(err);
      };
      x.onerror = () => { if (xhr === x) xhr = null; const err = new Error('network'); err.code = 'network'; reject(err); };
      x.onabort = () => { if (xhr === x) xhr = null; const err = new Error('aborted'); err.code = 'aborted'; reject(err); };
      x.send(bodyStr);
    });
  }
  function retryUpload() {
    if (sending) return;
    for (const a of atts) { if (a.status === 'error') { a.status = 'ready'; a.pct = 0; } }
    drawAtts();
    send();
  }
  btn.addEventListener('click', send);
  // the big clients let you fire with the keyboard — Ctrl/Command + Enter
  const keysend = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); send(); } };
  for (const el of [to, subj, body]) el.addEventListener('keydown', keysend);
  setTimeout(() => to.focus(), 80);
}

// ---------- random local part ----------
function randLocal() {
  const words = ['swift', 'quiet', 'amber', 'noble', 'velvet', 'orbit', 'lunar', 'cobalt', 'ember', 'onyx', 'delta', 'echo', 'atlas', 'raven', 'frost', 'sable'];
  const w = words[Math.floor(Math.random() * words.length)];
  const n = Math.random().toString(36).slice(2, 8);
  return `${w}.${n}`;
}

// ---------- create inbox modal (shared with addresses view) ----------
export async function createAddressModal(onDone) {
  try {
    if (!state.domains.length) {
      const r = await api.get('/api/addresses/domains');
      state.domains = r.domains ?? [];
    }
  } catch (e) { toast(errText(e), 'err'); return; }
  // only domains that finished their registration can hold a mailbox —
  // drafts and verifying ones stay out of the picker entirely
  const usable = state.domains.filter((d) => !d.status || d.status === 'verified' || d.status === 'unverified');
  if (!usable.length) {
    toast(t('noUsableDomain'), 'err');
    return;
  }

  let kind = 'temp';
  const kindRow = h('div', { class: 'row', style: { gap: '8px' } });
  const domainSel = h('select', { class: 'input' }, usable.map((d) => h('option', { value: d.name }, d.name)));
  const local = h('input', { class: 'input ltr', placeholder: 'name' });
  const labelIn = h('input', { class: 'input', placeholder: t('label') });
  const ttlSel = h('select', { class: 'input' },
    [['1', t('hour1')], ['6', t('hours6')], ['24', t('hours24')], ['72', t('days3')], ['168', t('days7')], ['720', t('days30')]]
      .map(([v, l]) => h('option', { value: v, selected: v === '24' || undefined }, l)));
  const ttlField = h('div', { class: 'field' }, h('label', {}, t('ttl')), ttlSel);

  function drawKind() {
    clear(kindRow);
    for (const [k, lab] of [['temp', t('temporary')], ['permanent', t('permanent')]]) {
      kindRow.append(h('button', {
        class: `chip ${kind === k ? 'is-on' : ''}`,
        onclick: () => { kind = k; drawKind(); ttlField.style.display = kind === 'temp' ? '' : 'none'; },
      }, icon(k === 'temp' ? 'clock' : 'mail'), lab));
    }
  }
  drawKind();

  const btn = h('button', { class: 'btn btn--primary', type: 'submit' }, icon('plus'), t('createAddress'));
  const m = modal({
    title: t('createAddress'), iconName: 'mail',
    body: [
      h('div', { class: 'field' }, h('label', {}, t('addrKind')), kindRow),
      h('div', { class: 'field' }, h('label', {}, t('domain')), domainSel),
      h('div', { class: 'field' },
        h('label', {}, t('localPart')),
        h('div', { class: 'row' },
          local,
          h('button', { class: 'btn btn--sm', title: t('random'), onclick: () => { local.value = randLocal(); } }, icon('refresh')))),
      ttlField,
      h('div', { class: 'field' }, h('label', {}, t('label')), labelIn),
    ],
    footer: [h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('cancel')), btn],
  });

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    try {
      const r = await api.post('/api/addresses', {
        local: local.value.trim() || '__random__',
        domain: domainSel.value,
        kind,
        ttl_hours: parseInt(ttlSel.value, 10),
        label: labelIn.value.trim(),
      });
      state.currentAddressId = r.address.id;
      localStorage.setItem('cmail_acct', r.address.id);
      toast(t('saved'), 'ok', 1400);
      m.close();
      onDone?.();
    } catch (e) { toast(errText(e), 'err'); btn.disabled = false; }
  });
}
