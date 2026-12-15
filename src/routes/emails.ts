// Cmail — emails: list, read, notes, bulk ops, compose/send
import { Hono } from 'hono';
import type { Env, AppEnv, SessionUser } from '../util';
import { uid, now, clean, getSetting, setSetting } from '../util';
import { requireUser, shareCan, blockSuspendedShare, clientIp, rateLimit } from '../auth';
import { sendViaProvider, getIdentities, identUsable, domainOf } from '../emailout';

const app = new Hono<AppEnv>();

// a suspended share is frozen at the API itself (v3.1.0) — the shell paints
// its frozen page from /api/auth/me; every mailbox route refuses here
app.use('*', blockSuspendedShare);

// a share guest sees exactly its shared mailbox set and only what its
// permission list allows — these helpers keep that rule in one place.
// since v3.0.0 the set can hold many mailboxes (junction 0010). An EMPTY set
// (the admin unassigned every mailbox) matches nothing — never the owner's
// whole world, which the raw user_id query alone would answer.
function shareScope(u: SessionUser): string[] | null {
  if (!u.share) return null;
  const ids = (u.share.address_ids?.length ? u.share.address_ids : [u.share.address_id]).filter(Boolean);
  return ids; // may be [] — an unassigned guest
}
function shareAddr(u: SessionUser): string | null { return shareScope(u)?.[0] ?? null; }
const inPh = (ids: string[]) => `(${ids.map(() => '?').join(',')})`;

// ---------- search: operators + escaped free terms (v3.2.5) ----------
// free terms stay a LIKE over the identity columns; operators are parsed out
// of the query first:  from: to: subject: text: folder: has:attachment
// is:unread is:read is:starred before:YYYY-MM-DD after:YYYY-MM-DD
// every literal is %-/_-escaped (a raw "100%" used to match the whole box),
// and every LIKE carries ESCAPE '\' so the escape itself is honest.
function escLike(s: string): string { return s.replace(/[\\%_]/g, (ch) => '\\' + ch); }
function b64RawLen(s: string): number {
  const pad = s.endsWith('==') ? 2 : (s.endsWith('=') ? 1 : 0);
  return Math.max(0, Math.floor((s.length * 3) / 4) - pad);
}
function likeAll(cols: string[], term: string): string {
  return '(' + cols.map((cl) => `${cl} LIKE ? ESCAPE '\\'`).join(' OR ') + ')';
}
function dayStartMs(v: string): number | null {
  const d = v.trim().replace(/\//g, '-');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const t = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(t) ? t : null;
}
function parseSearch(raw: string, uid: string): { frags: string[]; binds: unknown[] } {
  const frags: string[] = [];
  const binds: unknown[] = [];
  const tokens = raw.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];
  for (const t0 of tokens) {
    const t = t0.replace(/^"/, '').replace(/"$/, '');
    if (!t) continue;
    const m = t.match(/^(from|to|subject|text|folder|before|after|has|is):(.*)$/i);
    if (!m) {
      frags.push(likeAll(['e.subject', 'e.from_addr', 'e.from_name', 'e.to_addr', 'e.preview'], t));
      binds.push(...Array(5).fill(`%${escLike(t)}%`));
      continue;
    }
    const op = m[1].toLowerCase();
    const val = m[2].trim();
    if (op === 'has' && val.toLowerCase() === 'attachment') {
      frags.push('EXISTS (SELECT 1 FROM attachments xa WHERE xa.email_id = e.id)');
    } else if (op === 'is' && val.toLowerCase() === 'unread') {
      frags.push('e.is_read = 0');
    } else if (op === 'is' && val.toLowerCase() === 'read') {
      frags.push('e.is_read = 1');
    } else if (op === 'is' && val.toLowerCase() === 'starred') {
      frags.push('e.starred = 1');
    } else if ((op === 'has' || op === 'is') && !val) {
      // a bare "is:" / "has:" is not a free term — it matches nothing, honestly
      frags.push('1=0');
    } else if (!val) {
      continue;
    } else if (op === 'from') {
      frags.push(likeAll(['e.from_addr', 'e.from_name'], val));
      binds.push(...Array(2).fill(`%${escLike(val)}%`));
    } else if (op === 'to') {
      frags.push(likeAll(['e.to_addr'], val));
      binds.push(`%${escLike(val)}%`);
    } else if (op === 'subject') {
      frags.push(likeAll(['e.subject'], val));
      binds.push(`%${escLike(val)}%`);
    } else if (op === 'text') {
      frags.push(likeAll(['e.text_body'], val));
      binds.push(`%${escLike(val)}%`);
    } else if (op === 'folder') {
      frags.push(`EXISTS (SELECT 1 FROM mail_folders mf WHERE mf.id = e.folder_id AND mf.user_id = ? AND mf.name LIKE ? ESCAPE '\\')`);
      binds.push(uid, `%${escLike(val)}%`);
    } else if (op === 'before') {
      const ts = dayStartMs(val);
      if (ts !== null) { frags.push('e.received_at < ?'); binds.push(ts); }
      else { frags.push('1=0'); }
    } else if (op === 'after') {
      const ts = dayStartMs(val);
      if (ts !== null) { frags.push('e.received_at >= ?'); binds.push(ts); }
      else { frags.push('1=0'); }
    } else {
      // a recognized prefix with an unsupported value (is:draft …) — no match
      frags.push('1=0');
    }
  }
  return { frags, binds };
}
// scope as a WHERE fragment: null = owner (no filter), [] = guest with no
// mailbox left (matches nothing), otherwise the IN list
function scopeSql(scope: string[] | null, col = 'address_id'): string {
  if (scope === null) return '';
  return scope.length ? ` AND ${col} IN ${inPh(scope)}` : ' AND 1=0';
}

