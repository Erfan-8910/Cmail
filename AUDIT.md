# Cmail 3.2.5 — Pre-release Audit

Audit performed at the start of the 3.2.5 cycle, against `main` @ `bee7329` (3.2.3).
Scope: `src/` (worker + routes), the build flow, `schema.sql` + `migrations/`, `public/assets/js/**`,
`public/assets/css/app.css`, `scripts/` (build, tests), `docs/`. Method: full read of every route file,
the router/shell, the mail view, the player and print pipelines, and the whole stylesheet, cross-checked
against the E2E/security suites.

Severity: **H** blocks the release · **M** should land in 3.2.5 · **L** nice-to-have / may be deferred.

---

## A. Correctness bugs (crash / broken feature)

| # | Where | What | Root cause | Fix | Sev |
|---|---|---|---|---|---|
| A1 | `public/assets/js/views/mail.js:637` (`drawBar`) | `ReferenceError: visible is not defined` when a non-inbox box (starred/unread/sent/folder cut) has nothing selected → toolbar count throws → `loadEmails` catch paints a **false "load failed"** page and aborts the flow after address creation | the branch uses `visible` while only `vis` exists | use `vis.length` | H |
| A2 | `public/assets/js/cmdk.js:207` | ⌘K email results open the **inbox**, not the letter: `location.hash = '#/mail/${em.id}'` but the reader route is `#/mail/m/:id` (`mail.js:95` only honors args starting `m/`) | route shape mismatch | hash to `#/mail/m/${id}` | H |
| A3 | `src/emailout.ts:46` | Outbound mail carries only the **first 4 attachments** (`.slice(0,4)`) while compose/server accept 20 — files 5–20 are stored and charged but **silently never delivered** | provider payload cap left at the v3.1 value when the budget rose in 3.2.3 | slice to `MAX_ATT_COUNT`, surface per-file provider errors | H |
| A4 | `public/assets/js/app.js:473-475` + `mail.js:93-95` | **Switching accounts while reading a letter keeps the old account's letter on screen** — `switchAccount` re-runs `route()` when `page === 'mail'`, and `#/mail/m/:id` is still `page: 'mail'`, so the same reader re-renders; no `address_id` ownership check anywhere in the reader | route-level guard misses the reader sub-route | on switch always leave the mail route (`#/mail`), clear open-message state + caches; add a reader-side `address_id` guard; regression-test both | H |
| A5 | `public/assets/js/views/mail.js:1862` | The audio player is **force-closed on every navigation** (`hashchange → closePlayer()`) although it is mounted outside the router precisely to survive navigation | leftover from pre-persistent-player era | only close the lightbox on hashchange; retire the player on `cmail:wipe-private`/logout | H |
| A6 | `public/assets/js/views/mail.js:1358-1408` | Reader renders have **no stale-render token**; a slow letter can keep painting into a detached node and overwrite `lastPlaylist`/`lastReaderPeer`, so a later song can inherit the **stale letter's queue** | module state written after unguarded awaits | `readerSeq` token + bail after each await; only set player state when current | M |
| A7 | `public/assets/js/views/settings.js:220,343,368,728` | Post-await `renderSettings(app)` re-renders **bypass the router token** — navigating during a request repaints settings over the new view | direct call skips `routeSeq` | dispatch the existing `cmail:rerender` event / check the current route first | M |
| A8 | `public/assets/js/views/vault.js:152-167` | Two in-flight vault `load()`s (account switch) resolve out of order; last writer wins regardless of the current account | no seq counter | `vaultSeq` token | M |
| A9 | `src/routes/emails.ts:63-67` | Search: `%`/`_` in the query are **not escaped**, so `100%` matches everything; `to_addr` and body are never searched | leading-wildcard LIKE built from raw input | escape `%`/`_` + operator parser (D2) | M |
| A10 | `public/assets/js/mail.js` reply path (`useSaved` gate, `:1893`) | Starting a reply **silently discards** a saved draft | `useSaved` requires no prefill | stash the reply prefill and offer draft restore | M |

## B. Leaks / races / hygiene

