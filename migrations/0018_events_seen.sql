-- ============================================================================
--  Cmail migration 0018 — the bell learns per-row manners
-- ----------------------------------------------------------------------------
--  The event log was read as a stream: one global "seen" timestamp judged
--  every row the same way. Managing a busy bell was all-or-nothing.
--
--  events.seen — 0 = new (counts into the badge), 1 = the admin took it in
--  (one row, a whole page, or the "clear the badge" button). Rows keep their
--  own truth, the 200-row prune still stands, and an install that has not
--  run this migration yet simply records nothing special — every read
--  treats the missing column as "seen", exactly yesterday's behavior.
--
--  CLI users:  npx wrangler d1 migrations apply cmail-db --remote
-- ============================================================================

ALTER TABLE events ADD COLUMN seen INTEGER NOT NULL DEFAULT 0;
