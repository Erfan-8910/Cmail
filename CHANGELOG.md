# Changelog

Every release of Cmail, newest first. The human stories live in
[README.md](README.md#whats-new-in-328) and [README.fa.md](README.fa.md);
this file is the ledger.

## 3.2.8 — 2026-12-07

**Chrome speaks, the bell rings, and every player gets new clothes.** The
attention release: click-through Chrome notifications, the admin's system
bell with the event log, the cursor wardrobe, and the polish round for every
player — live spectrum in the audio window, a full custom video player, the
lightbox filmstrip.

### Notifications (Settings → اعلان‌ها)
- Chrome notifications end to end: the keepalive detects the arrival, the
  service worker at `/sw.js` shows the system notification (sender +
  subject) and `notificationclick` focuses the living window with the deep
  link (`#/mail/m/<id>`) or opens a fresh one
- the settings room speaks honestly in every state: granted / denied (with
  the way back via the browser's site settings) / not asked yet / unsupported
- background-only default: the on-screen inbox announces through its own
  island and Chrome stays quiet; a test notification exercises the whole pipe
- registration happens quietly at boot for already-opted-in sessions

### The system bell (admin)
- migration 0016 `events` table + `logEvent()` fire-and-forget writers:
  `mail_in` (emailin), `temp_expired` + `retention` + `pruneEvents`
  (scheduledCleanup), storage cleanup/full transitions (ensureRoom, and the
  manual `/api/storage/clean` now rings too)
- `GET /api/admin/bell` — latest 30 events, the unseen count (time-based on
  `bell_seen_at`), the live storage gauge, cron + mail heartbeats;
  `POST /api/admin/bell/seen`; both admin-gated (403 for guests, in the
  security matrix)
- frontend `bell.js`: the pillbar bell with badge + sway, a glass panel
  (gauges + feed), one poll a minute while signed in, click-through
  navigation per event, retired on logout

### The cursor wardrobe
- Settings → Appearance grew a cursor card: default + six designs (glass
  orb, heart, star, paw, gem, comet), each with main + hand faces drawn as
  inline SVG data URIs, hotspots per shape
- applies before first paint (no flicker), persisted in localStorage,
  I-beam stays native for text fields, hand face for pressables

### Players
- audio window: a live 48-bar WebAudio spectrum behind the disc (wired only
  under real user activation — a suspended context can never stall the
  element), the now-row's bars ride the same data; loop key off/all/one;
  volume and speed persist across the session
- video player rebuilt: custom glass bar — commit-on-release seek with the
  buffered trail, fa-digit clocks, big center play, ±10 skippers, speed
  cycling, volume with mute memory, PiP, true fullscreen, keyboard
  (Space · ←/→ · M · F); resume memory kept
- lightbox: filmstrip rail with the live thumb and honest zoom counter

### Docs & release
- README.md / README.fa.md: the 3.2.8 story on top, 3.2.6 folded into
  details, fresh screenshots (bell, notifications, player window with the
  spectrum, lightbox filmstrip, video player, cursor wardrobe) in both
  languages, download links → v3.2.8
- tests: test-v328.mjs (28 checks), security matrix +2 (bell gates) → 113

Tests: `tsc` clean · i18n parity 1034/1034 · security matrix 113/113 ·
v3.2 22/22 · v3.2.2 29/29 · v3.2.3 14/14 · v3.2.5 47/47 · v3.2.6 22/22 ·
v3.2.8 28/28

## 3.2.6 — 2026-12-03

**The player becomes a window, and every number learns the truth.** The
media release: a top-anchored expandable player, a stutter-free seek, the
honest download pipeline, professional video playback, a gesturing lightbox,
the opened-mailbox unread badge, and the end-of-row send key.

### Player (the Climind-W window)
- the bar descends from the TOP edge under the pill bar (was: risen from the
  bottom); the identity block is the expand key and unfolds a full player
  window — spinning vinyl disc, visible queue with the playing row lit,
  comet-knob seek rail, elapsed/remaining clocks, volume · speed · download
  · collapse
- seek is commit-on-release: fill/knob/clock preview under the finger, the
  stream jumps once on the pointer-up (the per-move `currentTime` storm that
  stuttered is gone); the paint loop is a rAF clock instead of the 4 Hz
  `timeupdate` drip; the rail draws the buffered trail
- the rail is direction-aware now: RTL mirrors the fill and the drag
  (3.2.5 dragged the song backwards in Persian)
- keyboard: Space toggles, ←/→ scrub ±5 s, Esc folds the window first and
  closes the bar second; speed + volume stay in sync between bar and window;
  the error-once flag resets per track
- `setPointerCapture` guarded (a synthetic/vanished pointer can no longer
  kill the seek); drag listeners ride the window so the drag survives
  leaving the rail

### Fixed (correctness)
- **the useless download is dead**: every download rides one pipeline
  (`dl.js`) — authenticated fetch, ok + content-type guard (a dead session
  becomes an honest "sign in again" toast, never a saved error body), the
  name from RFC 5987 content-disposition with a content-type extension
  fallback, object-URL save, size toast; applied to the player, the
  attachment cards, the lightbox and the video/pdf/text viewers
- the unread badge beside the mail pill wore the SUM of every account's
  unread: `/api/auth/me` now accepts `?address_id`, scoped to the opened
  mailbox (ownership-verified; foreign scope falls back user-wide; share
  guests scope inside their own set), and the count is incoming-only —
  a legacy unread outgoing row can never join; the keepalive, the reader
  and the switcher all speak the same scope
- the compose send key crossed to the END of the reading direction
  (right edge in LTR, left edge in RTL — the messenger muscle memory) and
  the paper plane mirrors itself in RTL

### Added
- **the video player**: video attachment cards wear a real frame (range-
  request preview), the viewer grew ±10 s skippers, speed cycling,
  fullscreen, picture-in-picture (desktop), the honest download, and the
  film remembers its resume position
- **the lightbox grew hands**: pinch zoom, double-tap zoom, one-finger pan
  while zoomed, swipe to flip, wheel zoom on desktop, neighbour preloading
- the attachment-card download became a pipeline button; the video card
  carries its own corner download

### Polish
- the mobile pass at 320–400 px: inbox rows, reader, compose sheet,
  settings room, attachment grid, video card, the player fold and the
  expanded window all re-fitted; the FAB/toasts no longer climb above the
  player (it hangs from the top now)
- the expanded window honours `prefers-reduced-motion` (spin, aurora and
  transitions collapse to instant)
- the TOTP drift E2E step was boundary-flaky (a code computed inside the
  last second of a window skipped two windows ahead); the suite now targets
  exactly one step ahead

### Tests
- new `scripts/test-v326.mjs` — 22 checks: the scoped unread counter (owner
  scope, foreign fallback, share guest), download discipline (RFC 5987
  Persian names, active-type neutralization, byte-exact ranges, the 401
  that is never a file)
- `scripts/run-all-326.sh` — the full regression cycle on fresh servers:
  security 111/111 · v3.2 22/22 · v3.2.2 29/29 · v3.2.3 14/14 · v3.2.5
  47/47 · v3.2.6 22/22 · i18n parity 985/985 · `tsc` clean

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
