// Cmail — the bell's event log (v3.2.8, row manners in v3.2.9).
//
// One small table (0015) is the system's memory of the moments that matter:
// a letter landed, a temp inbox expired, retention swept old mail away, the
// auto-clean stepped in for the disk. The health panel shows the CURRENT
// state; this log keeps the MOMENTS — the admin bell reads it, newest first,
// and the hourly cron prunes it so a log can never become the disk's own
// bloat.
//
// v3.2.9 (0018) — the log learns per-row manners: each row carries its own
// `seen` bit, so the bell can mark one line as read, delete one line, or
// clear the whole feed without touching the others. Every read below
// degrades gracefully: a database without the column answers with
// `seen = 1` for everything — exactly the old seen-everything behavior.
//
// Rule zero applies here too: every write is fire-and-forget. An install
// that has not run 0015 yet simply records nothing — a lost log line must
// never bounce real mail.
import type { Env } from './util';
import { uid, now } from './util';

export type EventKind =
  | 'mail_in'        // a letter landed (who, what, where)
  | 'temp_expired'   // the cron swept expired temp inboxes away
  | 'retention'      // retention deleted old letters
  | 'storage';       // the auto-clean freed room / the disk hit the ceiling

export type EventRow = {
  id: string;
  kind: EventKind | string;
  data: string;
  created_at: number;
  seen?: number;
};

// does the log carry the 0018 column? (queried once, then remembered —
// an install that has not migrated yet must never see a hard error)
let seenCol: boolean | null = null;
async function hasSeenCol(env: Env): Promise<boolean> {
  if (seenCol !== null) return seenCol;
  try {
    const info = await env.DB.prepare('PRAGMA table_info(events)').all<{ name: string }>();
    seenCol = (info.results ?? []).some((r) => r.name === 'seen');
  } catch { seenCol = false; }
  return seenCol;
}

// record a moment — never throws into the caller's path
export async function logEvent(env: Env, kind: EventKind, data: Record<string, unknown> = {}): Promise<void> {
  try {
    await env.DB.prepare('INSERT INTO events (id, kind, data, created_at) VALUES (?, ?, ?, ?)')
      .bind(uid('evt_'), kind, JSON.stringify(data).slice(0, 1800), now()).run();
  } catch { /* pre-0015 database — bookkeeping stays silent */ }
}

// the bell's feed: newest first, capped. `since` = 0 gives everything kept.
export async function listEvents(env: Env, since: number, limit = 30): Promise<EventRow[]> {
  try {
    if (await hasSeenCol(env)) {
      const { results } = await env.DB.prepare(
        'SELECT id, kind, data, created_at, seen FROM events WHERE created_at > ? ORDER BY created_at DESC LIMIT ?'
      ).bind(since, limit).all<EventRow>();
      return results ?? [];
    }
    const { results } = await env.DB.prepare(
      'SELECT id, kind, data, created_at FROM events WHERE created_at > ? ORDER BY created_at DESC LIMIT ?'
    ).bind(since, limit).all<EventRow>();
    return (results ?? []).map((r) => ({ ...r, seen: 1 }));
  } catch {
    return [];
  }
}

// the badge's truth: rows the admin has not taken in yet (0018). A database
// without the column reports zero — the old bell_seen_at flow still exists
// as the fallback in the route, so nothing double-counts.
export async function countUnseenEvents(env: Env): Promise<number> {
  try {
    if (!(await hasSeenCol(env))) return -1; // caller falls back to bell_seen_at
    const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM events WHERE seen = 0')
      .first<{ n: number }>();
    return row?.n ?? 0;
  } catch {
    return -1;
  }
}

// one row, a whole page or the whole feed — the admin takes them in
export async function markEventsSeen(env: Env, ids: string[] | null): Promise<number> {
  try {
    if (!(await hasSeenCol(env))) return 0;
    if (ids) {
      if (!ids.length) return 0;
      const ph = ids.map(() => '?').join(',');
      const r = await env.DB.prepare(`UPDATE events SET seen = 1 WHERE seen = 0 AND id IN (${ph})`)
        .bind(...ids).run();
      return r.meta?.changes ?? 0;
    }
    const r = await env.DB.prepare('UPDATE events SET seen = 1 WHERE seen = 0').run();
    return r.meta?.changes ?? 0;
  } catch { return 0; }
}

// one row leaves the log by the admin's own hand
export async function deleteEvent(env: Env, id: string): Promise<boolean> {
  try {
    const r = await env.DB.prepare('DELETE FROM events WHERE id = ?').bind(id).run();
    return (r.meta?.changes ?? 0) > 0;
  } catch { return false; }
}

// the whole feed leaves — a fresh page for a fresh mind
export async function clearEvents(env: Env): Promise<number> {
  try {
    const r = await env.DB.prepare('DELETE FROM events').run();
    return r.meta?.changes ?? 0;
  } catch { return 0; }
}

// the legacy count: everything after a timestamp (the pre-0018 badge math,
// still the fallback for databases the migration has not reached yet)
export async function countEventsSince(env: Env, since: number): Promise<number> {
  try {
    const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM events WHERE created_at > ?')
      .bind(since).first<{ n: number }>();
    return row?.n ?? 0;
  } catch {
    return 0;
  }
}

// the cron's broom: the newest 200 rows live, everything older leaves
export async function pruneEvents(env: Env): Promise<void> {
  try {
    await env.DB.prepare(
      'DELETE FROM events WHERE id NOT IN (SELECT id FROM events ORDER BY created_at DESC LIMIT 200)'
    ).run();
  } catch { /* cosmetic only */ }
}