const LIST_FIELDS = 'e.id, e.address_id, e.from_name, e.from_addr, e.to_addr, e.subject, e.preview, e.size, e.is_read, e.starred, e.has_note, e.received_at, e.folder_id, e.direction, e.provider, (EXISTS(SELECT 1 FROM attachments x WHERE x.email_id = e.id)) AS has_att, a.address, a.label AS address_label, a.kind AS address_kind';

// v3.3.2 — which domains may actually send. The composer asks here before
// painting the From selector: mailboxes on these domains stay selectable,
// everything else is marked unregistered in plain sight — the user SEES
// which sender can carry a letter before writing a single word. The list is
// public to every signed-in user (it carries no key, just domain names).
// registered above the /:id route so the param route can never swallow it.
app.get('/sendable-domains', requireUser, async (c) => {
  const idents = (await getIdentities(c.env)).filter(identUsable);
  return c.json({
    ok: true,
    domains: [...new Set(idents.map((i) => domainOf(i.from_email)).filter(Boolean))],
    // v3.3.3 — the senders carry their ids: the composer names the exact
    // service a letter will ride and lets the user pick between the
    // services that share one domain. No key ever leaves the vault.
    senders: idents.map((i) => ({ id: i.id, from_email: i.from_email, from_name: i.from_name, provider: i.provider })),
  });
});

// list (per user, filters)
app.get('/', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  const q = c.req.query();
  const box = q.box ?? 'inbox'; // inbox | starred | noted | unread
  const search = (q.q ?? '').trim();
  const limit = Math.min(100, Math.max(10, parseInt(q.limit ?? '50', 10)));
  const offset = Math.max(0, parseInt(q.offset ?? '0', 10));

  const where: string[] = ['e.user_id = ?'];
  const binds: unknown[] = [u.id];
  // the guest's world is the shared mailbox set — any other address_id is ignored
  const scope0 = shareScope(u);
  if (scope0 && scope0.length) {
    where.push(`e.address_id IN ${inPh(scope0)}`);
    binds.push(...scope0);
  } else if (scope0) {
    where.push('1=0'); // every mailbox unassigned — an empty honest world
  } else {
    const addressId = q.address_id ?? '';
    if (addressId) { where.push('e.address_id = ?'); binds.push(addressId); }
  }
  if (box === 'starred') where.push('e.starred = 1');
  if (box === 'unread') where.push('e.is_read = 0');
  if (box === 'noted') where.push('e.has_note = 1');
  // box is opt-in — the default pull (no box) is All Mail: received and sent
  // together. v3.2.5: a folder can also be filtered server-side, so pages
  // past the first 80 rows stay reachable for folder views too.
  if (box === 'sent') where.push("e.direction = 'out'");
  const folderId = (q.folder ?? '').trim();
  if (folderId) { where.push('e.folder_id = ?'); binds.push(folderId); }
  if (search) {
    const { frags, binds: sb } = parseSearch(search, u.id);
    where.push(...frags);
    binds.push(...sb);
  }

  const sql = `SELECT ${LIST_FIELDS} FROM emails e JOIN addresses a ON a.id = e.address_id
     WHERE ${where.join(' AND ')} ORDER BY e.received_at DESC LIMIT ${limit} OFFSET ${offset}`;
  let results: Record<string, unknown>[] | undefined;
  try {
    ({ results } = await c.env.DB.prepare(sql).bind(...binds).all());
  } catch {
    // a database the 0008 migration hasn't reached yet: same list, no direction cut
    const slimFields = LIST_FIELDS.replace(', e.direction, e.provider', '');
    const slimWhere = where.map((w) => w.replace("e.direction = 'out'", '1=1').replace("e.direction != 'out'", '1=1'));
    const slim = `SELECT ${slimFields} FROM emails e JOIN addresses a ON a.id = e.address_id
     WHERE ${slimWhere.join(' AND ')} ORDER BY e.received_at DESC LIMIT ${limit} OFFSET ${offset}`;
    ({ results } = await c.env.DB.prepare(slim).bind(...binds).all());
  }

  // v3.2.2 — the paperclip flag is the truth now (any attachment row exists),
  // not a size guess. A database without the new columns still answers: the
  // fallback below drops the subquery and keeps the old heuristic client-side.
  let hasAtt = false;
  try { hasAtt = (results ?? []).some((r) => r.has_att === 1); } catch { hasAtt = false; }

  // the total only feeds a display counter — counting on every page (with
  // the same LIKE scan) used to double the query cost. Page 0 keeps the real
  // number; deeper pages answer with the honest "unknown" (-1) until the
  // last page reveals the end by being short.
  let total: number;
  if (offset === 0) {
    const cntSql = `SELECT COUNT(*) AS n FROM emails e WHERE ${where.join(' AND ')}`;
    total = (await c.env.DB.prepare(cntSql).bind(...binds).first<{ n: number }>())?.n ?? 0;
  } else {
    total = results && results.length === limit ? -1 : offset + (results?.length ?? 0);
  }

  // a suspended guest (manual suspension, or no mailbox assigned anymore)
  // gets the suspended flag — the shell freezes into the suspended page
  // until the admin unsuspends or re-assigns mailboxes
  const suspended = scope0 ? !!u.share?.suspended : undefined;
  return c.json({ ok: true, emails: results ?? [], total, limit, offset, has_att_any: hasAtt, ...(suspended !== undefined ? { suspended } : {}) });
});

