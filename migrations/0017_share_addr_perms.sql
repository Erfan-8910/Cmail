-- ============================================================================
--  Cmail migration 0017 — per-mailbox permissions (the finer hand)
-- ----------------------------------------------------------------------------
--  Until now a credential carried ONE set of permissions (read, star,
--  archive, delete, compose, notes) that applied to every mailbox it could
--  open. Real life is finer: a guest may sweep the noise mailbox freely
--  while the important one stays strictly read-only.
--
--  share_addresses.perms — a comma list, or NULL for "inherit the
--  credential's own set". The server resolves the mailbox row first and
--  only falls back to the share-level perms when no per-mailbox set exists;
--  'read' stays the floor everywhere. Nothing else changes: a database
--  without this column behaves exactly as before (the resolve is wrapped,
--  never fatal).
--
--  CLI users:  npx wrangler d1 migrations apply cmail-db --remote
-- ============================================================================

ALTER TABLE share_addresses ADD COLUMN perms TEXT;
