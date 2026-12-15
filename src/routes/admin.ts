// Cmail — admin: overview, users, settings, deep health report
import { Hono } from 'hono';
import type { Env, AppEnv, SessionUser } from '../util';
import { uid, now, clean, getSettings, setSetting, hashPassword, passwordStrong, sealText, RE_LOCAL_PART, randomLocalPart, appVersion } from '../util';
import { requireAdmin, tokenFrom, clientIp, rateLimit } from '../auth';
import { testProvider, getIdentities, identUsable, checkIdentity, domainOf, type SendingIdentity } from '../emailout';
import { runCleanupTracked } from '../emailin';
import { TABLES, EXPECTED } from '../tables';
import { SCHEMA } from '../generated/schema';
import { usage, report as storageReport } from '../storage';
import { listEvents, countUnseenEvents, countEventsSince, markEventsSeen, deleteEvent, clearEvents } from '../events';

const app = new Hono<AppEnv>();

app.get('/overview', requireAdmin, async (c) => {
  const [users, addresses, emails, temp, domains, notes, totp] = await Promise.all([
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM addresses').first<{ n: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM emails').first<{ n: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS n FROM addresses WHERE kind='temp'").first<{ n: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM domains WHERE active=1').first<{ n: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM email_notes').first<{ n: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM totp_entries').first<{ n: number }>(),
  ]);
  // v3.2.3 — the overview's "storage used" tile now reads the SAME honest
  // metric the fuel gauge does: bytes actually stored in D1 (bodies + stored
  // attachment payloads), not the raw wire size of letters. A refused 30 MB
  // FLAC never touched the disk — summing its nominal size made the tile
  // claim 31.9 MB while the card said 1.7 MB. One truth, two places.
  const used = await usage(c.env);
  return c.json({
    ok: true,
    overview: {
      users: users?.n ?? 0, addresses: addresses?.n ?? 0, emails: emails?.n ?? 0,
      temp_addresses: temp?.n ?? 0, storage_bytes: used.used_bytes,
      domains: domains?.n ?? 0, notes: notes?.n ?? 0, totp_entries: totp?.n ?? 0,
    },
  });
});