// stats for dashboard badges
app.get('/stats', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  const scope = shareScope(u);
  const escope = scopeSql(scope);
  const eb = scope && scope.length ? [u.id, ...scope] : [u.id];
  const [total, unread, starred, noted, addresses] = await Promise.all([
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM emails WHERE user_id = ?${escope}`).bind(...eb).first<{ n: number }>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM emails WHERE user_id = ? AND is_read = 0${escope}`).bind(...eb).first<{ n: number }>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM emails WHERE user_id = ? AND starred = 1${escope}`).bind(...eb).first<{ n: number }>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM emails WHERE user_id = ? AND has_note = 1${escope}`).bind(...eb).first<{ n: number }>(),
    scope
      ? c.env.DB.prepare(`SELECT COUNT(*) AS n FROM addresses WHERE id IN ${inPh(scope)}`).bind(...scope).first<{ n: number }>()
      : c.env.DB.prepare('SELECT COUNT(*) AS n FROM addresses WHERE user_id = ?').bind(u.id).first<{ n: number }>(),
  ]);
  return c.json({
    ok: true,
    stats: {
      total: total?.n ?? 0, unread: unread?.n ?? 0, starred: starred?.n ?? 0,
      noted: noted?.n ?? 0, addresses: addresses?.n ?? 0,
    },
  });
});

// v3.2.0 — the print studio's letterhead mark: any signed-in reader may print,
// so the mark rides a dedicated endpoint instead of the admin-only settings GET.
// Registered BEFORE /:id — Hono matches in order and an "print-identity" email
// id would otherwise answer 404 here.
app.get('/print-identity', requireUser, async (c) => {
  const logo = await getSetting(c.env, 'print_logo');
  return c.json({ ok: true, logo: logo || null });
});

// ---------- v3.2.5: mark-all-read, signatures, templates ----------
// compose-metadata lives in the settings KV (same store the admin settings
// use) — one key for signatures (addressId → text), one for the template
// list. Owner-only: a guest composes AS a shared address and never carries
// its own signature set.
app.get('/signatures', requireUser, async (c) => {
  const raw = await getSetting(c.env, 'compose_signatures');
  let sigs: Record<string, string> = {};
  try { sigs = JSON.parse(raw ?? '{}'); } catch { sigs = {}; }
  return c.json({ ok: true, signatures: sigs });
});

app.put('/signatures', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  const body = await c.req.json<{ address_id?: string; text?: string }>().catch(() => null);
  const aid = (body?.address_id ?? '').trim();
  if (!aid) return c.json({ ok: false, error: 'address_required' }, 400);
  const own = await c.env.DB.prepare('SELECT id FROM addresses WHERE id = ? AND user_id = ?').bind(aid, u.id).first<{ id: string }>();
  if (!own) return c.json({ ok: false, error: 'not_found' }, 404);
  const raw = await getSetting(c.env, 'compose_signatures');
  let sigs: Record<string, string> = {};
  try { sigs = JSON.parse(raw ?? '{}'); } catch { sigs = {}; }
  const text = typeof body?.text === 'string' ? body.text.slice(0, 2000) : '';
  if (text.trim()) sigs[aid] = text; else delete sigs[aid];
  await setSetting(c.env, 'compose_signatures', JSON.stringify(sigs).slice(0, 60_000));
  return c.json({ ok: true, signatures: sigs });
});

app.get('/templates', requireUser, async (c) => {
  const raw = await getSetting(c.env, 'compose_templates');
  let list: { id: string; name: string; subject: string; body: string }[] = [];
  try { list = JSON.parse(raw ?? '[]'); } catch { list = []; }
  return c.json({ ok: true, templates: list });
});

app.put('/templates', requireUser, async (c) => {
  const body = await c.req.json<{ id?: string; name?: string; subject?: string; body?: string }>().catch(() => null);
  const name = clean(body?.name ?? '', 80);
  if (!name) return c.json({ ok: false, error: 'name_required' }, 400);
  const raw = await getSetting(c.env, 'compose_templates');
  let list: { id: string; name: string; subject: string; body: string }[] = [];
  try { list = JSON.parse(raw ?? '[]'); } catch { list = []; }
  const id = (body?.id ?? '').trim() || uid('tpl_');
  const item = { id, name, subject: clean(body?.subject ?? '', 200), body: typeof body?.body === 'string' ? body.body.slice(0, 10_000) : '' };
  const idx = list.findIndex((t) => t.id === id);
  if (idx >= 0) list[idx] = item; else list.push(item);
  list = list.slice(-30);
  await setSetting(c.env, 'compose_templates', JSON.stringify(list));
  return c.json({ ok: true, templates: list });
});

app.delete('/templates/:tid', requireUser, async (c) => {
  const tid = c.req.param('tid');
  const raw = await getSetting(c.env, 'compose_templates');
  let list: { id: string; name: string; subject: string; body: string }[] = [];
  try { list = JSON.parse(raw ?? '[]'); } catch { list = []; }
  list = list.filter((t) => t.id !== tid);
  await setSetting(c.env, 'compose_templates', JSON.stringify(list));
  return c.json({ ok: true, templates: list });
});

