// Cmail — API client + shared state
import { t } from './i18n.js';

export const state = {
  user: null,
  addresses: [],
  domains: [],
  currentAddressId: null,
  setup: null,
  unread: 0,
  lockMode: 'totp', // what the top padlock asks for: 'totp' | 'password'
  sessionLocked: false, // v3.1.1: the server's lock fact for THIS session
  sendDomains: null, // v3.3.2: the domains a sending service actually knows — null = not asked yet
  sendSenders: [], // v3.3.3: those services' public faces (id, provider, sender email) — the composer's «via» picker
};

const BASE = ''; // same-origin

// ---------- the global progress bar ----------
// any request that runs longer than a blink paints a thin living bar at the
// very top of the page — nobody ever stares at a silent screen again
let inflight = 0;
let barShowT = null;
let barEl = null;

function progressStart() {
  inflight++;
  // v3.2.9 — the cursor hears the room too: one request in flight is enough
  // for the pointer to wear its busy face (see cursors.js)
  if (inflight === 1) window.dispatchEvent(new CustomEvent('cmail:busy', { detail: true }));
  if (barShowT || barEl) return;
  barShowT = setTimeout(() => {
    barShowT = null;
    if (barEl) return;
    barEl = document.createElement('div');
    barEl.className = 'loadbar';
    barEl.setAttribute('aria-hidden', 'true');
    barEl.innerHTML = '<i></i>';
    document.body.append(barEl);
    requestAnimationFrame(() => barEl?.classList.add('is-on'));
  }, 280);
}

function progressEnd() {
  inflight = Math.max(0, inflight - 1);
  // v3.2.9 — the room is quiet again: the busy face leaves the pointer
  if (inflight === 0) window.dispatchEvent(new CustomEvent('cmail:busy', { detail: false }));
  if (inflight > 0) return;
  if (barShowT) { clearTimeout(barShowT); barShowT = null; return; }
  if (barEl) {
    const b = barEl;
    barEl = null;
    b.classList.remove('is-on');
    b.classList.add('is-done');
    setTimeout(() => b.remove(), 420);
  }
}

async function request(method, path, body, opts = {}) {
  progressStart();
  try {
    // v3.2.5 — the client can cancel (AbortController on navigation) and a
    // hung GET can no longer pin the progress bar forever: 45 s ceiling on
    // reads, passthrough signal everywhere (never on uploads — a 20 MB
    // attachment on a slow line is allowed to take its time).
    const signal = opts.signal ?? (method === 'GET' ? AbortSignal.timeout(45_000) : undefined);
    const res = await fetch(BASE + path, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      signal,
      ...opts,
    });
    let data = null;
    try { data = await res.json(); } catch { /* non-json */ }
    if (res.status === 401 && !path.startsWith('/api/auth') && !path.startsWith('/api/setup')) {
      // session died
      window.dispatchEvent(new CustomEvent('cmail:unauthorized'));
    }
    // v3.1.1: the worker refused a locked session — repaint the lock at once.
    // The server owns the locked state; the shell just mirrors it. The
    // exempt paths (auth/setup) never carry the flag, so no loop is possible.
    if (data?.error === 'session_locked' && !path.startsWith('/api/auth') && !path.startsWith('/api/setup')) {
      window.dispatchEvent(new CustomEvent('cmail:locked'));
    }
    // v3.2.9 — the worker refused a SUSPENDED share: the blue page rises the
    // same second, from whichever call hit the wall first. No refresh, no
    // wait for the next poll — the server's word is the trigger itself.
    if (data?.error === 'suspended_share') {
      window.dispatchEvent(new CustomEvent('cmail:share-frozen'));
    }
    if (!res.ok || (data && data.ok === false)) {
      const err = new Error(data?.error || `HTTP ${res.status}`);
      err.code = data?.error || 'http_error';
      err.detail = data?.detail;
      throw err;
    }
    return data;
  } catch (e) {
    // an aborted read is the user's own navigation — silence, not an error
    if (e?.name === 'AbortError' || e?.name === 'TimeoutError') {
      const err = new Error(e.name === 'TimeoutError' ? 'timeout' : 'aborted');
      err.code = e.name === 'TimeoutError' ? 'timeout' : 'aborted';
      throw err;
    }
    throw e;
  } finally {
    progressEnd();
  }
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b),
  put: (p, b) => request('PUT', p, b),
  patch: (p, b) => request('PATCH', p, b),
  del: (p) => request('DELETE', p),
};

export function errText(e) {
  const map = {
    invalid_credentials: 'invalidCredentials',
    weak_password: 'weakPassword',
    invalid_username: 'invalidUsername',
    address_taken: 'addressTaken',
    invalid_local_part: 'invalidLocal',
    invalid_domain: 'invalidDomain',
    address_limit: 'addrLimit',
    rate_limited: 'rateLimited',
    invalid_secret: 'invalidSecret',
    invalid_uri: 'invalidUri',
    invalid_code: 'totpBadCode',
    pending_expired: 'totpPendingExpired',
    totp_enabled: 'totpAlreadyOn',
    not_found: 'error',
    name_required: 'nameRequired',
    sending_not_configured: 'sendingNotConfigured',
    empty_body: 'emptyBody',
    invalid_recipient: 'invalidRecipient',
    invalid_sender: 'invalidSender',
    cannot_delete_self: 'cannotDeleteSelf',
    domain_not_ready: 'errDomainNotReady',
    forbidden: 'forbidden',
    totp_not_enabled: 'totpNotEnabled',
    device_limit: 'deviceLimit',
    tables_missing: 'setupNeedDbToast',
    suspended_share: 'suspendedShare',
    cannot_change_own_role: 'cannotChangeOwnRole',
    session_locked: 'lockTitle',
    // v3.1.5 — database failures and provider failures arrive as classified
    // codes and leave as one human sentence each
    send_failed: 'sendFailed',
    db_error: 'dbErrGeneric',
    db_not_authorized: 'dbErrAuth',
    schema_outdated: 'dbErrSchema',
    // v3.3.2 — the composer's domain gate says the truth in one sentence:
    // which domains a sending service actually knows
    domain_not_sending: 'domainNotSending',
    invalid_email: 'invalidRecipient',
  };
  const mapped = map[e?.code];
  // the provider's own answer is diagnostic gold for outgoing mail — keep
  // it, trimmed. Database codes never show their raw detail; the pointer to
  // the Health panel is the only "detail" a human needs.
  if (mapped) {
    if (e?.code === 'send_failed' && e.detail) return `${t(mapped)} — ${String(e.detail).slice(0, 140)}`;
    if (e?.code === 'domain_not_sending' && e.detail) return `${t(mapped)} (${String(e.detail).slice(0, 100)})`;
    return t(mapped);
  }
  return e?.detail ? `${t('error')} — ${e.detail}` : t('error');
}