app.get('/users', requireAdmin, async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.role, u.display_name, u.created_at, u.last_login_at, u.totp_enabled,
       (SELECT COUNT(*) FROM addresses a WHERE a.user_id = u.id) AS addresses,
       (SELECT COUNT(*) FROM emails e WHERE e.user_id = u.id) AS emails
     FROM users u ORDER BY u.created_at`
  ).all();
  return c.json({ ok: true, users: results ?? [] });
});

app.patch('/users/:id', requireAdmin, async (c) => {
  const me = c.get('user') as { id: string };
  const id = c.req.param('id');
  const body = await c.req.json<{ role?: string; password?: string; display_name?: string }>().catch(() => null);
  const row = await c.env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(id).first();
  if (!row) return c.json({ ok: false, error: 'not_found' }, 404);
  // v3.1.0: nobody edits their own role — a demoted self (or a promoted
  // accident) is how panels lose their only admin
  if (body?.role !== undefined && id === me.id) return c.json({ ok: false, error: 'cannot_change_own_role' }, 400);
  if (body?.role && ['admin', 'user'].includes(body.role)) {
    await c.env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(body.role, id).run();
  }
  if (body?.password) {
    if (!passwordStrong(body.password)) return c.json({ ok: false, error: 'weak_password' }, 400);
    await c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(c.env, body.password), id).run();
    await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id).run();
  }
  if (body?.display_name !== undefined) await c.env.DB.prepare('UPDATE users SET display_name = ? WHERE id = ?').bind(clean(body.display_name, 60) || null, id).run();
  return c.json({ ok: true });
});

app.delete('/users/:id', requireAdmin, async (c) => {
  const me = c.get('user') as { id: string };
  const id = c.req.param('id');
  if (id === me.id) return c.json({ ok: false, error: 'cannot_delete_self' }, 400);
  const admins = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role='admin'").first<{ n: number }>();
  const target = await c.env.DB.prepare("SELECT role FROM users WHERE id = ?").bind(id).first<{ role: string }>();
  if (target?.role === 'admin' && (admins?.n ?? 0) <= 1) return c.json({ ok: false, error: 'last_admin' }, 400);
  await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

app.get('/settings', requireAdmin, async (c) => {
  const s = await getSettings(c.env, [
    'app_name', 'login_username', 'temp_ttl_default', 'max_addresses', 'session_days',
    'sending_provider', 'sending_api_key', 'sending_from_email', 'sending_from_name', 'retention_days',
    'totp_grace_min', 'lock_mode', 'print_logo',
  ]);
  // v3.3.2 — the sending identities leave the vault with their keys sealed:
  // the panel gets provider, sender email, name and whether a key exists,
  // never the key itself.
  const idents = await getIdentities(c.env).catch(() => [] as SendingIdentity[]);
  return c.json({
    ok: true,
    settings: {
      app_name: s.app_name || 'Cmail',
      login_username: (s.login_username ?? '1') !== '0',
      temp_ttl_default: parseInt(s.temp_ttl_default ?? '24', 10) || 24,
      max_addresses: parseInt(s.max_addresses ?? '50', 10) || 50,
      session_days: parseInt(s.session_days ?? '30', 10) || 30,
      sending_provider: s.sending_provider || 'none',
      sending_api_key_set: !!s.sending_api_key,
      sending_from_email: s.sending_from_email || '',
      sending_from_name: s.sending_from_name || 'Cmail',
      sending_identities: idents.map((i) => ({
        id: i.id, provider: i.provider, from_email: i.from_email, from_name: i.from_name, key_set: !!i.api_key,
      })),
      retention_days: parseInt(s.retention_days ?? '0', 10) || 0,
      totp_grace_min: parseInt(s.totp_grace_min ?? '0', 10) || 0,
      lock_mode: s.lock_mode === 'password' ? 'password' : 'totp',
      // v3.2.0 — the letterhead mark rides the printed letter and the stamp
      print_logo_set: !!s.print_logo,
      print_logo: s.print_logo || null,
    },
  });
});

app.put('/settings', requireAdmin, async (c) => {
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body) return c.json({ ok: false, error: 'bad_request' }, 400);

  if (body.app_name !== undefined) await setSetting(c.env, 'app_name', clean(String(body.app_name), 40) || 'Cmail');
  if (body.login_username !== undefined) await setSetting(c.env, 'login_username', body.login_username ? '1' : '0');
  if (body.temp_ttl_default !== undefined) await setSetting(c.env, 'temp_ttl_default', String(Math.min(8760, Math.max(1, parseInt(String(body.temp_ttl_default), 10) || 24))));
  if (body.max_addresses !== undefined) await setSetting(c.env, 'max_addresses', String(Math.min(1000, Math.max(1, parseInt(String(body.max_addresses), 10) || 50))));
  if (body.session_days !== undefined) await setSetting(c.env, 'session_days', String(Math.min(365, Math.max(1, parseInt(String(body.session_days), 10) || 30))));
  if (body.retention_days !== undefined) await setSetting(c.env, 'retention_days', String(Math.min(3650, Math.max(0, parseInt(String(body.retention_days), 10) || 0))));
  // re-ask timer for the second factor: minutes after the last verified code
  // during which a fresh password sign-in skips the TOTP step (0 = always ask)
  if (body.totp_grace_min !== undefined) await setSetting(c.env, 'totp_grace_min', String(Math.min(1440, Math.max(0, parseInt(String(body.totp_grace_min), 10) || 0))));
  // the padlock at the top: what it asks for when the owner presses it —
  // the second factor (default, needs 2FA on) or the panel password (works
  // with 2FA off, so the padlock can live on the toolbar either way)
  if (body.lock_mode !== undefined) {
    await setSetting(c.env, 'lock_mode', body.lock_mode === 'password' ? 'password' : 'totp');
  }

  if (body.sending_provider !== undefined) {
    const provider = String(body.sending_provider);
    if (['none', 'brevo', 'resend'].includes(provider)) await setSetting(c.env, 'sending_provider', provider);
  }
  if (body.sending_api_key) {
    // v3.1.0: the provider key is sealed (AES-GCM, the TOTP vault's cipher)
    // before it touches D1 — at rest it is ciphertext, never the raw secret.
    // Idempotent: an already-sealed value is stored as-is.
    const key = clean(String(body.sending_api_key), 400);
    await setSetting(c.env, 'sending_api_key', key.startsWith('v1.') ? key : await sealText(c.env, key));
  }
  if (body.sending_from_email !== undefined) await setSetting(c.env, 'sending_from_email', clean(String(body.sending_from_email), 120));
  if (body.sending_from_name !== undefined) await setSetting(c.env, 'sending_from_name', clean(String(body.sending_from_name), 60) || 'Cmail');

  // v3.3.2 — the sending identities: many providers, many sender emails,
  // one domain each. The keys ride sealed inside the rows themselves (each
  // api_key is an AES-GCM 'v1.…' string, exactly like the old single key).
  // Rows without a fresh key keep their stored one; a row nobody gave a key
  // to stays in the list (so the panel can say "this one has no key") but
  // never carries mail.
  if (body.sending_identities !== undefined) {
    const list = Array.isArray(body.sending_identities) ? body.sending_identities.slice(0, 10) : [];
    const prev = await getIdentities(c.env);
    const out: SendingIdentity[] = [];
    for (const it of list) {
      const x = (it ?? {}) as Record<string, unknown>;
      const provider = x.provider === 'resend' ? 'resend' : x.provider === 'brevo' ? 'brevo' : '';
      const fromEmail = clean(String(x.from_email ?? ''), 120).toLowerCase();
      if (!provider || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) continue; // an empty or malformed row is dropped
      const fromName = clean(String(x.from_name ?? ''), 60) || 'Cmail';
      let apiKey = '';
      if (typeof x.api_key === 'string' && x.api_key.trim()) {
        const k = clean(x.api_key.trim(), 400);
        apiKey = k.startsWith('v1.') ? k : await sealText(c.env, k);
      } else {
        // keep the stored key: match by id first, then by the same sender email
        const found = prev.find((p) => p.id === String(x.id ?? '')) ?? prev.find((p) => p.from_email === fromEmail);
        apiKey = found?.api_key ?? '';
      }
      const id = clean(String(x.id ?? ''), 40) || `ident_${out.length + 1}`;
      out.push({ id, provider, api_key: apiKey, from_email: fromEmail, from_name: fromName });
    }
    await setSetting(c.env, 'sending_identities', JSON.stringify(out));
    // the legacy four settings mirror the first identity — the setup wizard,
    // the status page and the health panel keep answering the same truth.
    const first = out.find(identUsable) ?? out[0];
    if (first) {
      await setSetting(c.env, 'sending_provider', first.provider);
      await setSetting(c.env, 'sending_from_email', first.from_email);
      await setSetting(c.env, 'sending_from_name', first.from_name);
      if (first.api_key) await setSetting(c.env, 'sending_api_key', first.api_key);
    } else {
      await setSetting(c.env, 'sending_provider', 'none');
    }
  } else if (body.sending_provider !== undefined || body.sending_api_key !== undefined || body.sending_from_email !== undefined) {
    // a legacy write with no identity list (the setup wizard, old clients):
    // fold the four settings into the identity store so the composer's
    // domain gate and the settings panel see the same sender.
    const cfg = await getSettings(c.env, ['sending_provider', 'sending_api_key', 'sending_from_email', 'sending_from_name']);
    const provider = cfg.sending_provider ?? 'none';
    if ((provider === 'brevo' || provider === 'resend') && cfg.sending_api_key && cfg.sending_from_email) {
      const cur = await getIdentities(c.env);
      const fromEmail = cfg.sending_from_email.trim().toLowerCase();
      // a NEW row gets its OWN id — reusing an existing row's id would let
      // the wizard write swallow that identity instead of joining it; only
      // the legacy-derived row (or an empty list) may inherit its id
      const row: SendingIdentity = {
        id: cur.find((x2) => x2.from_email === fromEmail)?.id
          ?? (cur.length === 0 ? 'ident_1' : cur[0]?.id === 'ident_legacy' ? 'ident_legacy' : `ident_w${Date.now().toString(36).slice(-6)}`),
        provider, api_key: cfg.sending_api_key, from_email: fromEmail,
        from_name: cfg.sending_from_name || 'Cmail',
      };
      const rest = cur.filter((x2) => x2.id !== row.id && x2.from_email !== row.from_email);
      await setSetting(c.env, 'sending_identities', JSON.stringify([row, ...rest]));
    }
  }

  // v3.2.0 — the letterhead mark for the print studio: a data-URL image
  // (PNG/JPG) that replaces the Cmail mark on the stamp and the paper.
  // Budget: ~400 KB of base64 — enough for a crisp mark, far under any row
  // limit. `null` (not undefined) removes it.
  if (body.print_logo !== undefined) {
    const v = body.print_logo;
    if (v === null || v === '') {
      await setSetting(c.env, 'print_logo', '');
    } else if (typeof v === 'string' && /^data:image\/(png|jpe?g|webp|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/.test(v) && v.length <= 550_000) {
      await setSetting(c.env, 'print_logo', v);
    }
  }

  return c.json({ ok: true });
});

app.post('/test-send', requireAdmin, async (c) => {
  // v3.1.2 — a live outbound trigger deserves the same brake as /send:
  // 10 probes / 10 min / IP keeps it a diagnostic, not a mail cannon.
  if (!(await rateLimit(c.env, clientIp(c), 'test-send', 10))) return c.json({ ok: false, error: 'rate_limited' }, 429);
  const body = await c.req.json<{ to?: string; identity_id?: string }>().catch(() => null);
  const to = clean(body?.to, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return c.json({ ok: false, error: 'invalid_email' }, 400);
  // v3.3.2 — the letter rides the chosen identity (the panel's picker);
  // the first usable one answers when no choice was made.
  const idents = (await getIdentities(c.env)).filter(identUsable);
  const ident = idents.find((i) => i.id === body?.identity_id) ?? idents[0] ?? null;
  const res = await testProvider(c.env, to, ident);
  if (!res.ok) return c.json({ ok: false, error: res.error }, 502);
  return c.json({ ok: true });
});

// v3.3.2 — the API check: the provider is asked, plainly, whether the key
// opens the account and whether the sender email / its domain is registered
// there. No letter is sent. A freshly typed key may be checked BEFORE it is
// saved — the user sees the truth before committing anything.
app.post('/send-check', requireAdmin, async (c) => {
  if (!(await rateLimit(c.env, clientIp(c), 'test-send', 10))) return c.json({ ok: false, error: 'rate_limited' }, 429);
  const body = await c.req.json<{ identity_id?: string; provider?: string; from_email?: string; api_key?: string }>().catch(() => null);
  const idents = await getIdentities(c.env);
  let ident = idents.find((i) => i.id === body?.identity_id) ?? null;
  if (!ident) {
    const provider = body?.provider === 'resend' ? 'resend' : 'brevo';
    const fromEmail = clean(String(body?.from_email ?? ''), 120).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) return c.json({ ok: false, error: 'invalid_email' }, 400);
    const known = idents.find((i) => i.from_email === fromEmail);
    ident = known ?? { id: 'ident_check', provider, api_key: '', from_email: fromEmail, from_name: 'Cmail' };
  }
  const check = await checkIdentity(c.env, ident, body?.api_key && String(body.api_key).trim() ? String(body.api_key).trim() : undefined);
  return c.json({ ok: true, check });
});

// maintenance: purge everything older than retention now
app.post('/cleanup', requireAdmin, async (c) => {
  const { scheduledCleanup } = await import('../emailin');
  await scheduledCleanup(c.env);
  return c.json({ ok: true });
});

// --------------------------------------------------------------------------
//  Devices & sessions — the admin's remote kill switch. Every signed-in
//  device is listed with its browser/platform/IP, the current one is marked,
//  and any of them (or all the others at once) can be forced offline:
//  the session row is deleted, so its very next request answers 401.
// --------------------------------------------------------------------------
app.get('/sessions', requireAdmin, async (c) => {
  const cur = tokenFrom(c);
  const { results } = await c.env.DB.prepare(
    `SELECT s.token, s.user_id, s.created_at, s.expires_at, s.ua, s.ip, s.share_id, u.username, sl.username AS share_username
       FROM sessions s JOIN users u ON u.id = s.user_id
       LEFT JOIN share_links sl ON sl.id = s.share_id
      WHERE s.expires_at > ? ORDER BY s.created_at DESC LIMIT 100`
  ).bind(now()).all<{ token: string; user_id: string; created_at: number; expires_at: number; ua: string; ip: string; share_id: string | null; username: string; share_username: string | null }>();
  // the raw token never leaves the worker — each row carries a short
  // fingerprint instead, and the current browser is flagged exactly
  const rows = (results ?? []).map((r) => ({
    fingerprint: (r.token.slice(0, 6) + '…'),
    user_id: r.user_id, username: r.share_username ? `${r.username} ⇐ ${r.share_username}` : r.username,
    share: !!r.share_id,
    created_at: r.created_at, expires_at: r.expires_at, ua: r.ua, ip: r.ip,
    current: !!cur && r.token === cur,
  }));
  return c.json({ ok: true, sessions: rows });
});

app.post('/sessions/revoke', requireAdmin, async (c) => {
  const body = await c.req.json<{ created_at?: number; ip?: string; ua?: string; user_id?: string }>().catch(() => null);
  if (typeof body?.created_at !== 'number' || !body?.ip) return c.json({ ok: false, error: 'bad_request' }, 400);
  // sessions are identified by (created_at, ip) — a millisecond-precise login
  // moment from one IP; the raw token never travels through the API.
  // v3.2.5 — the row's user_id rides along when the caller has it (the
  // devices card always does): a (created_at, ip) collision across two
  // users can then never delete the wrong row.
  const withUser = typeof body.user_id === 'string' && body.user_id
    ? ' AND user_id = ?' : '';
  const r = await c.env.DB.prepare(`DELETE FROM sessions WHERE created_at = ? AND ip = ?${withUser}`)
    .bind(body.created_at, body.ip, ...(withUser ? [body.user_id] : [])).run();
  return c.json({ ok: true, removed: r.meta?.changes ?? 0 });
});

app.post('/sessions/revoke-others', requireAdmin, async (c) => {
  const cur = tokenFrom(c);
  if (!cur) return c.json({ ok: false, error: 'bad_request' }, 400);
  // every session of this account except the browser holding the panel dies
  const r = await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?')
    .bind((c.get('user') as SessionUser).id, cur).run();
  return c.json({ ok: true, removed: r.meta?.changes ?? 0 });
});

// --------------------------------------------------------------------------
//  Deep health report — the single source the Health tab and the top-of-page
//  alert banners both read. Every check maps to a fix the UI can offer:
//  missing tables get a build button, old columns get a repair button, a
//  silent cron or a stalled mail flow gets named in plain language.
// --------------------------------------------------------------------------
type Issue = { code: string; severity: 'err' | 'warn'; detail?: string };

app.get('/health', requireAdmin, async (c) => {
  const env = c.env;
  const t0 = Date.now();
  const issues: Issue[] = [];

  // ---- 1) D1 binding + connectivity ----
  const db_binding = !!env.DB;
  let connected = false;
  let latency_ms: number | null = null;
  if (env.DB) {
    try {
      await env.DB.prepare('SELECT 1').first();
      connected = true;
      latency_ms = Date.now() - t0;
    } catch { connected = false; }
  }
  if (!db_binding) issues.push({ code: 'db_binding', severity: 'err' });
  else if (!connected) issues.push({ code: 'db_down', severity: 'err' });

  // ---- 2) tables + expected columns ----
  type TableRow = { name: string; exists: boolean; rows: number | null; missing_cols: string[] };
  const tables: TableRow[] = [];
  const extras: string[] = [];
  let missingTables = 0;
  let missingCols = 0;
  if (connected) {
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    ).all<{ name: string }>();
    const existing = new Set((results ?? []).map((r) => r.name));
    // every table answers in parallel — the report arrives in the time of
    // its slowest single query, not the sum of all of them
    const probed = await Promise.all(TABLES.map(async (t) => {
      const exists = existing.has(t.name);
      let rows: number | null = null;
      let missing_cols: string[] = [];
      if (exists) {
        const [cnt, cols] = await Promise.all([
          env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t.name}`).first<{ n: number }>().catch(() => null),
          env.DB.prepare(`PRAGMA table_info(${t.name})`).all<{ name: string }>().catch(() => ({ results: [] as { name: string }[] })),
        ]);
        rows = cnt?.n ?? null;
        const have = new Set((cols.results ?? []).map((r) => r.name));
        missing_cols = t.columns.filter((col) => !have.has(col));
      }
      return { name: t.name, exists, rows, missing_cols } as TableRow;
    }));
    for (const r of probed) {
      tables.push(r);
      if (!r.exists) missingTables++;
      missingCols += r.missing_cols.length;
    }
    for (const n of existing) if (!EXPECTED.has(n)) extras.push(n);
  }
  if (missingTables > 0) issues.push({ code: 'tables_missing', severity: 'err', detail: String(missingTables) });
  if (missingCols > 0) issues.push({ code: 'schema_outdated', severity: 'err', detail: String(missingCols) });

  // ---- 3) background cleanup (cron) heartbeat ----
  let cron_last: number | null = null;
  let install_age_h: number | null = null;
  let cron_last_ok: boolean | null = null;
  let cron_last_ms: number | null = null;
  let cron_log: { t: number; ok: number; ms: number }[] = [];
  try {
    const s = await getSettings(env, ['last_cron_run', 'cron_last_ok', 'cron_last_ms', 'cron_log']);
    cron_last = s.last_cron_run ? parseInt(s.last_cron_run, 10) : null;
    // v3.3.0 — the tracked outcome rides with the heartbeat: the settings'
    // cron card names success or failure, the duration and the recent runs
    cron_last_ok = s.cron_last_ok === '1' ? true : s.cron_last_ok === '0' ? false : null;
    cron_last_ms = s.cron_last_ms ? parseInt(s.cron_last_ms, 10) || null : null;
    try { const p = JSON.parse(s.cron_log ?? '[]'); if (Array.isArray(p)) cron_log = p; } catch { /* a broken line draws as an empty log */ }
    const first = await env.DB.prepare('SELECT MIN(created_at) AS t FROM users').first<{ t: number | null }>();
    if (first?.t) install_age_h = (now() - first.t) / 3600_000;
  } catch { /* tables may not exist yet */ }
  const cron_age_h = cron_last ? (now() - cron_last) / 3600_000 : null;
  const cron_dead = tables_ok() && install_age_h !== null && install_age_h > 26
    && (cron_last === null || cron_age_h === null || cron_age_h > 26);
  if (cron_dead) issues.push({ code: 'cron_dead', severity: 'warn' });

  // ---- 3b) expired share credentials the cron has not reached yet ----
  // the hourly cleanup deletes expired shares + their sessions; when the cron
  // is missing or has not fired, the leftovers must be named for the admin.
  // A share with a FROZEN countdown is not expired — its clock stands at
  // frozen_at while suspended (0011).
  let expired_shares = 0;
  if (connected) {
    try {
      const r = await env.DB.prepare(
        `SELECT COUNT(*) AS n FROM share_links
          WHERE expires_at IS NOT NULL AND (
            (time_frozen = 1 AND frozen_at IS NOT NULL AND expires_at < frozen_at)
            OR ((time_frozen IS NULL OR time_frozen = 0) AND expires_at < ?)
          )`
      ).bind(now()).first<{ n: number }>();
      expired_shares = r?.n ?? 0;
    } catch { /* share tables missing — nothing to count */ }
    if (expired_shares > 0) issues.push({ code: 'expired_shares', severity: 'warn', detail: String(expired_shares) });
  }

  // ---- 4) mail flow ----
  let emails_total = 0, addresses_total = 0, temp_active = 0;
  let last_mail: number | null = null;
  const ready_domains: string[] = [];
  const stuck_domains: { name: string; status: string }[] = [];
  if (connected) {
    try {
      const [em, ad, tp, lm] = await Promise.all([
        env.DB.prepare('SELECT COUNT(*) AS n FROM emails').first<{ n: number }>(),
        env.DB.prepare('SELECT COUNT(*) AS n FROM addresses').first<{ n: number }>(),
        env.DB.prepare("SELECT COUNT(*) AS n FROM addresses WHERE kind='temp' AND expires_at > ?").bind(now()).first<{ n: number }>(),
        env.DB.prepare('SELECT MAX(received_at) AS m FROM emails').first<{ m: number | null }>(),
      ]);
      emails_total = em?.n ?? 0;
      addresses_total = ad?.n ?? 0;
      temp_active = tp?.n ?? 0;
      last_mail = lm?.m ?? null;
    } catch { /* half-migrated db — leave zeros */ }
    try {
      const { results } = await env.DB.prepare('SELECT name, status FROM domains').all<{ name: string; status: string }>();
      for (const d of results ?? []) {
        if (d.status === 'verified' || d.status === 'unverified') ready_domains.push(d.name);
        else stuck_domains.push({ name: d.name, status: d.status });
      }
    } catch { /* domains table missing */ }
  }
  // no mail ever, past the install grace window, while an inbox exists → nudge
  const mail_stalled = ready_domains.length > 0 && addresses_total > 0
    && last_mail === null && install_age_h !== null && install_age_h > 6;
  if (mail_stalled) issues.push({ code: 'mail_stalled', severity: 'warn' });
  if (stuck_domains.length > 0) issues.push({ code: 'domains_stuck', severity: 'warn', detail: String(stuck_domains.length) });

  // ---- 4b) the fuel gauge (v3.2.2) — the disk is one D1 database; when it
  // fills, the first symptom is mail that stops syncing. The banner names it
  // BEFORE that: ≥80% = low (warn), full or flagged = err.
  let storage_pct: number | null = null;
  if (connected) {
    try {
      const { report } = await import('../storage');
      const r = await report(env);
      storage_pct = r.pct;
      if (r.full) issues.push({ code: 'storage_full', severity: 'err' });
      else if (r.low) issues.push({ code: 'storage_low', severity: 'warn', detail: String(Math.round(r.pct)) });
    } catch { /* pre-0014 database — the gauge stays silent */ }
  }

  // ---- 5) sending provider (informational) ----
  let sending = { provider: 'none', ready: false };
  try {
    // v3.3.2 — the identities answer, the legacy four are only their echo
    const idents = await getIdentities(env);
    const usable = idents.filter(identUsable);
    sending = { provider: usable[0]?.provider ?? 'none', ready: usable.length > 0 };
  } catch { /* settings table missing */ }

  const status = issues.some((i) => i.severity === 'err') ? 'err' : issues.length ? 'warn' : 'ok';
  return c.json({
    ok: true,
    version: appVersion(env),
    time: now(),
    status,
    issues,
    db: { binding: db_binding, connected, latency_ms },
    tables,
    extras,
    cron: {
      last_run: cron_last,
      age_hours: cron_age_h === null ? null : Math.round(cron_age_h * 10) / 10,
      dead: cron_dead,
      ok: cron_last_ok,
      last_ms: cron_last_ms,
      log: cron_log,
    },
    mail: {
      emails_total, addresses_total, temp_active,
      last_mail, last_mail_age_h: last_mail ? Math.round(((now() - last_mail) / 3600_000) * 10) / 10 : null,
      ready_domains, stuck_domains,
    },
    sending,
    storage: storage_pct === null ? null : { pct: storage_pct },
  });

  function tables_ok(): boolean { return connected && missingTables === 0; }
});

