# Changelog

Every release of Cmail, newest first. The human stories live in
[README.md](README.md#whats-new-in-325) and [README.fa.md](README.fa.md);
this file is the ledger.

## 3.2.5 — 2026-12-03

**Stability, speed, and a Gmail-grade inbox.** The full pre-release audit
(`AUDIT.md`) — every layout bug, race, leaked listener, slow query and hang,
each with its root cause — became the work list, and it is all resolved or
consciously deferred with reasons written down.

### Fixed (correctness)
- `drawBar` crashed on non-inbox cuts (`visible` vs `vis`) and faked a
  "load failed" page after address creation
- ⌘K mail results opened the inbox instead of the letter (`#/mail/:id` vs
  the reader's `#/mail/m/:id`)
- switching accounts while reading kept the old account's letter on screen —
  the reader route is now left, all caches retire, and the reader refuses
  another account's letter at the door
- the audio player was force-closed on every navigation although it is
  mounted outside the router
- stale reader renders could hand the player another letter's playlist
- settings re-rendered themselves over a different view after navigation
- outbound mail silently carried only the first 4 of up to 20 attachments
  (the provider slice was never updated when the budget rose in 3.2.3)
- the domain wizard's step highlight silently lost its accent
  (`--line/--text/--accent` were referenced but never defined)
- `setTheme`-adjacent dead selectors and the `.tbl` min-width conflict
- `update-check` used the raw env var, so dashboard-paste installs never
  saw updates

### Stability & leaks
- fetch layer: signal passthrough + 45 s read ceiling (hung GETs can no
  longer pin the progress bar forever)
- account switcher / dropdown / context-menu listeners retire with their
  menus; `.ctxmenu` joins the navigation sweep
- vault: ONE shared code refresher instead of one 1 s poller per card;
  racing vault loads carry a seq token
- caches: `listCache` is a bounded LRU; logout and the privacy wipe clear
  every identity cache; the keepalive stops on logout and skips hidden tabs

### Speed
- inbox pages: offset-based infinite scroll ("Older mail" sentinel); deep
  scroll survives background refreshes (fresh page merges on top)
- sidebar counters speak server truth (list total, address unread, honest
  "+"); `COUNT(*)` runs on page 0 only
- attachments: HTTP Range support (206/416, chunk-exact byte offsets) —
  only the touched chunks decode; audio/video can seek
- vault list lost its 1+N secret re-query; `/me` batches its counters and
  ships starred/noted; domains list reads `addresses.last_mail_at` instead
  of joining the whole emails table; chunk inserts ride `DB.batch()`
- migration 0015: `(user_id, is_read)` / `(user_id, starred)` /
  `(user_id, has_note)` seek paths for every poll-count

### Added
- search operators: `from: to: subject: text: folder: has:attachment
  is:unread is:read is:starred before: after:` + wildcard escaping + a
  server-side `folder=` filter
- mark-all-read (permission- and scope-guarded)
- undo: optimistic single + bulk delete with a 6 s undo window; optimistic
  read/unread
- shortcuts: `#`, `r`, `c`, `e` (auto-created per-account Archive), `?`
  shortcut sheet
- player: survives navigation; Media Session API (metadata + hardware
  keys); honest error toast
- compose: Cc/Bcc (validated, rides Brevo/Resend + sent-copy headers);
  per-account signatures; templates — all persisted server-side
  (owner-only endpoints, registered before `/:id`)
- domain diagnostics: deterministic findings computed from real rows, each
  stating the exact fix; rendered in the domain dossier with the live DNS
  verdicts
- settings: sticky desktop section rail with per-section descriptions,
  live card search, reset-appearance; two premium palettes (Orchid, Sand)
- design: sticky compose send row with visualViewport `--kb-h` +
  `interactive-widget=resizes-content`; AA-contrast fixes (faint text,
  ribbon chip, attachment glyph ink); player safe-area + landscape fold +
  `body.has-player` chrome lifting; `@media print` safety net

### Tests
`tsc` clean · i18n parity 975/975 · security matrix 111/111 · v3.2 suite
22/22 · v3.2.2 suite 29/29 · v3.2.3 suite 14/14 · **new v3.2.5 suite 47/47**
(search operators, escaping, folder filter, read-all, signatures/templates,
byte-exact ranged reads, Cc/Bcc gates, diagnostics rules).

### Deferred (with reasons)
- conversation grouping — the flat list is a deliberate product decision;
  revisit after 3.2.5
- inbound Message-ID dedupe — keeps the migration surface minimal for
  in-place upgrades; provider retries duplicating a letter remain possible
- full streaming decoder — single-Range support ships instead
- list virtualization — the 80-row window + paging makes it unnecessary today

## 3.2.3 — 2026-11-26
Attachment budget raised to Gmail's ceiling (20 files × 20 MB, 20 MB per
letter) with honest refused-file rows; cid images render in the letter and
in print; the audio player rebuilt the Climind-W way (risen bar, aurora,
equalizer, playlist); the animated storage fuel gauge; one honest "storage
used" number.

## 3.2.2 — 2026-11-25
Chunked attachment storage (migration 0014), the attachment studio with
inline discipline, the storage endpoints and quota flow.

## 3.2.0 — 2026-11-22
The paper release: print studio, official seal, print identity.

## 3.1.x — the security legacy
Server-owned session lock (3.1.1), the share suspension wall and sealed
secrets (3.1.0), the hardened gate (3.1.2/3.1.3).