| # | Where | What | Root cause | Fix | Sev |
|---|---|---|---|---|---|
| B1 | `app.js:560-562` | Account-switcher stacks a document-level `click` listener per open (`off` is never removed by `closeSwitcher`) | removal only on the next stray click | store `off`, remove it in `closeSwitcher`, register in `liveClosers` | M |
| B2 | `ui.js:429,449-452` | Dropdown menu-item clicks call bare `menu.remove()` without unwinding the document/resize listeners | `close()` not used on the item path | item onclick calls `close()`; register `close` in `liveClosers` | M |
| B3 | `mail.js:1228-1231` + `ui.js:365-370` | `.ctxmenu` window listeners survive navigation — `closeAllOverlays()` sweeps `.menu--float/.acct-menu/.glyph-picker-wrap` but not the ctx menu | sweep list outdated | add `.ctxmenu` + call `closeCtxMenu()` on navigation | M |
| B4 | `vault.js:315-327` | **Per-card 1s pollers**: every TOTP card runs its own interval; near expiry N cards fire N identical `/api/totp/codes` in the same second | per-render interval design | one module-level 1s ticker refreshing expired codes once | M |
| B5 | `api.js:52-61` | **No AbortController, no fetch timeout** anywhere — a hung worker leaves the progress bar / slow-strip painted forever; views cannot cancel on teardown | shared `request()` has no signal | `signal` passthrough + default `AbortSignal.timeout(20s)` | M |
| B6 | `app.js:446-447`, `mail.js:80`, `cmdk.js:253`, `mail.js:24` | Logout does not clear `acctCache`, `listCache`, cmdk email groups, or the module `emails` array — the next login on the same tab can see the previous user's cached rows for ≤30 s | logout only nulls `state.user` | clear all caches on `cmail:unauthorized` / `cmail:wipe-private`; cap `listCache` (LRU ≈20 keys) | M |
| B7 | `app.js:744` | `console.log('[hashchange event]')` fires on every navigation | debug leftover | remove | L |
| B8 | `app.js:640-675` | Global 20 s keepalive never torn down (single instance, no stack — guarded) | module singleton | stop on `cmail:unauthorized`; skip when `document.hidden` | L |
| B9 | `gate.js:562-583` | Re-entering `renderGate` (language switch) double-fires the 1 s re-check for one tick | per-render local timer | hoist timer, clear at entry | L |

## C. Speed / data access

| # | Where | What | Root cause | Fix | Sev |
|---|---|---|---|---|---|
| C1 | `mail.js:798-801` vs `emails.ts:41-42` | Inbox is **hard-capped at the newest 80 mails**; the server supports `offset` but the UI never pages — mail #81+ is unreachable except via search | UI never implemented paging | offset-based **infinite scroll** ("load older" via IntersectionObserver); keep 80-row window | H |
| C2 | `mail.js:275-281,311-313` | Sidebar counters computed from the 80-row window → disagree with the shell unread badge on big mailboxes | client-side counting over the slice | use server `total` + `/me` summary counters | M |
| C3 | `src/routes/totp.ts:130-148` | Vault list is a real N+1: list SELECT omits `secret_enc`, then re-queries **per entry** to decrypt | deliberate column omission without a batch | include `secret_enc` in the owner-scoped list SELECT, decrypt in the map | M-H |
| C4 | `src/routes/auth.ts:53-55`, `emails.ts:107-109` | `/api/auth/me` (polled) counts `user_id AND is_read/starred/has_note` with **no matching index** (`idx_emails_unread` leads with `address_id`) — scans the user range per poll | missing index | migration 0015: `(user_id, is_read WHERE is_read=0)` partial + `(user_id, starred)`, `(user_id, has_note)`; batch the three `/me` queries | M |
| C5 | `src/routes/addresses.ts:30-36` | Domain list aggregates `MAX(e.received_at)` over a `domains→addresses→emails` join (full emails scan) on every call although `addresses.last_mail_at` already exists | legacy query predating the column | aggregate `MAX(a.last_mail_at)` | M |
| C6 | `src/routes/emails.ts:89-90` | `COUNT(*)` with the same LIKE filter runs on **every** list request | total needed only for a display counter | keep for page 1, skip on offset>0 pages | L |
| C7 | `src/routes/emails.ts:287-323` | Chunked attachments are fully reassembled + decoded per request (~27 MB string ops for a 20 MB song); **no `Range` support** → audio/video seeking impossible, every preview re-downloads whole | decode-then-return design | stream decoded chunks; honor single `Range` requests for ≥1 MB payloads | M |
| C8 | `src/routes/emails.ts:136-152`, `auth.ts:53-71`, `share.ts:58-65`, chunk INSERT loops `emails.ts:428-431`/`emailin.ts:182-185` | Sequential awaits that belong in `DB.batch()` | incremental growth | batch the reader fan-out, `/me` trio, share writes, chunk inserts | L |
| C9 | `src/routes/addresses.ts:21` | `SELECT *` pulls domain lifecycle internals into every admin domains response | convenience | explicit column list | L |
| C10 | `src/stats.ts`, `src/usage.ts` | Dead modules INSERTing into `mailbox_stats`/`usage_daily` — **tables that exist in no migration/schema**; nothing imports them | abandoned denormalized-counter design | delete both files | M |