// one-press repair from the Health panel: recreate missing tables and add
// columns that older installs never got — safe to run any time (every
// statement is IF NOT EXISTS or tolerates a duplicate-column error)
app.post('/health/repair', requireAdmin, async (c) => {
  if (!c.env.DB) return c.json({ ok: false, error: 'db_binding_missing' }, 400);
  const env = c.env;
  const applied: string[] = [];
  const skipped: string[] = [];

  const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table'").all<{ name: string }>();
  const existing = new Set((results ?? []).map((r) => r.name));

  for (const t of TABLES) {
    const wholeMissing = !existing.has(t.name);
    if (!wholeMissing && !t.columns.length) continue; // nothing to compare
    let needsHelp = wholeMissing;
    if (!wholeMissing && t.columns.length) {
      try {
        const info = await env.DB.prepare(`PRAGMA table_info(${t.name})`).all<{ name: string }>();
        const have = new Set((info.results ?? []).map((r) => r.name));
        needsHelp = t.columns.some((col) => !have.has(col));
      } catch { needsHelp = true; }
    }
    if (!needsHelp) continue;
    for (const stmt of t.stmts) {
      try { await env.DB.prepare(stmt.sql).run(); applied.push(stmt.name); }
      catch (e) {
        const msg = String((e as Error)?.message ?? e);
        if (stmt.optional || /duplicate column|already exists/i.test(msg)) skipped.push(stmt.name);
        else return c.json({ ok: false, error: 'repair_failed', detail: msg.slice(0, 240), applied, skipped }, 500);
      }
    }
  }
  // v3.2.5 — index drift gets repaired too: an install whose tables are
  // complete but whose indexes never ran (the poll indexes of 0015, or any
  // index dropped by hand) now gets every CREATE INDEX IF NOT EXISTS of the
  // schema replayed — idempotent by design, a no-op when all are present.
  for (const stmt of SCHEMA) {
    if (!/^CREATE\s+INDEX\s+IF\s+NOT\s+EXISTS/i.test(stmt.sql)) continue;
    try { await env.DB.prepare(stmt.sql).run(); applied.push(stmt.name); }
    catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (/already exists/i.test(msg)) skipped.push(stmt.name);
      else return c.json({ ok: false, error: 'repair_failed', detail: msg.slice(0, 240), applied, skipped }, 500);
    }
  }
  return c.json({ ok: true, applied: applied.length, skipped: skipped.length });
});

