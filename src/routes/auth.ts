// Cmail — auth routes: login / 2FA login / me / password / account TOTP
// Single-user ecosystem: one account exists, created on first visit.
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Env, AppEnv, SessionUser } from '../util';
import {
  usernameValid, passwordStrong, hashPassword, verifyPassword, needsRehash, uid, now,
  getSetting, setSetting, sealText, openText, randomToken, shareSuspended, shareExpired,
} from '../util';
import {
  createSession, setSessionCookie, clearSessionCookie, destroySession, tokenFrom,
  requireUser, requireOwner, clientIp, rateLimit, rateLimitClear
} from '../auth';
import { randomSecret, verifyTotp, verifyTotpStep, buildOtpauthUri } from '../totp';
import { renderSVG } from 'uqr';

const app = new Hono<AppEnv>();

// v3.2.6 — the unread counter behind ?address_id: the top bar's badge speaks
// for the OPENED mailbox, so /me counts only that address — and only incoming
// mail (outgoing rows are born read, but a legacy database may disagree, and
// the badge never again says what the user cannot see). An address the user
// does not own (or a database the direction column never reached) falls back
// to the honest user-wide count. Share guests intersect the scope with the
// mailboxes their credential can actually see.
async function scopedUnread(c: Context<AppEnv>, userId: string, scopeId: string): Promise<number> {
  const incomingGuard = ' AND direction != \'out\'';
  const attempt = async (sql: string, bind: unknown[]): Promise<number | null> => {
    try {
      const r = await c.env.DB.prepare(sql).bind(...bind).first<{ n: number }>();
      return r?.n ?? 0;
    } catch {
      // a database the 0008 migration never reached has no direction column
      try {
        const r = await c.env.DB.prepare(sql.replace(incomingGuard, '')).bind(...bind).first<{ n: number }>();
        return r?.n ?? 0;
      } catch { return null; }
    }
  };
  if (scopeId) {
    const owned = await c.env.DB.prepare(
      'SELECT id FROM addresses WHERE id = ? AND user_id = ?'
    ).bind(scopeId, userId).first<{ id: string }>().catch(() => null);
    if (owned) {
      const n = await attempt(
        `SELECT COUNT(*) AS n FROM emails WHERE address_id = ? AND is_read = 0${incomingGuard}`,
        [scopeId]
      );
      if (n !== null) return n;
    }
  }
  const n = await attempt(
    `SELECT COUNT(*) AS n FROM emails WHERE user_id = ? AND is_read = 0${incomingGuard}`,
    [userId]
  );
  return n ?? 0;
}

// v3.1.3 — unknown usernames and wrong passwords now cost the same. Without
// the decoy, a fast 401 whispers "this username does not exist" while a slow
// one says "the password was wrong" — a timing oracle for account discovery.
// The miss path burns one PBKDF2 against this fixed decoy hash first, so
// both answers take the same road and the clock stays quiet.
const LOGIN_DECOY_HASH = 'pbkdf2$100000$BwcHBwcHBwcHBwcHBwcHBw$VJy1o5_S9FpIuUENFbU8mDDjJnsqT6Uism25BgMi_JY';

// v3.1.1: databases upgraded in place may not carry sessions.locked_at yet
// (migration 0013 / the heal pass add it). Rather than fail, the first lock
// or unlock attempt heals the table itself — the same self-repair spirit the
// health panel has had since issue #2. A duplicate-column error is silence.
async function ensureLockColumn(env: Env): Promise<void> {
  try {
    await env.DB.prepare('ALTER TABLE sessions ADD COLUMN locked_at INTEGER NOT NULL DEFAULT 0').run();
  } catch { /* column already lives there */ }
}