## D. Features (gaps the release must close)

| # | Area | Status today | Plan |
|---|---|---|---|
| D1 | Search operators | single `q` → 4-column leading-wildcard LIKE, no operators, no body search | server-side parser: `from: to: subject: has:attachment is:unread is:starred before: after: folder:` + escaped free terms; expose server `folder` filter; hint in UI + docs; E2E tests | 
| D2 | Bulk inbox tools | shift-range select ❌, select-all exists, mark-all-read ❌ | shift-range selection + **mark all read** endpoint + button |
| D3 | Undo | none; delete is confirm + server wait (hard delete) | optimistic delete + **undo toast** with deferred execution (API fires after 6 s unless undone) for single + bulk |
| D4 | Shortcuts | j/k, Enter/o, x, s, /, Esc exist | add `#` delete, `r` reply, `c` compose, `e` archive (auto-created per-account Archive folder), `?` shortcuts help dialog; document in help view |
| D5 | Player | dies on navigation (A5); no Media Session; silent `error` | persistent player + **Media Session API** (metadata, play/pause/seek handlers) + honest error chip |
| D6 | Attachments UI | chips + thumbnails + lightbox (images) + audio player exist; **PDF inline preview missing**; no download-all | inline PDF viewer (sandboxed iframe, inline-whitelisted `application/pdf` with `default-src 'none'` CSP), download-all as sequential saves |
| D7 | PDF export | print studio already builds an A4 doc (Vazirmatn, letterhead, gallery strip, honest refused-attachment line) | keep; add page numbers if absent; dead i18n keys `pdfExport/pdfPreparing/pdfOpenFail` retired or reused |
| D8 | Compose | draft autosave (localStorage), from-selector, drag-drop, chips+meter, Ctrl/⌘+Enter, reply-quote | add **Cc/Bcc** (backend passthrough), **per-address signatures** + **templates** (server-side settings KV), keep plain-text mode |
| D9 | Domain details | generic lifecycle trail; DoH dns-check exists (admin) | deterministic **diagnostics** endpoint computed from real rows (status/stage/verification/catch-all/addresses/last_mail/MX) — every message states the finding + the exact fix; bilingual; rule tests |
| D10 | Conversation grouping | absent (flat list by design, per v2.9 rebuild) | **deferred** — flat list is a deliberate product decision; revisit after 3.2.5 |

## E. Layout & design