// v3.2.8 — the bell: one endpoint answers everything the little glass bell
// at the top needs — the event log (newest first), how many of those the
// admin has not seen yet, and the two LIVE gauges worth ringing about
// (the disk's percentage, the cron's heartbeat age). Admin only; a guest
// asking for it gets the same 403 every other admin surface gives.
app.get('/bell', requireAdmin, async (c) => {
  const env = c.env;
  const flags = await getSettings(env, ['bell_seen_at', 'last_cron_run', 'last_mail_at', 'cron_last_ok', 'cron_last_ms', 'cron_log']);
  const seenAt = parseInt(flags.bell_seen_at ?? '0', 10) || 0;
  // 0018 — the badge counts rows the admin has not taken in, per row. A
  // database without the column reports -1 and the old time-based count
  // answers instead — both worlds, zero double counting.
  const [events, rowUnseen, st] = await Promise.all([
    listEvents(env, 0, 30),
    countUnseenEvents(env),
    storageReport(env).catch(() => null),
  ]);
  const unseen = rowUnseen >= 0 ? rowUnseen : countEventsSince(env, seenAt);
  const nowMs = now();
  const cronAt = parseInt(flags.last_cron_run ?? '0', 10) || 0;
  const mailAt = parseInt(flags.last_mail_at ?? '0', 10) || 0;
  // v3.3.0 — the run's outcome rides along: success/failure, how long the
  // last sweep took, and the recent-runs log the settings' cron card draws
  let cronLog: { t: number; ok: number; ms: number }[] = [];
  try { const p = JSON.parse(flags.cron_log ?? '[]'); if (Array.isArray(p)) cronLog = p; } catch { /* a broken line draws as an empty log */ }
  return c.json({
    ok: true,
    now: nowMs,
    unseen,
    events: events.map((e) => {
      let data: Record<string, unknown> = {};
      try { data = JSON.parse(e.data); } catch { /* a broken line stays nameless */ }
      return { id: e.id, kind: e.kind, data, at: e.created_at, seen: !!e.seen };
    }),
    storage: st ? {
      pct: st.pct,
      low: st.low,
      full: st.full,
      used_mb: Math.round((st.used_bytes / 1048576) * 10) / 10,
      quota_mb: st.cfg.quota_mb,
      last_cleanup: st.last_cleanup,
    } : null,
    cron: {
      last_run: cronAt,
      age_h: cronAt ? Math.round(((nowMs - cronAt) / 3600_000) * 10) / 10 : null,
      ok: flags.cron_last_ok === '1' ? true : flags.cron_last_ok === '0' ? false : null,
      last_ms: parseInt(flags.cron_last_ms ?? '0', 10) || null,
      log: cronLog,
    },
    mail: { last_at: mailAt, age_h: mailAt ? Math.round(((nowMs - mailAt) / 3600_000) * 10) / 10 : null },
  });
});

