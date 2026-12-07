// Cmail — the bell's event log (v3.2.8).
//
// One small table (0015) is the system's memory of the moments that matter:
// a letter landed, a temp inbox expired, retention swept old mail away, the
// auto-clean stepped in for the disk. The health panel shows the CURRENT
// state; this log keeps the MOMENTS — the admin bell reads it, newest first,
// and the hourly cron prunes it so a log can never become the disk's own
// bloat.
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
};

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
    const { results } = await env.DB.prepare(
      'SELECT id, kind, data, created_at FROM events WHERE created_at > ? ORDER BY created_at DESC LIMIT ?'
    ).bind(since, limit).all<EventRow>();
    return results ?? [];
  } catch {
    return [];
  }
}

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