// current user
app.get('/me', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  // v3.1.1: the lock's state rides on every /me answer — boot and the
  // keepalive poll repaint the lock the moment the session row says so.
  const sessionLocked = !!u.locked;
  // the lock screen reads the chosen unlock method; guests never see the lock
  let lockMode = 'totp';
  if (u.role !== 'share') {
    lockMode = (await getSetting(c.env, 'lock_mode')) === 'password' ? 'password' : 'totp';
    // v3.1.1: a LOCKED session is answered with the bare minimum — who it
    // belongs to and what the lock asks for. unread counts and the newest
    // email line (sender, subject, time) stay behind the credential: a
    // locked tab must not leak mailbox facts through the one API it can
    // still reach.
    if (sessionLocked) {
      return c.json({ ok: true, user: u, unread: 0, lock_mode: lockMode, session_locked: true });
    }
    // v3.2.5 — the three counters and the newest-arrival probe are independent
    // reads: one Promise.all instead of four sequential round-trips on the
    // API every client polls. starred/noted join unread so the sidebar rail
    // can speak server truth instead of counting the loaded window.
    const lastMail = async () => {
      try {
        return await c.env.DB.prepare(
          `SELECT id, from_name, from_addr, subject, received_at FROM emails
           WHERE user_id = ? AND direction != 'out' ORDER BY received_at DESC LIMIT 1`
        ).bind(u.id).first();
      } catch {
        // a database the 0008 migration hasn't reached yet still answers
        try {
          return await c.env.DB.prepare(
            'SELECT id, from_name, from_addr, subject, received_at FROM emails WHERE user_id = ? ORDER BY received_at DESC LIMIT 1'
          ).bind(u.id).first();
        } catch { return null; /* never block /me */ }
      }
    };
    const [unread, starred, noted, last] = await Promise.all([
      scopedUnread(c, u.id, c.req.query('address_id') ?? ''),
      c.env.DB.prepare('SELECT COUNT(*) AS n FROM emails WHERE user_id = ? AND starred = 1').bind(u.id).first<{ n: number }>(),
      c.env.DB.prepare('SELECT COUNT(*) AS n FROM emails WHERE user_id = ? AND has_note = 1').bind(u.id).first<{ n: number }>(),
      lastMail() as Promise<{ id: string; from_name: string | null; from_addr: string; subject: string | null; received_at: number } | null>,
    ]);
    return c.json({ ok: true, user: u, unread: unread ?? 0, starred: starred?.n ?? 0, noted: noted?.n ?? 0, last_email: last ?? null, lock_mode: lockMode, session_locked: false });
  }
  // share guest: unread lives inside the shared mailboxes — and the badge
  // still speaks for the OPENED mailbox when the query scopes to one the
  // credential can actually see (v3.2.6). Incoming only, the same rule the
  // owner's badge follows: a legacy unread outgoing row never joins.
  const guestAddrIds = (u.share?.address_ids?.length ? u.share.address_ids : [u.share?.address_id ?? '']).filter(Boolean);
  const wanted = c.req.query('address_id') ?? '';
  const scopedGuest = wanted && guestAddrIds.includes(wanted) ? [wanted] : guestAddrIds;
  const guestAttempt = async (ids: string[]): Promise<number> => {
    if (!ids.length) return 0;
    const ph = ids.map(() => '?').join(',');
    try {
      const unread = await c.env.DB.prepare(
        `SELECT COUNT(*) AS n FROM emails WHERE address_id IN (${ph}) AND is_read = 0 AND direction != 'out'`
      ).bind(...ids).first<{ n: number }>();
      return unread?.n ?? 0;
    } catch {
      const unread = await c.env.DB.prepare(
        `SELECT COUNT(*) AS n FROM emails WHERE address_id IN (${ph}) AND is_read = 0`
      ).bind(...ids).first<{ n: number }>().catch(() => null);
      return unread?.n ?? 0;
    }
  };
  const guestUnread = await guestAttempt(scopedGuest);
  // suspension rides on /me too — a guest mid-session learns about it on its
  // very next boot without waiting for the list endpoint. The flag is already
  // computed per-request inside getUserFromToken: manual suspension by the
  // admin, or no mailbox assigned to the credential anymore.
  return c.json({ ok: true, user: u, unread: guestUnread, lock_mode: null, session_locked: false, suspended: !!u.share?.suspended });
});