// one honest sweep: every unread letter of the scoped world becomes read —
// optionally bounded to one mailbox. The share 'read' permission gates it
// like every other read-state change.
app.post('/read-all', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  const body = await c.req.json<{ address_id?: string }>().catch(() => null);
  // 0017 — a bounded sweep is judged by the mailbox it touches: the
  // per-mailbox set answers first, the credential-wide set only when the
  // mailbox carries none
  if (!shareCan(u, 'read', (body?.address_id ?? '').trim() || null)) return c.json({ ok: false, error: 'forbidden' }, 403);
  const gScope = shareScope(u);
  const scope = gScope && !gScope.length ? ' AND 1=0' : (gScope ? ` AND address_id IN ${inPh(gScope)}` : '');
  const sb = gScope && gScope.length ? [...gScope] : [];
  const aid = (body?.address_id ?? '').trim();
  const aidOk = aid && (gScope ? gScope.includes(aid) : true);
  const res = await c.env.DB.prepare(
    `UPDATE emails SET is_read = 1 WHERE user_id = ? AND is_read = 0${scope}${aidOk ? ' AND address_id = ?' : ''}`
  ).bind(u.id, ...sb, ...(aidOk ? [aid] : [])).run();
  return c.json({ ok: true, updated: res.meta?.changes ?? 0 });
});

// full message (marks as read)
app.get('/:id', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  const id = c.req.param('id');
  const email = await c.env.DB.prepare(
    `SELECT e.*, a.address, a.label AS address_label FROM emails e JOIN addresses a ON a.id = e.address_id
     WHERE e.id = ? AND e.user_id = ?`
  ).bind(id, u.id).first<Record<string, unknown>>();
  if (!email) return c.json({ ok: false, error: 'not_found' }, 404);
  // a guest opening a letter from outside the shared set gets an honest 404
  const emScope = shareScope(u);
  if (emScope && !emScope.includes(String(email.address_id))) return c.json({ ok: false, error: 'not_found' }, 404);

  const atts = await c.env.DB.prepare(
    'SELECT id, filename, content_type, size, content_id, (content_b64 IS NOT NULL OR chunks > 0) AS available, (chunks > 0) AS chunked FROM attachments WHERE email_id = ? ORDER BY id'
  ).bind(id).all().catch(() => null);
  const attList = (atts?.results ?? []) as Record<string, unknown>[];
  const attsLegacy = atts === null ? await c.env.DB.prepare(
    'SELECT id, filename, content_type, size, NULL AS content_id, (content_b64 IS NOT NULL) AS available, 0 AS chunked FROM attachments WHERE email_id = ? ORDER BY id'
  ).bind(id).all() : null;
  const note = await c.env.DB.prepare('SELECT body, color, pinned, updated_at FROM email_notes WHERE email_id = ?').bind(id).first();

  // the advanced-details panel reads this: a compact header snapshot
  // (path, auth results, ids) captured on delivery / on send
  let headers: { k: string; v: string }[] = [];
  try { headers = JSON.parse(String(email.headers ?? '[]')); } catch { headers = []; }
  delete email.headers;

  if (!email.is_read) await c.env.DB.prepare('UPDATE emails SET is_read = 1 WHERE id = ?').bind(id).run();
  return c.json({ ok: true, email: { ...email, is_read: 1 }, headers, attachments: attsLegacy ? attsLegacy.results ?? [] : attList, note: note ?? null });
});

// single field toggles (+ filing a message into one of the account's own folders)
app.patch('/:id', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  const id = c.req.param('id');
  const body = await c.req.json<{ is_read?: boolean; starred?: boolean; folder_id?: string | null }>().catch(() => null);
  const em = await c.env.DB.prepare('SELECT id, address_id FROM emails WHERE id = ? AND user_id = ?').bind(id, u.id)
    .first<{ id: string; address_id: string }>();
  if (!em) return c.json({ ok: false, error: 'not_found' }, 404);
  const emScope = shareScope(u);
  if (emScope && !emScope.includes(em.address_id)) return c.json({ ok: false, error: 'not_found' }, 404);
  if (body?.starred !== undefined && !shareCan(u, 'star', em.address_id)) return c.json({ ok: false, error: 'forbidden' }, 403);
  if (body?.folder_id !== undefined && !shareCan(u, 'archive', em.address_id)) return c.json({ ok: false, error: 'forbidden' }, 403);
  if (body?.is_read !== undefined) await c.env.DB.prepare('UPDATE emails SET is_read = ? WHERE id = ?').bind(body.is_read ? 1 : 0, id).run();
  if (body?.starred !== undefined) await c.env.DB.prepare('UPDATE emails SET starred = ? WHERE id = ?').bind(body.starred ? 1 : 0, id).run();
  if (body?.folder_id !== undefined) {
    if (body.folder_id === null || body.folder_id === '') {
      // back to the plain inbox
      await c.env.DB.prepare('UPDATE emails SET folder_id = NULL WHERE id = ?').bind(id).run();
    } else {
      // the folder must exist, belong to this user AND to the same account —
      // a message never crosses accounts through a folder
      const folder = await c.env.DB.prepare('SELECT id FROM mail_folders WHERE id = ? AND user_id = ? AND address_id = ?')
        .bind(body.folder_id, u.id, em.address_id).first<{ id: string }>();
      if (!folder) return c.json({ ok: false, error: 'invalid_folder' }, 400);
      await c.env.DB.prepare('UPDATE emails SET folder_id = ? WHERE id = ?').bind(folder.id, id).run();
    }
  }
  return c.json({ ok: true });
});

