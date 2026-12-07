-- ============================================================================
--  Cmail migration 0016 — the bell's event log
-- ----------------------------------------------------------------------------
--  The admin bell needs something to ring ABOUT. Until now every system
--  fact (a letter landed, a temp inbox expired, retention swept, the
--  auto-clean stepped in) happened silently inside the worker — the health
--  panel could show the CURRENT state, but the moments themselves were
--  never recorded anywhere.
--
--  This table is that memory: one small row per moment, newest first in
--  the panel, pruned by the hourly cron (the newest 200 rows live, the
--  rest leave — a log must never become the disk's own bloat).
--
--  Every write degrades gracefully: an install that has not run this
--  migration yet simply records nothing — mail delivery never bounces
--  over bookkeeping (rule zero).
--
--  CLI users:  npx wrangler d1 migrations apply cmail-db --remote
-- ============================================================================

CREATE TABLE IF NOT EXISTS events (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,
  data       TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_time ON events(created_at);