// --------------------------------------------------------------------------
//  v3.1.1 — the padlock, as the server sees it. The client asks to lock and
//  the SESSION ROW carries the answer: locked_at = now(). From this moment
//  the worker itself refuses every data endpoint for this session (see the
//  lock gate in worker.ts) — the browser overlay is only the painting of a
//  state the server owns. The credential question comes on the way back in
//  (verify-unlock), exactly the mode the owner chose in Settings.
//  Per-session by design, like a phone: locking THIS browser never locks
//  the owner's other signed-in devices.
// --------------------------------------------------------------------------
app.post('/lock', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  if (u.role === 'share') return c.json({ ok: false, error: 'forbidden' }, 403);
  const token = tokenFrom(c);
  if (!token) return c.json({ ok: false, error: 'unauthorized' }, 401);
  await c.env.DB.prepare('UPDATE sessions SET locked_at = ? WHERE token = ? AND share_id IS NULL')
    .bind(now(), token).run()
    .catch(async () => {
      await ensureLockColumn(c.env);
      await c.env.DB.prepare('UPDATE sessions SET locked_at = ? WHERE token = ? AND share_id IS NULL').bind(now(), token).run();
    });
  return c.json({ ok: true, session_locked: true });
});

// step 1: password login → may ask for 2FA
// username may be omitted when the owner disabled username login in settings
app.post('/login', async (c) => {
  const ip = clientIp(c);
  if (!(await rateLimit(c.env, ip, 'login', 10))) return c.json({ ok: false, error: 'rate_limited' }, 429);

  const body = await c.req.json<{ username?: string; password?: string }>().catch(() => null);
  const username = (body?.username ?? '').trim();
  const password = body?.password ?? '';

  const withUsername = (await getSetting(c.env, 'login_username')) !== '0';
  const user = withUsername && username
    ? await c.env.DB.prepare('SELECT id, username, role, password_hash, totp_enabled FROM users WHERE username = ?')
        .bind(username).first<{ id: string; username: string; role: string; password_hash: string; totp_enabled: number }>()
    : await c.env.DB.prepare('SELECT id, username, role, password_hash, totp_enabled FROM users ORDER BY created_at LIMIT 1')
        .first<{ id: string; username: string; role: string; password_hash: string; totp_enabled: number }>();

  if (!user) await verifyPassword(c.env, password, LOGIN_DECOY_HASH);
  if (!user || !(await verifyPassword(c.env, password, user.password_hash))) {
    // not the owner — maybe a share guest. The same login form answers both:
    // the credential is looked up in share_links too, and a match opens the
    // shared mailboxes with exactly the permissions the admin handed out.
    // The lookup is defensive by design: a database whose share_links is
    // missing columns (old migration chain — issue #2) must degrade to an
    // honest "wrong username or password" (401), never to a 500.
    if (username) {
      let sh: { id: string; owner_id: string; username: string; password_hash: string; expires_at: number | null; revoked_at: number | null; max_devices: number | null; suspended_at: number | null; time_frozen: number | null; frozen_at: number | null } | null = null;
      try {
        sh = await c.env.DB.prepare(
          'SELECT id, owner_id, username, password_hash, expires_at, revoked_at, max_devices, suspended_at, time_frozen, frozen_at FROM share_links WHERE username = ?'
        ).bind(username).first() ?? null;
      } catch {
        sh = null; // share table missing or drifted — treat as "no share match"
      }
      if (sh && !sh.revoked_at && !shareExpired(sh) && (await verifyPassword(c.env, password, sh.password_hash))) {
        // v3.1.0: a legacy share hash (pre-300k iterations) quietly climbs to
        // the current strength — the guest never notices, the hash gets harder
        if (needsRehash(sh.password_hash, c.env)) {
          try { await c.env.DB.prepare('UPDATE share_links SET password_hash = ? WHERE id = ?')
            .bind(await hashPassword(c.env, password), sh.id).run(); } catch { /* never block the sign-in */ }
        }
        // the device cap is enforced at the door: too many live browsers for
        // this credential → the newest is refused, not the oldest kicked
        const maxDevices = Number(sh.max_devices ?? 0) || 0;
        if (maxDevices > 0) {
          const live = await c.env.DB.prepare(
            'SELECT COUNT(*) AS n FROM sessions WHERE share_id = ? AND expires_at > ?'
          ).bind(sh.id, now()).first<{ n: number }>();
          if ((live?.n ?? 0) >= maxDevices) {
            return c.json({ ok: false, error: 'device_limit', max_devices: maxDevices }, 403);
          }
        }
        await rateLimitClear(c.env, ip, 'login');
        const token = await createSession(c.env, sh.owner_id, c.req.header('User-Agent'), ip, sh.id);
        setSessionCookie(c, token);
        // the share context rides along on the login response itself — the
        // shell can paint the banner and the countdown without a /me round trip
        const full = await c.env.DB.prepare(
          'SELECT id, username, label, address_id, perms, expires_at, owner_id, max_devices, guest_note FROM share_links WHERE id = ?'
        ).bind(sh.id).first<{ id: string; username: string; label: string | null; address_id: string; perms: string; expires_at: number | null; owner_id: string; max_devices: number | null; guest_note: string | null }>();
        // the mailbox set: junction first, primary column as the fallback
        let addrIds: string[] = [];
        let addrs: string[] = [];
        const loginAddrPerms: Record<string, string[]> = {};
        try {
          const jn = await c.env.DB.prepare(
            `SELECT sa.address_id, sa.perms AS row_perms, a.address FROM share_addresses sa
               JOIN addresses a ON a.id = sa.address_id
              WHERE sa.share_id = ? ORDER BY a.created_at`
          ).bind(sh.id).all<{ address_id: string; row_perms: string | null; address: string }>();
          if (jn.results?.length) {
            addrIds = jn.results.map((x) => x.address_id);
            addrs = jn.results.map((x) => x.address);
            // 0017 — the login response carries the finer hand too: the shell
            // paints the guest's powers without a second round trip
            for (const r of jn.results) {
              if (r.row_perms) {
                const list = r.row_perms.split(',').map((p) => p.trim()).filter(Boolean);
                if (list.length) loginAddrPerms[r.address_id] = list;
              }
            }
          }
        } catch { /* pre-0010 database */ }
        if (!addrIds.length && full?.address_id) {
          const one = await c.env.DB.prepare('SELECT address FROM addresses WHERE id = ?').bind(full.address_id)
            .first<{ address: string }>().catch(() => null);
          if (one) { addrIds = [full.address_id]; addrs = [one.address]; }
        }
        const share = full ? {
          id: full.id, username: full.username, label: full.label,
          address_id: addrIds[0] ?? full.address_id, address: addrs[0] ?? '',
          address_ids: addrIds, addresses: addrs,
          owner_id: full.owner_id,
          perms: (full.perms ?? 'read').split(',').map((x) => x.trim()).filter(Boolean),
          addr_perms: loginAddrPerms,
          max_devices: Number(full.max_devices ?? 0) || 0,
          note: full.guest_note ?? null,
          expires_at: full.expires_at,
          suspended: shareSuspended(sh, addrIds),
          time_frozen: !!(sh.time_frozen && sh.frozen_at),
          frozen_at: sh.time_frozen && sh.frozen_at ? Number(sh.frozen_at) : null,
        } : undefined;
        // a suspended share (manual, or no mailbox assigned anymore) freezes
        // at the door: the guest signs in and the frozen page answers — never
        // a broken empty inbox. Assigning mailboxes again (تنظیم مجدد) melts
        // the ice on the guest's next request.
        const suspended = !!share?.suspended;
        return c.json({ ok: true, user: { id: sh.id, username: sh.username, role: 'share', display_name: full?.label ?? sh.username, totp_enabled: 0, share }, suspended });
      }
    }
    return c.json({ ok: false, error: 'invalid_credentials' }, 401);
  }

  await rateLimitClear(c.env, ip, 'login');

  // v3.1.0: a hash stored under the old 100k floor silently upgrades to the
  // current PBKDF2 strength the moment its owner signs in — every login
  // leaves the stored hash at least as strong as the policy demands
  if (needsRehash(user.password_hash, c.env)) {
    try { await c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .bind(await hashPassword(c.env, password), user.id).run(); } catch { /* never block the sign-in */ }
  }

  const userOut = () => ({ id: user.id, username: user.username, role: user.role, totp_enabled: user.totp_enabled ? 1 : 0 });

  if (user.totp_enabled) {
    // configurable grace: right after a verified sign-in, re-entering the
    // password within N minutes does not ask for the code again. 0 (default)
    // always asks. The moment of the last verified code lives in settings.
    const graceMin = parseInt((await getSetting(c.env, 'totp_grace_min')) ?? '0', 10) || 0;
    if (graceMin > 0) {
      const last = parseInt((await getSetting(c.env, `totp_last:${user.id}`)) ?? '0', 10);
      if (last && now() - last < graceMin * 60_000) {
        await c.env.DB.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(now(), user.id).run();
        const token = await createSession(c.env, user.id, c.req.header('User-Agent'), ip);
        setSessionCookie(c, token);
        return c.json({ ok: true, user: { id: user.id, username: user.username, role: user.role, totp_enabled: 1 }, totp_skipped: true });
      }
    }
    // short-lived pending token so the client can complete the 2FA step
    const pending = randomToken(24);
    await setSetting(c.env, `pending2fa:${pending}`, `${user.id}.${now() + 5 * 60_000}`);
    return c.json({ ok: true, totp_required: true, pending });
  }

  await c.env.DB.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(now(), user.id).run();
  const token = await createSession(c.env, user.id, c.req.header('User-Agent'), ip);
  setSessionCookie(c, token);
  return c.json({ ok: true, user: userOut() });
});