// the bell goes quiet: everything before NOW counts as seen (the legacy
// time-based path — 0018's per-row mark below is the finer hand now)
app.post('/bell/seen', requireAdmin, async (c) => {
  const n = await markEventsSeen(c.env, null);
  await setSetting(c.env, 'bell_seen_at', String(now()));
  return c.json({ ok: true, unseen: 0, marked: n });
});

// v3.2.9 — one row is taken in: its own line turns calm, the badge shrinks
app.post('/bell/:id/seen', requireAdmin, async (c) => {
  await markEventsSeen(c.env, [c.req.param('id') ?? '']);
  const left = await countUnseenEvents(c.env);
  return c.json({ ok: true, unseen: Math.max(0, left) });
});

// v3.2.9 — one row leaves the log by the admin's own hand
app.delete('/bell/:id', requireAdmin, async (c) => {
  const gone = await deleteEvent(c.env, c.req.param('id') ?? '');
  const left = await countUnseenEvents(c.env);
  return c.json({ ok: true, deleted: gone, unseen: Math.max(0, left) });
});

// v3.2.9 — the whole feed leaves: a fresh page for a fresh mind
app.delete('/bell', requireAdmin, async (c) => {
  const n = await clearEvents(c.env);
  await setSetting(c.env, 'bell_seen_at', String(now()));
  return c.json({ ok: true, deleted: n, unseen: 0 });
});