| # | Where | What | Fix | Sev |
|---|---|---|---|---|
| E1 | `app.css:3036-3045`, `mail.js:2011` | Compose footer (send row) is a plain flex row **inside the scrolling modal** — not sticky; on iOS the Send button ends up behind the keyboard (zero `visualViewport` usage app-wide, no `interactive-widget` meta) | sticky `.compose__foot` w/ glass backdrop + `visualViewport → --kb-h` padding + `interactive-widget=resizes-content` | H |
| E2 | `app.css:4051,4175-4179` vs `:1216,1723` | Player (z 760) covers the compose FAB (z 80), toasts (z 300) and landscape tabbar; desktop bar ignores safe-area | `body.has-player` lifts FAB/toast offsets; `bottom: max(12px, env(safe-area-inset-bottom))`; landscape fold into two rows ≤480px height | H |
| E3 | `app.css:1476-1480, 3986-3988, 67, 101` | Light-theme contrast failures: `.ab-ribbon__chip` ≈1.3:1, attachment glyph pastels ≈2:1, `--faint` meta ≈2.2:1 | compute chip/glyph ink via `color-mix(…var(--fg))`; raise light `--faint` | M |
| E4 | `app.css:3011-3019` + `domains.js:85-92` | Compose inputs kill the focus ring (`outline:none;box-shadow:none` beats `:focus-visible`); `.switch` toggles are unfocusable `<div>`s | scope resets to pointer; switches become `<button role="switch">` | M |
| E5 | `app.css:1402, 2533-2567` | `var(--line)`, `var(--text)`, `var(--accent)` are **undefined** — domain-wizard step highlight silently loses its accent | alias tokens (`--line→--stroke`, `--text→--fg`, `--accent→--acc`) | M |
| E6 | `app.css:234` | `--liquid-blur` referenced but never defined | define the token on `:root` | L |
| E7 | token debt | 12 distinct backdrop-blur values, 21 transition durations, ~70 hard-coded shadows, 213 hard-coded radii; `--speed`, `--sidebar-w`, `--topbar-h` defined but dead; no spacing/z scales | define `--blur-1..3`, `--dur-1..3`, `--z-*` scales; migrate the most-repeated values; delete dead tokens | M |
| E8 | `app.css:2031-2139, 2102-2104, 3454-3455` | Dead responsive layer: `.main .view` ×5, `.topbar`, `.sidebar`, `body.is-locked .side/.fab-shell` match **no element** | delete | L |
| E9 | `app.css:1737,2094,2424` | Three conflicting `.tbl min-width` rules; only the last wins | collapse into one | L |
| E10 | `app.css:3933-3934` | `.share-create__creds` two 1fr columns + nowrap rows overflow at 320px | `min-width:0` + single-column fold ≤480 | L |
| E11 | app.css (absent) | No `@media print` safety net — Ctrl/Cmd+P on the app dumps the glass UI | hide chrome, force light colors | L |
| E12 | settings | chip-tab layout only; no search, no section descriptions, no reset | desktop sidebar sections + mobile drill-in, settings search, per-section description, reset-section for appearance | M |

## F. Version / release hygiene

| # | What | Fix |
|---|---|---|
| F1 | `src/util.ts` hard-codes `'3.2.3'` fallback; `worker.ts:182` update-check uses raw `APP_VERSION` so dashboard-paste installs never see updates | bump fallback with release; use `appVersion(env)` |
| F2 | `scripts/test-round5.mjs` pins version `'2.9.5'` → fails today | retire or unpin |
| F3 | `admin.ts:203-211` session revoke deletes by `(created_at, ip)` without `user_id` scope | add `AND user_id = ?` |
| F4 | `emailin.ts:120-126` no inbound dedupe (Message-ID) → duplicate letters on provider retry | dedupe on (address, message_id) — **deferred** to keep the migration surface small; documented |
| F5 | `emailin.ts:69-91` plus-addressing `user+tag@realbox` creates a stray temp inbox | normalize `local.split('+')[0]` on the exact-match lookup |
| F6 | `admin.ts:410-421` health repair is blind to index drift (never probes `PRAGMA index_list`) | probe indexes, replay idempotent `CREATE INDEX IF NOT EXISTS` |
| F7 | schema.sql header says "13 tables · 20 indexes" — actual 15/24 | correct |

## Security posture (verified present — must remain untouched)

Server-owned session lock (`auth.ts:59-74`, gate `worker.ts:141-156`), peppered PBKDF2 + HKDF (`util.ts:249-318`),
share suspension wall (`auth.ts:238-244`), same-host Origin checks (`worker.ts:112-127`), strict CSP set
(`worker.ts:27-64`), AES-GCM sealed secrets (`util.ts:216-229`), TOTP replay wall (`totp.ts:103-119`),
attachment content-type sandboxing (`emails.ts:310-321`), per-route rate limiting (`auth.ts:264-289`).
New endpoints (read-all, diagnostics, signatures/templates) must reuse `requireAuth` + Origin + rate limits.

## Planned order for 3.2.5

1. **Phase B** — A1-A8, B1-B8, C1-C8, C10, F1, F3, F5 + migration 0015 (indexes) · tests green
2. **Phase C** — E1-E7, E9-E12 + two premium palettes · visual QA 320→1920
3. **Phase D** — D1-D9 (D10 deferred) · new E2E suite `test-v325.mjs`
4. **Phase E** — version 3.2.5 end-to-end, docs, screenshots, tag, GitHub Release

Deferred with reasons: D10 conversation grouping (product-level change, flat list is deliberate), F4 inbound
dedupe (migration surface kept minimal for in-place upgrades; risk documented), C7 full streaming decoder
(single-Range support ships instead), virtualization (80-row window makes it unnecessary today).