// step 2: complete login with TOTP
app.post('/login/totp', async (c) => {
  const ip = clientIp(c);
  if (!(await rateLimit(c.env, ip, 'totp', 10))) return c.json({ ok: false, error: 'rate_limited' }, 429);

  const body = await c.req.json<{ pending?: string; code?: string }>().catch(() => null);
  const pending = body?.pending ?? '';
  const code = (body?.code ?? '').trim();
  if (!pending || !/^\d{6,8}$/.test(code)) return c.json({ ok: false, error: 'invalid_request' }, 400);

  const val = await getSetting(c.env, `pending2fa:${pending}`);
  if (!val) return c.json({ ok: false, error: 'pending_expired' }, 401);
  const [userId, expStr] = val.split('.');
  if (Number(expStr) < now()) {
    await c.env.DB.prepare("DELETE FROM settings WHERE key = ?").bind(`pending2fa:${pending}`).run();
    return c.json({ ok: false, error: 'pending_expired' }, 401);
  }

  const user = await c.env.DB.prepare('SELECT id, username, role, totp_enabled, totp_secret FROM users WHERE id = ?')
    .bind(userId).first<{ id: string; username: string; role: string; totp_enabled: number; totp_secret: string }>();
  if (!user || !user.totp_secret) return c.json({ ok: false, error: 'invalid_request' }, 400);

  const secret = await openText(c.env, user.totp_secret);
  // v3.1.3: the replay wall — a spent step can never complete a login again
  if (!(await verifyTotpStep(c.env, user.id, 'login', secret, code))) return c.json({ ok: false, error: 'invalid_code' }, 401);

  await c.env.DB.prepare("DELETE FROM settings WHERE key = ?").bind(`pending2fa:${pending}`).run();
  await c.env.DB.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(now(), user.id).run();
  // the verified-code moment feeds the re-ask timer (totp_grace_min)
  await setSetting(c.env, `totp_last:${user.id}`, String(now()));
  const token = await createSession(c.env, user.id, c.req.header('User-Agent'), ip);
  setSessionCookie(c, token);
  return c.json({ ok: true, user: { id: user.id, username: user.username, role: user.role, totp_enabled: 1 } });
});