// v3.3.0 — the health panel's cron error (cron_dead) finally carries its own
// answer: a manual run button that executes exactly what the hourly cron
// executes — expired temp inboxes swept, retention applied, stale sessions
// and expired share credentials removed, the fuel gauge checked, the
// heartbeat re-stamped. v3.3.0 — the run is TRACKED (outcome + duration +
// log), and the answer tells the admin which one happened.
app.post('/maintenance/run', requireAdmin, async (c) => {
  if (!c.env.DB) return c.json({ ok: false, error: 'db_binding_missing' }, 400);
  try {
    const r = await runCleanupTracked(c.env);
    return c.json({ ok: r.ok, ran_in_ms: r.ms, error: r.ok ? undefined : 'maintenance_failed' }, r.ok ? 200 : 500);
  } catch (e) {
    return c.json({ ok: false, error: 'maintenance_failed', detail: String((e as Error)?.message ?? e).slice(0, 240) }, 500);
  }
});

// v3.3.0 — the live wire. One Server-Sent-Events line whispers every new
// bell event the second it is written, so Chrome's notification rises at
// the moment the letter lands — not at the next 20-second poll tick, and
// not after a buried tab's throttled timers finally wake. Timers freeze on
// a hidden tab; a network stream does not — that is the whole difference.
// The feed is admin-only (the bell's own audience), degrades to nothing on
// any hiccup (the 20-second poll remains the safety net), and ends itself
// after a few minutes so no connection outstays its welcome — EventSource
// reconnects on its own and the Last-Event-ID picks up where it left off.
app.get('/stream', requireAdmin, (c) => {
  const env = c.env;
  const enc = new TextEncoder();
  let closed = false;
  const stream = new ReadableStream({
    async start(controller) {
      const push = (s: string) => {
        if (!closed) controller.enqueue(enc.encode(s));
      };
      // reconnect resume: the client tells the newest event it already saw.
      // A fresh connect wants only what happens from now on (a two-second
      // grace covers events written during the handshake itself — anything
      // older is the backlog the first poll already declared as history).
      let since = now() - 2_000;
      const resume = c.req.header('Last-Event-ID') ?? '';
      if (resume) {
        try {
          const row = await env.DB.prepare('SELECT created_at FROM events WHERE id = ?').bind(resume).first<{ created_at: number }>();
          if (row?.created_at) since = row.created_at;
        } catch { /* unknown id — the fresh-connect window stands */ }
      }
      const deadline = Date.now() + 4 * 60_000;
      try {
        while (Date.now() < deadline && !closed) {
          const { results } = await env.DB.prepare(
            'SELECT id, kind, data, created_at, seen FROM events WHERE created_at > ? ORDER BY created_at ASC LIMIT 10'
          ).bind(since).all<{ id: string; kind: string; data: string; created_at: number; seen: number }>();
          for (const r of results ?? []) {
            since = Math.max(since, r.created_at);
            // v3.3.1 — the wire speaks the SAME shape the /bell feed speaks:
            // the papers arrive PARSED (the raw string once painted garbage
            // rows until the next poll corrected them) and `seen` arrives a
            // real boolean (a bare 0 once read as «unseen» forever). One
            // shape, both doors — the client can trust either.
            let parsed: Record<string, unknown> = {};
            try { parsed = JSON.parse(r.data); } catch { /* a broken line stays nameless */ }
            push(`id: ${r.id}\n`);
            push(`data: ${JSON.stringify({ id: r.id, kind: r.kind, data: parsed, at: r.created_at, seen: !!r.seen })}\n\n`);
          }
          push(': ping\n\n');
          await new Promise((r2) => setTimeout(r2, 3000));
        }
      } catch { /* the client walked away — close quietly */ }
      closed = true;
      try { controller.close(); } catch { /* already gone */ }
    },
    cancel() { closed = true; },
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
});

export default app;