app.delete('/:id', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  const id = c.req.param('id');
  // 0017 — the delete permission is judged by the letter's own mailbox; a
  // foreign or unknown id keeps the old "perm before existence" contract —
  // a read-only guest is refused for the POWER the call would need, never
  // told whether the letter exists
  if (u.share) {
    try {
      const probe = await c.env.DB.prepare('SELECT address_id FROM emails WHERE id = ? AND user_id = ?').bind(id, u.id)
        .first<{ address_id: string }>();
      if (probe) {
        if (!shareCan(u, 'delete', probe.address_id)) return c.json({ ok: false, error: 'forbidden' }, 403);
      } else if (!shareCan(u, 'delete')) {
        return c.json({ ok: false, error: 'forbidden' }, 403);
      }
    } catch { /* a database without the column guard simply keeps the old path */ }
  }
  const emScope = shareScope(u);
  if (emScope && !emScope.length) return c.json({ ok: true }); // nothing is theirs to delete
  if (emScope) {
    await c.env.DB.prepare(`DELETE FROM emails WHERE id = ? AND user_id = ? AND address_id IN ${inPh(emScope)}`).bind(id, u.id, ...emScope).run();
  } else {
    await c.env.DB.prepare('DELETE FROM emails WHERE id = ? AND user_id = ?').bind(id, u.id).run();
  }
  return c.json({ ok: true });
});

// bulk actions
app.post('/bulk', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  const body = await c.req.json<{ ids?: string[]; action?: string; folder_id?: string | null }>().catch(() => null);
  const ids = (body?.ids ?? []).slice(0, 500);
  const action = body?.action ?? '';
  if (!ids.length) return c.json({ ok: false, error: 'no_ids' }, 400);
  // the guest's bulk actions stay inside the shared mailbox set — every
  // update carries the address guard, so foreign letters can never be touched
  const gScope = shareScope(u);
  const scope = gScope && !gScope.length ? ' AND 1=0' : (gScope ? ` AND address_id IN ${inPh(gScope)}` : '');
  const sb = gScope && gScope.length ? [...gScope] : [];
  const permNeeded: Record<string, string> = { read: 'read', unread: 'read', star: 'star', unstar: 'star', delete: 'delete', move: 'archive' };
  const perm = permNeeded[action];
  if (perm && !shareCan(u, perm)) return c.json({ ok: false, error: 'forbidden' }, 403);
  // 0017 — a bulk action may cross mailboxes with different permission sets:
  // every mailbox the selection actually touches must grant the perm. A
  // selection spanning a read-only and a full mailbox simply fails closed.
  if (perm && u.share) {
    try {
      const touched = await c.env.DB.prepare(
        `SELECT DISTINCT address_id FROM emails WHERE user_id = ? AND id IN (${ids.map(() => '?').join(',')})`
      ).bind(u.id, ...ids).all<{ address_id: string }>();
      for (const row of touched.results ?? []) {
        if (!shareCan(u, perm, row.address_id)) return c.json({ ok: false, error: 'forbidden' }, 403);
      }
    } catch { /* fall back to the credential-wide check above */ }
  }
  const ph = ids.map(() => '?').join(',');
  switch (action) {
    case 'read': await c.env.DB.prepare(`UPDATE emails SET is_read = 1 WHERE user_id = ? AND id IN (${ph})${scope}`).bind(u.id, ...ids, ...sb).run(); break;
    case 'unread': await c.env.DB.prepare(`UPDATE emails SET is_read = 0 WHERE user_id = ? AND id IN (${ph})${scope}`).bind(u.id, ...ids, ...sb).run(); break;
    case 'star': await c.env.DB.prepare(`UPDATE emails SET starred = 1 WHERE user_id = ? AND id IN (${ph})${scope}`).bind(u.id, ...ids, ...sb).run(); break;
    case 'unstar': await c.env.DB.prepare(`UPDATE emails SET starred = 0 WHERE user_id = ? AND id IN (${ph})${scope}`).bind(u.id, ...ids, ...sb).run(); break;
    case 'delete': await c.env.DB.prepare(`DELETE FROM emails WHERE user_id = ? AND id IN (${ph})${scope}`).bind(u.id, ...ids, ...sb).run(); break;
    case 'move': {
      // filing a whole selection into one folder of THIS account —
      // the folder must belong to the caller and to every message's account
      const fid = body?.folder_id ?? null;
      if (!fid) return c.json({ ok: false, error: 'folder_required' }, 400);
      const rows = await c.env.DB.prepare(`SELECT id, address_id FROM emails WHERE user_id = ? AND id IN (${ph})`).bind(u.id, ...ids).all<{ id: string; address_id: string }>();
      const folder = await c.env.DB.prepare('SELECT id, address_id FROM mail_folders WHERE id = ? AND user_id = ?')
        .bind(fid, u.id).first<{ id: string; address_id: string }>();
      if (!folder) return c.json({ ok: false, error: 'invalid_folder' }, 400);
      const match = (rows.results ?? []).filter((r) => r.address_id === folder.address_id && (!gScope || gScope.includes(r.address_id))).map((r) => r.id);
      if (match.length) {
        const mph = match.map(() => '?').join(',');
        await c.env.DB.prepare(`UPDATE emails SET folder_id = ? WHERE user_id = ? AND id IN (${mph})`).bind(folder.id, u.id, ...match).run();
      }
      break;
    }
    default: return c.json({ ok: false, error: 'unknown_action' }, 400);
  }
  return c.json({ ok: true });
});

// ---------- notes (annotations on emails) ----------