app.post('/logout', async (c) => {
  await destroySession(c.env, tokenFrom(c));
  clearSessionCookie(c);
  return c.json({ ok: true });
});

// change password (the owner only — a guest never touches the panel password).
// v3.1.0: rate limited like a login, and every OTHER session dies with it —
// a stolen browser that was not the one making the change is locked out the
// moment the password moves.
app.post('/password', requireOwner, async (c) => {
  const ip = clientIp(c);
  if (!(await rateLimit(c.env, ip, 'pwchange', 10))) return c.json({ ok: false, error: 'rate_limited' }, 429);
  const u = c.get('user') as SessionUser;
  const body = await c.req.json<{ current?: string; next?: string }>().catch(() => null);
  const row = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(u.id).first<{ password_hash: string }>();
  if (!row || !(await verifyPassword(c.env, body?.current ?? '', row.password_hash))) {
    return c.json({ ok: false, error: 'invalid_credentials' }, 401);
  }
  if (!passwordStrong(body?.next ?? '')) return c.json({ ok: false, error: 'weak_password' }, 400);
  await c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .bind(await hashPassword(c.env, body!.next!), u.id).run();
  const cur = tokenFrom(c);
  if (cur) {
    await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').bind(u.id, cur).run();
  }
  await rateLimitClear(c.env, ip, 'pwchange');
  return c.json({ ok: true });
});

