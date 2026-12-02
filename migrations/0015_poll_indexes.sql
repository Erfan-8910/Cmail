-- ============================================================================
--  Cmail migration 0015 — the poll path stops scanning
-- ----------------------------------------------------------------------------
--  /api/auth/me is the one endpoint every open tab polls (keepalive, boot,
--  lock repaint). It counts user-level facts — unread, starred, noted — and
--  until now every one of those COUNTs walked the user's (user_id,
--  received_at) range and filtered row by row, because the only read-state
--  index led with address_id (idx_emails_unread = address_id, is_read), a
--  shape the per-mailbox list needs but the per-user counters can't seek.
--
--  Three narrow indexes give every poll-count its own seek path:
--    · (user_id, is_read)   — unread badge, mark-all-read sweeps
--    · (user_id, starred)   — the starred rail count
--    · (user_id, has_note)  — the noted rail count
--
--  Idempotent: IF NOT EXISTS everywhere, safe to re-run, safe on a database
--  that already has them. The health panel detects the missing columns or
--  tables of any install, and Repair replays index DDL idempotently (v3.2.5
--  teaches it to see index drift too).
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_emails_user_unread  ON emails(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_emails_user_starred ON emails(user_id, starred);
CREATE INDEX IF NOT EXISTS idx_emails_user_note    ON emails(user_id, has_note);