app.put('/:id/note', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  const id = c.req.param('id');
  const body = await c.req.json<{ body?: string; color?: string; pinned?: boolean }>().catch(() => null);
  const own = await c.env.DB.prepare('SELECT id, address_id FROM emails WHERE id = ? AND user_id = ?').bind(id, u.id).first<{ id: string; address_id: string }>();
  // 0017 — the note pen is judged by the letter's own mailbox
  if (!shareCan(u, 'notes', own?.address_id ?? null)) return c.json({ ok: false, error: 'forbidden' }, 403);
  if (!own) return c.json({ ok: false, error: 'not_found' }, 404);
  const ownScope = shareScope(u);
  if (ownScope && !ownScope.includes(own.address_id)) return c.json({ ok: false, error: 'not_found' }, 404);
  const text = typeof body?.body === 'string' ? body.body.slice(0, 10_000) : '';
  const color = ['amber', 'mint', 'sky', 'rose', 'violet'].includes(body?.color ?? '') ? body!.color : 'amber';
  if (!text.trim()) {
    await c.env.DB.prepare('DELETE FROM email_notes WHERE email_id = ?').bind(id).run();
    await c.env.DB.prepare('UPDATE emails SET has_note = 0 WHERE id = ?').bind(id).run();
    return c.json({ ok: true, note: null });
  }
  await c.env.DB.prepare(
    `INSERT INTO email_notes (email_id, user_id, body, color, pinned, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(email_id) DO UPDATE SET body = excluded.body, color = excluded.color, pinned = excluded.pinned, updated_at = excluded.updated_at`
  ).bind(id, u.id, text, color, body?.pinned ? 1 : 0, now()).run();
  await c.env.DB.prepare('UPDATE emails SET has_note = 1 WHERE id = ?').bind(id).run();
  return c.json({ ok: true, note: { email_id: id, body: text, color, pinned: !!body?.pinned, updated_at: now() } });
});

// ---------- attachments ----------

// v3.2.2 — the download (and preview) tap. Chunked payloads are reassembled
// in order; ?disp=inline serves the viewable families (images, audio, video,
// pdf, plain text) to the reader's viewer, everything else — and every
// active type — stays a forced download with a neutral content-type, the
// same discipline v3.1.3 installed. Filenames ride RFC 5987 so Persian and
// Arabic names survive instead of collapsing into underscores.
const INLINE_OK = (t: string) => /^(image\/(png|jpeg|jpg|gif|webp|bmp|avif)|audio\/|video\/|application\/pdf|text\/plain)/.test(t);