// --------------------------------------------------------------------------
//  Lock screen — verify the unlock credential WITHOUT creating a session or
//  changing anything. The owner pressed the padlock at the top; the answer
//  is either the second factor (default) or the panel password (the mode
//  chosen in Settings → Security). A verified TOTP code also feeds the
//  re-ask timer, exactly like a sign-in code would.
// --------------------------------------------------------------------------
app.post('/verify-unlock', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  if (u.role === 'share') return c.json({ ok: false, error: 'forbidden' }, 403);
  const ip = clientIp(c);
  if (!(await rateLimit(c.env, ip, 'unlock', 10))) return c.json({ ok: false, error: 'rate_limited' }, 429);

  const body = await c.req.json<{ mode?: string; code?: string; password?: string }>().catch(() => null);
  const mode = body?.mode === 'password' ? 'password' : 'totp';

  if (mode === 'password') {
    const row = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(u.id).first<{ password_hash: string }>();
    if (!row || !(await verifyPassword(c.env, body?.password ?? '', row.password_hash))) {
      return c.json({ ok: false, error: 'invalid_credentials' }, 401);
    }
    await rateLimitClear(c.env, ip, 'unlock');
    // v3.1.1: the credential opened the lock ON THE SERVER — the session
    // row is open again, and every data endpoint answers from here on.
    try {
      await c.env.DB.prepare('UPDATE sessions SET locked_at = 0 WHERE token = ? AND share_id IS NULL')
        .bind(tokenFrom(c) ?? '').run();
    } catch {
      await ensureLockColumn(c.env);
      await c.env.DB.prepare('UPDATE sessions SET locked_at = 0 WHERE token = ? AND share_id IS NULL')
        .bind(tokenFrom(c) ?? '').run();
    }
    return c.json({ ok: true, session_locked: false });
  }

  const code = (body?.code ?? '').trim();
  if (!/^\d{6,8}$/.test(code)) return c.json({ ok: false, error: 'invalid_code' }, 401);
  const row = await c.env.DB.prepare('SELECT totp_secret FROM users WHERE id = ?').bind(u.id).first<{ totp_secret: string | null }>();
  if (!row?.totp_secret) return c.json({ ok: false, error: 'totp_not_enabled' }, 409);
  const secret = await openText(c.env, row.totp_secret);
  // v3.1.3: the replay wall — an intercepted unlock code dies after first use
  if (!(await verifyTotpStep(c.env, u.id, 'unlock', secret, code))) return c.json({ ok: false, error: 'invalid_code' }, 401);
  await rateLimitClear(c.env, ip, 'unlock');
  // a verified unlock counts as a verified moment for the grace timer
  await setSetting(c.env, `totp_last:${u.id}`, String(now()));
  // v3.1.1: same as the password mode — the server opens the session row
  try {
    await c.env.DB.prepare('UPDATE sessions SET locked_at = 0 WHERE token = ? AND share_id IS NULL')
      .bind(tokenFrom(c) ?? '').run();
  } catch {
    await ensureLockColumn(c.env);
    await c.env.DB.prepare('UPDATE sessions SET locked_at = 0 WHERE token = ? AND share_id IS NULL')
      .bind(tokenFrom(c) ?? '').run();
  }
  return c.json({ ok: true, session_locked: false });
});

// ---------- account login-2FA management ----------

// start enabling: returns secret + otpauth uri (not saved until verified)
app.post('/totp/start', requireOwner, async (c) => {
  const u = c.get('user') as SessionUser;
  if (u.totp_enabled) return c.json({ ok: false, error: 'totp_enabled' }, 409);
  const secret = randomSecret();
  const uri = buildOtpauthUri({ secret, issuer: 'Cmail', name: u.username, algo: 'SHA1', digits: 6, period: 30 });
  return c.json({ ok: true, secret, uri });
});

// confirm enabling with a code
app.post('/totp/enable', requireOwner, async (c) => {
  // v3.1.3: every door gets a meter — the confirm step included, so even a
  // hijacked session cannot hammer the 6-digit space to force a wrong secret in
  const ip = clientIp(c);
  if (!(await rateLimit(c.env, ip, 'totpenable', 10))) return c.json({ ok: false, error: 'rate_limited' }, 429);
  const u = c.get('user') as SessionUser;
  const body = await c.req.json<{ secret?: string; code?: string }>().catch(() => null);
  const secret = (body?.secret ?? '').trim();
  const code = (body?.code ?? '').trim();
  if (!secret || !/^\d{6,8}$/.test(code)) return c.json({ ok: false, error: 'invalid_request' }, 400);
  if (!(await verifyTotp(secret, code))) return c.json({ ok: false, error: 'invalid_code' }, 401);
  const sealed = await sealText(c.env, secret);
  await c.env.DB.prepare('UPDATE users SET totp_enabled = 1, totp_secret = ? WHERE id = ?').bind(sealed, u.id).run();
  await rateLimitClear(c.env, ip, 'totpenable');
  // v3.1.3: a fresh secret starts with clean doors — replay bookkeeping from
  // any previous enrollment belongs to a secret that no longer exists
  await c.env.DB.prepare("DELETE FROM settings WHERE key LIKE ?").bind(`totp_step:${u.id}:%`).run();
  // enabling counts as a verified moment — the grace window starts now
  await setSetting(c.env, `totp_last:${u.id}`, String(now()));
  return c.json({ ok: true });
});

// QR svg for a not-yet-saved secret (account 2FA enrollment)
app.post('/totp/qr', requireOwner, async (c) => {
  const body = await c.req.json<{ secret?: string; name?: string }>().catch(() => null);
  const secret = (body?.secret ?? '').trim();
  if (!secret) return c.json({ ok: false, error: 'invalid_request' }, 400);
  const u = c.get('user') as SessionUser;
  const uri = buildOtpauthUri({ secret, issuer: 'Cmail', name: body?.name ?? u.username, algo: 'SHA1', digits: 6, period: 30 });
  const svg = renderSVG(uri, { border: 1 });
  return c.body(svg, 200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' });
});

app.post('/totp/disable', requireOwner, async (c) => {
  const ip = clientIp(c);
  if (!(await rateLimit(c.env, ip, 'totpdisable', 10))) return c.json({ ok: false, error: 'rate_limited' }, 429);
  const u = c.get('user') as SessionUser;
  const body = await c.req.json<{ code?: string; current?: string }>().catch(() => null);
  // v3.1.0: turning 2FA OFF demands the account password as well — a session
  // alone (a stolen browser, a borrowed laptop) can no longer silently strip
  // the second factor away
  const row = await c.env.DB.prepare('SELECT password_hash, totp_secret FROM users WHERE id = ?').bind(u.id)
    .first<{ password_hash: string; totp_secret: string | null }>();
  if (!row || !(await verifyPassword(c.env, body?.current ?? '', row.password_hash))) {
    return c.json({ ok: false, error: 'invalid_credentials' }, 401);
  }
  if (row.totp_secret) {
    const secret = await openText(c.env, row.totp_secret);
    // v3.1.3: the replay wall guards the last door too — a used code is dead
    if (!(await verifyTotpStep(c.env, u.id, 'disable', secret, (body?.code ?? '').trim()))) return c.json({ ok: false, error: 'invalid_code' }, 401);
  }
  await c.env.DB.prepare('UPDATE users SET totp_enabled = 0, totp_secret = NULL WHERE id = ?').bind(u.id).run();
  await rateLimitClear(c.env, ip, 'totpdisable');
  return c.json({ ok: true });
});

// pending2fa cleanup helper is handled by cron via settings scan
export default app;