app.get('/attachment/:attId', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  const attId = c.req.param('attId');
  const disp = c.req.query('disp') === 'inline' ? 'inline' : 'attachment';
  const row = await c.env.DB.prepare(
    `SELECT at.filename, at.content_type, at.content_b64, at.email_id, e.address_id AS address_id FROM attachments at
     JOIN emails e ON e.id = at.email_id WHERE at.id = ? AND e.user_id = ?`
  ).bind(attId, u.id).first<{ filename: string; content_type: string; content_b64: string | null; email_id: string; address_id: string }>();
  if (!row) return c.json({ ok: false, error: 'not_found' }, 404);
  const atScope = shareScope(u);
  if (atScope && !atScope.includes(row.address_id)) return c.json({ ok: false, error: 'not_found' }, 404);

  // v3.2.5 — the payload is assembled from base64 slices and served with
  // single-range support: audio/video can seek, and a range request decodes
  // only the chunks it actually touches instead of the whole 20 MB letter.
  // Chunk slices are cut at 1.2 M base64 chars — a multiple of 4 — so every
  // full chunk decodes to a whole number of 3-byte groups and the chunk
  // byte-offsets are exact arithmetic, never a decode.
  const decodeB64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
  let b64 = row.content_b64 ?? '';
  let chunks: string[] | null = null;
  let totalBytes = 0;
  if (b64) {
    totalBytes = b64RawLen(b64);
  } else {
    const rows = await c.env.DB.prepare(
      'SELECT data FROM attachment_chunks WHERE att_id = ? ORDER BY idx'
    ).bind(attId).all<{ data: string }>().catch(() => null);
    chunks = rows?.results?.length ? rows.results.map((r) => r.data) : null;
    if (!chunks) return c.json({ ok: false, error: 'attachment_too_large' }, 413);
    totalBytes = chunks.reduce((n, d) => n + b64RawLen(d), 0);
  }

  const RAW_TYPE = (row.content_type || '').toLowerCase().split(';')[0].trim();
  const ACTIVE = new Set(['text/html', 'image/svg+xml', 'application/xhtml+xml', 'application/xhtml', 'text/xml', 'application/xml']);
  const safeType = ACTIVE.has(RAW_TYPE) ? 'application/octet-stream' : (row.content_type || 'application/octet-stream');
  const inline = disp === 'inline' && !ACTIVE.has(RAW_TYPE) && INLINE_OK(RAW_TYPE);
  const name = (row.filename || 'attachment').replace(/[\r\n"\\]/g, '_');
  const ascii = name.replace(/[^\w.\- ]/g, '_');
  const baseHeaders: Record<string, string> = {
    'content-type': inline ? safeType : 'application/octet-stream',
    'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    'x-content-type-options': 'nosniff',
    'accept-ranges': 'bytes',
  };
  if (!inline) baseHeaders['content-security-policy'] = "default-src 'none'; sandbox";

  // resolve the requested byte window (single range only — enough for
  // players and PDF viewers; multi-range stays a 200)
  let start = 0;
  let end = totalBytes - 1;
  let partial = false;
  const rangeHeader = c.req.header('range');
  const rm = rangeHeader ? rangeHeader.match(/^bytes=(\d*)-(\d*)$/i) : null;
  if (rm && (rm[1] !== '' || rm[2] !== '')) {
    if (rm[1] === '') {
      const suf = Math.min(parseInt(rm[2], 10), totalBytes);
      start = totalBytes - suf;
      end = totalBytes - 1;
    } else {
      start = Math.min(parseInt(rm[1], 10), totalBytes);
      end = rm[2] === '' ? totalBytes - 1 : Math.min(parseInt(rm[2], 10), totalBytes - 1);
    }
    if (start > end || start >= totalBytes) {
      return new Response(null, { status: 416, headers: { 'content-range': `bytes */${totalBytes}` } });
    }
    partial = true;
  }

  const slice = (bytes: Uint8Array): Uint8Array => (start === 0 && end === bytes.length - 1) ? bytes : bytes.subarray(start, end + 1);
  let body: Uint8Array;
  if (chunks) {
    const parts: Uint8Array[] = [];
    let off = 0;
    for (const d of chunks) {
      const len = b64RawLen(d);
      if (end >= off && start < off + len) {
        const piece = decodeB64(d);
        const s = Math.max(0, start - off);
        const e = Math.min(len, end - off + 1);
        parts.push(piece.subarray(s, e));
      }
      off += len;
    }
    const size = parts.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(size);
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    body = out;
  } else {
    body = slice(decodeB64(b64));
  }

  const headers: Record<string, string> = { ...baseHeaders };
  if (partial) {
    headers['content-range'] = `bytes ${start}-${end}/${totalBytes}`;
  }
  return new Response(body.buffer.slice(body.byteOffset, body.byteOffset + body.length) as ArrayBuffer, {
    status: partial ? 206 : 200,
    headers,
  });
});

// ---------- compose / send ----------

app.post('/send', requireUser, async (c) => {
  const u = c.get('user') as SessionUser;
  const body = await c.req.json<{
    from_address_id?: string; to?: string; cc?: string; bcc?: string; subject?: string; text?: string; html?: string;
    identity_id?: string;
    attachments?: { filename?: string; content_type?: string; content_b64?: string }[];
  }>().catch(() => null);
  // 0017 — sending IN a mailbox is a mailbox-level power: the chosen sender
  // mailbox (or the credential's first) must grant compose itself
  if (u.share && !shareCan(u, 'compose', (body?.from_address_id ?? '').trim() || u.share.address_id || null)) {
    return c.json({ ok: false, error: 'forbidden' }, 403);
  }
  // v3.1.2 — the outbox is a metered resource: without a cap, one compromised
  // session (or one over-privileged guest) could pump unlimited mail through
  // the owner's provider account until it gets suspended. 20 / 10 min / IP.
  if (!(await rateLimit(c.env, clientIp(c), 'send', 20))) return c.json({ ok: false, error: 'rate_limited' }, 429);
  const to = clean(body?.to, 120);
  const subject = clean(body?.subject, 200) || '(no subject)';
  const text = typeof body?.text === 'string' ? body.text.slice(0, 100_000) : '';
  const html = typeof body?.html === 'string' ? body.html.slice(0, 300_000) : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return c.json({ ok: false, error: 'invalid_recipient' }, 400);
  if (!text && !html) return c.json({ ok: false, error: 'empty_body' }, 400);

  // v3.2.5 — Cc/Bcc: comma-separated recipient lists, each address
  // validated, ten per field. A bad address is a field-level error the
  // composer shows on the field itself, never a silent drop.
  const splitRcps = (raw: unknown): string[] | null => {
    if (typeof raw !== 'string' || !raw.trim()) return [];
    const list = raw.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
    if (list.length > 10) return null;
    return list.every((a) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a)) ? list : null;
  };
  const cc = splitRcps(body?.cc);
  const bcc = splitRcps(body?.bcc);
  if (cc === null || bcc === null) return c.json({ ok: false, error: 'invalid_recipient' }, 400);

  // v3.2.3 — outgoing attachments caught up with the incoming path and with
  // Gmail: 20 files, 20 MB each, 20 MB per letter (Brevo's own total ceiling).
  // A file over the budget is rejected with
  // attachment_too_big — the composer says so before sending, so this is
  // the server's double-check, not the user's first surprise.
  const MAX_ATT_B64 = 26_666_668;     // ~20 MB raw per file (Gmail's ceiling)
  const MAX_ATT_COUNT = 20;
  const MAX_TOTAL_B64 = 26_666_668;   // ~20 MB raw per letter (Brevo's ceiling)
  const rawAtts = Array.isArray(body?.attachments) ? body!.attachments!.slice(0, MAX_ATT_COUNT) : [];
  const attachments: { filename: string; content_type: string; content_b64: string; size: number }[] = [];
  let totalB64 = 0;
  for (const a of rawAtts) {
    const b64 = typeof a?.content_b64 === 'string' ? a.content_b64.replace(/^data:[^;]*;base64,/, '') : '';
    if (!b64) continue;
    if (!/^[A-Za-z0-9+/=\s]+$/.test(b64) || b64.length > MAX_ATT_B64) return c.json({ ok: false, error: 'attachment_too_big' }, 413);
    totalB64 += b64.length;
    if (totalB64 > MAX_TOTAL_B64) return c.json({ ok: false, error: 'attachment_too_big' }, 413);
    attachments.push({
      filename: clean(a.filename ?? 'attachment', 120) || 'attachment',
      content_type: clean(a.content_type ?? 'application/octet-stream', 80) || 'application/octet-stream',
      content_b64: b64.replace(/\s+/g, ''),
      size: Math.floor(b64.length * 0.75),
    });
  }

  // the guest sends AS one of the shared addresses — the from field is not theirs to pick
  const sendScope = shareScope(u);
  if (sendScope && !sendScope.length) return c.json({ ok: false, error: 'forbidden' }, 403);
  const fromId = sendScope ? (body?.from_address_id && sendScope.includes(body.from_address_id) ? body.from_address_id : sendScope[0]) : (body?.from_address_id ?? '');
  const from = await c.env.DB.prepare('SELECT address FROM addresses WHERE id = ? AND user_id = ?')
    .bind(fromId, u.id).first<{ address: string }>();
  if (!from) return c.json({ ok: false, error: 'invalid_sender' }, 400);

  // v3.3.2 — the sender domain must live in a stored sending identity.
  // This is the provider's own rule: a sender email whose domain the
  // provider never registered is exactly what produced the silent 422
  // "invalid email" wall. Now the answer is said HERE, in one honest
  // sentence, with the domains that CAN send — before the provider is
  // ever called.
  // v3.3.3 — the composer may also NAME the identity: several services can
  // share one domain (two keys, two sender names), and the picker passes
  // the chosen one. The id is honoured only when its domain still matches
  // the mailbox — a stale id falls back to the domain match, never to a
  // cross-domain send.
  const idents = (await getIdentities(c.env)).filter(identUsable);
  if (!idents.length) return c.json({ ok: false, error: 'sending_not_configured' }, 409);
  const mailboxDomain = domainOf(from.address);
  const ident = (body?.identity_id ? idents.find((i) => i.id === body.identity_id) : undefined)
    ?? idents.find((i) => domainOf(i.from_email) === mailboxDomain);
  if (!ident || domainOf(ident.from_email) !== mailboxDomain) {
    return c.json({ ok: false, error: 'domain_not_sending', detail: [...new Set(idents.map((i) => domainOf(i.from_email)))].join(', ') }, 400);
  }

  const res = await sendViaProvider(c.env, {
    to, subject, text, html, replyTo: from.address, cc, bcc,
    attachments: attachments.map(({ filename, content_type, content_b64 }) => ({ filename, content_type, content_b64 })),
  }, ident);
  if (!res.ok) return c.json({ ok: false, error: 'send_failed', detail: res.error }, 502);

  // the message becomes a real row of this account (direction='out') — it
  // opens, searches, files and inspects exactly like received mail, and the
  // dynamic island can point straight at it
  const emailId = uid('eml_');
  const sentHeaders = [
    { k: 'from', v: from.address },
    { k: 'to', v: to },
    ...(cc.length ? [{ k: 'cc', v: cc.join(', ') }] : []),
    ...(bcc.length ? [{ k: 'bcc', v: bcc.join(', ') }] : []),
    { k: 'subject', v: subject },
    { k: 'date', v: new Date().toUTCString() },
    ...(res.id ? [{ k: 'message-id', v: res.id }] : []),
    { k: 'received', v: `by ${ident.provider} (${ident.from_email}) for ${from.address}; composed in Cmail` },
  ];
  try {
    await c.env.DB.prepare(
      `INSERT INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, text_body, html_body, size, is_read, received_at, direction, headers, provider)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'out', ?, ?)`
    ).bind(
      emailId, fromId, u.id, from.address, to, subject,
      (typeof body?.text === 'string' ? body.text : '').slice(0, 180) || '(no preview)',
      text.slice(0, 400_000), html.slice(0, 900_000),
      text.length + html.length + attachments.reduce((n, a) => n + a.size, 0), now(),
      JSON.stringify(sentHeaders).slice(0, 24_000),
      ident.provider,
    ).run();
    // the sent copy carries its own attachments — inline for the small,
    // chunked for the big (0014); the reader lists them and the download
    // endpoint serves them exactly like received mail. A storage hiccup
    // never un-sends the letter: the sent row stays, the file shows as
    // refused if its payload could not land.
    for (const a of attachments) {
      const attId = uid('att_');
      try {
        if (a.content_b64.length <= 900_000) {
          await c.env.DB.prepare(
            'INSERT INTO attachments (id, email_id, filename, content_type, size, content_b64, chunks, content_id) VALUES (?, ?, ?, ?, ?, ?, 0, NULL)'
          ).bind(attId, emailId, a.filename, a.content_type, a.size, a.content_b64).run();
        } else {
          const CHUNK_B64 = 1_200_000;
          await c.env.DB.prepare(
            'INSERT INTO attachments (id, email_id, filename, content_type, size, content_b64, chunks, content_id) VALUES (?, ?, ?, ?, ?, NULL, ?, NULL)'
          ).bind(attId, emailId, a.filename, a.content_type, a.size, Math.ceil(a.content_b64.length / CHUNK_B64)).run();
          // one batch instead of ~17 sequential round-trips per 20 MB file
          const stmts: D1PreparedStatement[] = [];
          for (let i = 0, off = 0; off < a.content_b64.length; i++, off += CHUNK_B64) {
            stmts.push(c.env.DB.prepare('INSERT INTO attachment_chunks (att_id, idx, data) VALUES (?, ?, ?)').bind(attId, i, a.content_b64.slice(off, off + CHUNK_B64)));
          }
          await c.env.DB.batch(stmts);
        }
      } catch {
        // pre-0014 database: the old single-row shape, best effort
        try {
          await c.env.DB.prepare(
            'INSERT INTO attachments (id, email_id, filename, content_type, size, content_b64) VALUES (?, ?, ?, ?, ?, ?)'
          ).bind(attId, emailId, a.filename, a.content_type, a.size, a.content_b64.length <= 900_000 ? a.content_b64 : null).run();
        } catch { /* the sent mail itself already left */ }
      }
    }
  } catch { /* an older schema without direction must never fail a sent mail */ }

  return c.json({ ok: true, id: emailId });
});

export default app;
