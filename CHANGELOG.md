## 3.3.5 — Field round: bell, selection, rows, pointer, light theme, devices, vault switch, layout — 2026-12-23

- **bell:** opening a reported letter from the bell panel now marks the event seen first (`markOne` → optimistic badge and row update, `POST /api/admin/bell/:id/seen`) before closing and walking to the letter; the reader GET still flips the letter to read, so badge, panel and list agree in fa/en/zh.
- **selection without jumps:** `toggleSelect`, select-all and the select-mode toggle no longer call `drawList()`; rows flip `.is-selected`, their `.select-box` `aria-checked` and the `.mail.is-selecting` class in place via `syncSelectionUI()`. `hadRows` is now measured before `clear(listScroll)` so the stagger entrance never replays on a selection click. The bulk strip is an absolute overlay (49 px) on top of the inbox toolbar, so the list top, height and scroll never change. `clearSelection()` backs the clear chip and Escape: ids cleared, rows unchecked, select mode off, strip re-rendered and hidden.
- **bulk read + unread:** the read chip tells the truth for the selection (all read → «mark unread», otherwise «mark read»), `bulkAction('read' | 'unread')` flips local `is_read`, the row `.is-unread` class and the bar optimistically, rolls back on failure, updates addresses and only repaints the list when the current view is the unread filter/sort.
- **mail rows:** explicit five-track grid, `min-width: 0` on every child, ellipsis/overflow hidden on sender, subject, preview and end cells; phone rows keep a three-track `minmax(0, 1fr)` grid with the same clamps; RTL text always aligns to the start edge.
- **pointer:** follower sizes matched to a standard OS cursor at 100% DPI (36 px bead, 20 px glyph, 56 px halo, 62 px burst, 64 px spark; in-frame SVG 32 px with a 16,16 hotspot), smooth glide on one rAF loop with a snap threshold and no fly-in on first show, still switched off in Simple mode and hidden on coarse/touch-only screens.
- **light theme:** all backdrop filters dropped in light, more opaque panels, softer shadows/insets and no inset line, ambient stage loops stopped, grain hidden, autodot/spinner/pill glow stilled — no idle repaint, same look.
- **devices & sessions:** grouped «This device» / «Other devices» cards, device and browser parsed separately, IP and sign-in time on their own readable line with a full-date title, aligned per-row Kick action, «Kick others» hidden when no other device exists, full-width action on narrow phones; new i18n keys `devOthers` in fa/en/zh.
- **vault account switch:** with more than one mailbox the identity chip is a button with a chevron that opens the account dropdown; switching updates `state.currentAddressId` + `localStorage.cmail_acct`, resets the per-account filter and search, clears old cards, notifies the shell (`cmail:unread-changed`, `cmail:account-switched`), invalidates accounts and reloads the vault via `load()` without leaving the page; new i18n key `acctSwitch` in fa/en/zh.
- **layout 320–1920:** `100dvh` with `svh` fallbacks, `min-width: 0` on app/view/mail/card boxes, safe-area gutters at ≤380 px, a landscape top-offset rule, and the desktop 94 px / mobile 66 px shell top kept as-is. New `scripts/check-layout-335.mjs` sweeps 320, 360, 390, 412, 430, 768, 1024, 1280, 1440, 1920 × portrait/landscape × fa/en/zh × dark/light × Simple mode for overflow, top-bar overlap, row text/avatar overlap and selection movement.
- **docs & tests:** version bumped to **3.3.5** (package, lockfile, app chip, deploy docs, READMEs, hero banners), CHANGELOG section added, README «What's new» rewritten in all three languages and the iamoio thank-you prose removed (name stays in the live Contributors image), README screenshots refreshed from the 3.3.5 build; new `scripts/test-335.mjs` suite; v3.3.4 suites pass unchanged except their version assertions now read 3.3.5.

# Changelog

Every release of Cmail, newest first. The human stories live in
[README.md](README.md#whats-new-in-334) and [README.fa.md](README.fa.md);
this file is the ledger.

## 3.3.4 — Review of PR #3, README round, merge and release — 2026-12-23

### Full audit of PR #3 (fresh, 11 commits)
- reviewed all 11 commits and every changed line from scratch against `main` `5673bf3` (head `46ac929`, +5064 −84, 9 files): **safe** — no new network call, URL, eval, redirect, auth, dependency, schema or credential change; the Worker code is byte-identical outside the embedded asset table
- `nextLang()` (en → zh → fa → en), zh language detection, the zh chip, the keyed view strings in settings and the removal of the undefined `bgRow` (which crashed Settings → Notifications on main) are all correct; zh dictionary has 1176/1176 keys, parity with fa/en, no empty value and matching placeholders
- **reproducibility finding**: the PR's `worker.js` and `src/generated/assets.ts` were built from a dirty local tree — 13 embedded UI files differ from the PR's committed `public/` source and the cache-buster fingerprint is stale (`3.3.3.11v59zm-1kr` vs rebuilt `3.3.3.fd5hw6-1ko`); the PR source also still leaves hardcoded fa/en strings in About, Help, Domains, the wizard, Gate, Share, print, player and mail dates, and `cmdkLang`/`lookLangD` name only two languages
- full report in [REVIEW-PR3.md](REVIEW-PR3.md); our branch already covered every finding (1345-key surface, rebuilt generated files, language cards, keyed views, zh locale and font stack)
- merged PR #3 into `main` with `--no-ff` (iamoio's 11 commits keep authorship), and merged the PR head into `fix/idle-gpu-load`; generated files on our branch kept the rebuilt copies

### README round — three consistent READMEs
- new [README.zh.md](README.zh.md): full Simplified Chinese translation of `README.md` with the same structure, badges, links, live Contributors section, thanks to iamoio and language switcher
- all three READMEs (`README.md`, `README.fa.md`, `README.zh.md`) rebuilt to one structure: title and badges, intro, language switcher, features table, captioned screenshots, what's new in 3.3.4, who it is for, install and deploy, languages, diagram, Contributors, license; Persian stays right-to-left (`dir="rtl"`)
- fresh screenshots captured from the current 3.3.4 build for **en / fa / zh** into `docs/img/en`, `docs/img/fa`, `docs/img/zh` (24 images per language: inbox, context menu, reader, switcher, mailboxes, domains, domain dossier, storage, health, sending, deliverability, compose-via, command palette, appearance, language cards, intro, daylight, simple mode, notifications, bell, about, login, mobile inbox, mobile reader); old stale images retired
- new Chinese hero banner `docs/img/hero-zh.svg`; hero-en and hero-fa banners refreshed to v3.3.4; all image paths, relative links and anchors checked

### Release
- branch `fix/idle-gpu-load` pushed and merged into `main`; tag `v3.3.4` and GitHub release `v3.3.4` with `worker.js` and `cmail-3.3.4-src.zip` built from the tagged source
- demo redeployed and checked in zh, fa and en

### Desktop top spacing patch (same version, 3.3.4)
- desktop content now starts 28px below the floating pill bar (`--shell-top` 76px → 94px); the bar keeps its fixed 52px height and the phone layout (≤ 860px) is unchanged
- banners (cron / health) and every page — inbox, reader, settings, help, vault, domains, addresses, about, empty and error states — sit on the same line, so nothing sits against or hides under the top menu
- pages that mount their own `.view` inside `#app` (settings, help, vault, domains, addresses) no longer get the shell padding twice on desktop; under a banner they start 14px below it, like the inbox
- tag `v3.3.4` moved to the patch commit and both release assets (`worker.js`, `cmail-3.3.4-src.zip`) replaced with builds from that commit

## 3.3.4 — Simplified Chinese (简体中文) round — 2026-12-22

**中文 is now a first-class language, next to فارسی and English.**

### PR #3 from iamoio — audited, then merged
- audited commit by commit against the branch head (8 commits, 9 files, +5060 −77; all commits authored by iamoio, linear and signed): no new URL, network call, eval, obfuscation, redirect or auth change, dependency, schema or credential change, and the Worker code is byte-identical outside the embedded asset table
- merged with `--no-ff` so iamoio's commits stay in the history; the fork's generated `worker.js` / `assets.ts` were rebuilt from the merged source instead of shipped as-is (the fork bundle carried a few localization-only edits that were not in its source)

### Simplified Chinese complete
- dictionary: **1345 keys in each of fa / en / zh**, same key order, same placeholders, no English fallback; `cmdkLang` names all three languages (English · فارسی · 中文)
- first class everywhere: `html lang="zh" dir="ltr"`, Chinese date/time locale, `fmtNum`, Chinese list separator and font stack (PingFang SC · Hiragino Sans GB · Microsoft YaHei · Noto Sans SC), archive folder name, keyboard shortcuts, help guide, DNS/domain guide, gate, toasts, errors, empty states and command palette
- hard-coded fa/en copy in Help, Domains and the DNS wizard now reads from the dictionary

### Language cards — Settings → Appearance and the intro
- three cards (English · فارسی · 简体中文): native name, native sample line, direction note (RTL for فارسی, LTR for the others), selected ring + tick + “Current”; a tap applies at once, without reload and without a scroll jump; styled for dark, light and Simple mode, phone and desktop

### Faster Settings
- one change no longer rebuilds the appearance pane: mode, theme, accent, pointer and reset update their own selection in place
- a language switch re-renders in place and keeps the scroll position; labels, hints, options, confirms and toasts read from the dictionary in all three languages

### Contributors
- both READMEs (English and فارسی, each keeping its own images) now show a Contributors section rendered live from the repository by contrib.rocks, so a new contributor appears with no manual edit, and thank iamoio for the Simplified Chinese translation

### Checks
- `scripts/check-i18n.mjs` checks all three dictionaries: missing keys, extra keys, empty values and placeholder mismatches fail the run
- new `scripts/test-334-zh.mjs` covers the dictionary, zh formatting/direction, language cards, in-place Settings, READMEs and the built worker

## 3.3.4 — 2026-12-20

**Simple mode for weak systems, and a room that rests when you do.** A field
report from MORY showed Cmail alone holding a laptop GPU at 74% (70 °C) on the
discrete card and 46% on the integrated one. The cost was the room: a fixed
full-screen stage with two turning 145vmax/105vmax conic beams behind
`filter: blur(90px)`, three drifting blurred glows, an SVG grain layer, about
65 live `backdrop-filter` glass rules over that, a custom pointer follower and
timers that kept working in a buried tab. The liquid-glass look remains the
default; the heavy part now stops when nobody is using it, and weak systems
get a real light theme.

### Simple (lite) mode — `Settings → Appearance → Display mode`
- one press swaps the moving stage, grain, every `backdrop-filter` blur,
decorative animation, transitions and the custom pointer for flat, opaque
surfaces and the native system pointer
- opens in Daylight (Dark stays one press away), keeps every feature and
both languages/RTL, and persists per device in `cmail_lite` (`1` on, `0`
off, absent = auto); the saved cursor design returns with full glass
- *Reset appearance* also returns to full glass

### Automatic and quiet by default
- `prefers-reduced-motion`, Save-Data, <=2 GB device memory or <=2 logical
cores select Simple mode automatically until the user picks either mode by
hand; an automatic start is explained under the switch
- in full glass, decorative ambient animations pause after 8 quiet seconds
(`html[data-ambient='paused']`) and wake on the first pointer, key, wheel,
touch or scroll; menus, dialogs, toasts and page entrances are never paused
(a global pause froze them at opacity 0 when they started while idle); a
hidden tab pauses at once and wakes on return
- one global `prefers-reduced-motion` rule now stops animation and
transitions in every component (not only the old 18 rules), hides the
custom pointer and keeps the stage still
- the bell's 20 s poll no longer wakes a hidden tab; the SSE wire keeps
delivering events and the poll catches up on visibility

### Field round — top bar, layout jumps and the bell
- **Top bar (pillbar):** safe-area top/side insets (`--safe-top`, `--pill-top`,
  `--shell-top`), 44 px touch targets for buttons/avatar/search/brand, long
  account names truncate with ellipsis, compact spacing at 320 px and no
  overlap or overflow in fa/en from 320 to 1440 px
- **Layout jumps:** a pre-paint `boot.js` applies saved language/direction,
  theme, accent and Simple mode before the first frame (fixes the whole-page
  RTL↔LTR flip on English cold loads: CLS 0.54 phone / 0.89 desktop → 0);
  the mail view no longer nests a second `.view--full` (content top moved
  from 132/152 px to 66/76 px); the load bar animates with `transform` only;
  the account oval and inbox meta reserve their space before data arrives;
  mobile rows are the intended two lines (~101 px → ~84 px) with matching
  skeletons; list repaints anchor the visible row so new mail does not shift
  the scroll position; the reader skeleton reserves its top bar; attachment
  images are lazy/async with intrinsic size
- **Bell:** the baseline is initialised from the first poll regardless of the
  Chrome-notification switch (the first SSE event is no longer swallowed);
  early events are kept for the first merge; stale poll snapshots merge live
  arrivals and never step the badge backwards; the panel registers with
  `closeAllOverlays` (closes on navigation), repositions on resize instead of
  closing, closes on Escape, and preserves list scroll on live arrivals;
  mark-seen / delete / clear-all are optimistic with rollback and an error
  toast; loading, offline/retry and empty states exist; row double padding is
  gone (74 px → 54 px rows) and tools are 36 px (40 px on touch); the SSE
  wire backs off only when `EventSource` is CLOSED and resets on `online`

### Field round 2 — first-run intro, the cursor wardrobe, the composer and faster panes
- **First-run intro (`intro.js`):** a three-step welcome (welcome → live
  preferences → ready) opens on first launch (`cmail_intro_done`), with a real
  preview card that follows every pick: Persian/English and RTL/LTR, Dark/
  Daylight, Full glass/Simple (lite), fourteen accents and the cursor design +
  size. Changes apply immediately through the same theme/accent/language
  setters as the app, Simple mode disables the cursor choices live, the focus
  is trapped, Escape skips, and `Settings → Appearance → Show intro again`
  replays it any time. Full fa/en strings and RTL/LTR layouts.
- **Cursor wardrobe:** rewritten follower that draws 11 designs (the original
  set plus Bolt, Little ghost, Rocket and Crown), follows `pointerrawupdate`
  with a direct transform (no rAF queue, no backdrop-filter), hides over text
  fields, scales with the size dial, and injects the same static SVG cursor
  into same-origin mail iframes (`dressFrame`) so the reader works again; the
  follower hides while the pointer is over a frame and wakes on exit. Simple
  mode removes it, removes the frame cursor and disables the cursor controls
  live via `cmail:lite-changed`.
- **Compose rebuilt:** the sheet is a bounded flex column (`max-height:
  88dvh`, `min(640px, 100%)` wide, `92dvh` on phones), fields are compact
  (32–43px tall, 16px on phones to stop iOS zoom), the From/To rows use real
  wrappers so nothing overlaps, the body grows 130–300px, and the footer sits
  above all menus (`z-index: 240`) with the Send button pinned on desktop,
  tablet and 320–420px phones. The compose FAB is fixed above the tabbar/menus
  (`z-index: 86`), not inside the list.
- **Notifications settings opens again:** removed the undefined `bgRow`
  reference in `notificationsPane()` that broke the daily digest card; the
  `#/settings/notifications` deep link opens its tab and renders the Chrome
  notification card, permission state and test button on phone and desktop.
- **Faster panes, no collapse:** `generalPane()` fetches settings, overview
  and storage in parallel; `securityPane()` fetches settings and devices in
  parallel; the settings body reserves a skeleton on first paint and keeps
  the old cards dimmed while the next tab loads instead of clearing to an
  empty column.
- **Top bar and UI finish:** the top bar keeps every control inside the pill
  from 320 to 1280px in fa/en, the FAB no longer overlaps rows, and the
  liquid-glass finish (focus rings, menu surfaces, chips, rounded sheets) was
  polished on phone and desktop.

### Field round 3 — phone rebuild, Gmail-style list, mouse-only pointer, sending fields, exact domain guide
- **Phone rebuild (320px →):** the bottom navigation is now a floating glass
  pill (max 520px, centered, 62px tall, 10px above the bottom safe area) with
  a gliding active indicator, 44px+ targets and a compact landscape mode.
  Views reserve the pill height, modals keep head/footer fixed and scroll only
  their body, the mobile sidebar is a sliding drawer over the list, the FAB
  and toasts clear the pill, `overflow-x: clip` stops sideways drift and
  `touch-action: manipulation` removes double-tap zoom.
- **Zero layout shift:** the filter bar paints its fixed-height shell before
  data arrives, the slow-load strip floats over the list instead of pushing
  rows, and the skeleton row shares the exact `--row-h` (84px phone, 82px
  ≤360px, 58px desktop) with real rows. Measured CLS **0.051 → 0** with a
  1-second delayed mail API at 390×844, skeleton and row both 84px at the
  same top, list scrollTop unchanged across refresh.
- **Mail list, Gmail-style:** circular colored avatars, bold unread sender +
  subject with accent time, sender/date line, subject line and snippet line
  on phones (one-line rows on desktop), star, attachment/note/folder flags,
  smart dates (time today, Yesterday, short date, full year), filter chips
  (All · Unread · Starred · Attachments with live counts), sort menu (Newest
  · Oldest · Sender · Unread first, stored in `cmail_sort`), search box with
  clear key, selection mode that swaps the avatar for a checkbox on phones,
  sideways-scrolling bulk strip, and per-filter empty states with icons.
- **Mouse-only pointer:** the follower starts only when a fine pointer with
  hover is present **and** the first real mouse move arrives
  (`pointerType === 'mouse'`); touch-only devices never get a cursor or a
  follower. Every state has its own liquid-glass face: default, link (↗ with
  halo ring), grab (dashed ring + ✥), text (glass caret replaces the dot),
  busy (orbiting spinner + dashed ring), not-allowed (red dashed ring + ✕),
  resize-x / resize-y / resize badges, press burst. Simple mode still retires
  it; the Settings cursor card explains the mouse requirement and locks the
  tiles on touch devices.
- **Sending fields fixed:** the identity row is a two-column grid (collapsing
  to one column on phones) with 46px fields (48px / 16px font on touch),
  clear labels, required stars, helper text, inline errors, email keyboard /
  autofill hints, a show/hide eye inside the API key field, validation of
  every row on Save (a half-filled row is named, never silently dropped) and
  a proper test-send grid with inline recipient validation.
- **Add domain guide:** new shared `views/domguide.js` used by the Add-domain
  modal, connect wizard, DNS guide and domain dossier. It explains what the
  domain does, gives four Cloudflare steps with the dashboard link, lists the
  exact four records (3 MX at @ with priorities 10/20/30, SPF TXT) each with
  its own copy button, explains how to check, shows green/amber/red result
  states with a fix list, lists five common mistakes, and the Add-domain
  modal explains the domain, normalizes pasted URLs, previews mailboxes,
  validates inline and disables Save until valid.
- **Extras:** View Transitions API with a transform/opacity fallback (off in
  Simple/reduced motion), press/hover micro-interactions, haptics on send,
  delete and long-press select, composer resize grip (mouse only), system
  font stack in Simple mode, and reduced-motion/Simple guards for every new
  animation.

### Field round 4 — steady top bar, drawer above errors, swipe actions, upload percent
- **Top bar (root causes found by measurement):** the bar stayed hidden until
  the network answered (visible at 2.8–4.7 s on LAN, only at 6.9 s with a
  1.2 s API delay); `renderShell()` cleared and rebuilt the whole bar on every
  route; the version chip printed “3.3” from “3.3.4”; the lock badge was
  appended late; counters changed width; `:root { scrollbar-gutter: stable }`
  narrowed the layout to 380 px on a 390 px phone. Fixed: boot paints the
  shell from a saved `cmail_shell` hint on the first module frame and runs
  `/api/auth/me` + `/api/setup/status` in parallel; `buildShell()` runs once
  (only language/role change rebuilds) and `renderShell()` is sync-only; the
  bar has one fixed `--pill-h` height, nowrap/ellipsis labels, fixed-width
  version chip and tabular counters; empty badges hide with `visibility`, not
  `display`; phone bar spans `calc(100% - 16px)` and the gutter hack is off
  below 860 px; a dead session clears the hint.
- **Drawer, z-order and clipping:** the drawer lives inside `#app`, whose
  `z-index: 2` trapped it under banners (85), the FAB (86) and tabbar (70), so
  a cron error painted over the open menu. `setDrawer(open)` now toggles
  `.show-sidebar` + `body.has-drawer`; `body.has-drawer #app` lifts to 200
  (toasts 190, dialogs stay 240) and the pill bar, tabbar, island, FAB, bell
  and account menu fade out. Drawer is `min(340px, 88vw) × 100dvh` and closes
  on scrim tap, folder pick, route change and inbox switch. Filter chips are
  a 2×2 grid on phones (none cut at 320–414), the sort key moved from the
  chips row into the inbox toolbar, and the toolbar counts ellipsis instead
  of clipping. The list reserves 76 px under the last row for the FAB.
- **Inbox, reader, compose:** rows are `contain: layout paint style` with a
  fixed `--row-h`, swipe shells carry the stagger/flash, counters and times
  use tabular digits, important gets a visible flag. The reader caps content
  at 900/760 px with a sticky glass action pill and tighter phone padding
  (blur off in Simple mode). The composer sends with one XHR; per-file
  progress bars and percents come from real `upload.onprogress` byte offsets
  across each attachment's `content_b64` span; the × key cancels the live
  upload and removes that file; a failure marks the chip, shows Retry and
  the send button stays disabled and reports the overall percent until the
  upload ends. The server still owns sending — a provider 401 still ends in
  the error state with Retry. **Round 4.1:** the busy send key showed the
  spinning refresh icon next to the percent, so the number looked like it
  was turning; the key now shows a still progress rail and a fixed-width
  percent slot (tabular digits, no spinner, no rotate animation). The file
  chip percent also sits in a fixed 36 px slot so it never shifts the bar.
- **Swipe actions:** the row follows the finger (clamped, 64 px arm
  threshold), the action icon + label show before release, it snaps back on
  cancel or vertical scroll, a second row never moves while one is open, and
  a fired swipe cannot fire twice. Delete keeps the 6 s undo toast and names
  what happened; archive, read/unread, star, important and move-to-folder each
  report their own toast. Settings → Appearance gains a Swipe card with two
  pickers (archive, delete, read, unread, star, unstar, important, any
  folder), a live preview, saved to `cmail_swipe_left/right` and applied at
  once via `cmail:swipe-changed`. “Important” is stored on the device per
  user (`cmail_important_<user.id>`) because the worker has no such column.
- **Tests and numbers:** new `scripts/test-334-round4.mjs` — **60/60**
  (drives the percent span mapping on real byte offsets); top bar at
  320/360/390/414 × fa/en × light/dark × Simple: single transition from
  hidden to one fixed rect `[8, 10, W−16, 48]` (bar visible at ~1.0–2.1 s
  with a 1.2 s API delay, before: 6.9 s; no rect change after paint, before:
  rebuilt/popped on every route); zero clipped chips at all widths; drawer
  hit-tested at 390 RTL with an injected cron banner: earlier hit returned
  the banner text, now returns the drawer; opening at x 50–390 (RTL) above
  banner/ FAB; swipe mid-drag moved only row 1 (translateX −117 px, “حذف”
  shown) and other rows stayed at rest.

### Tests and docs
- new Node-only `scripts/test-334.mjs` exercises mode selection, automatic
detection, persistence across reloads, idle/hidden pause, both-language
strings, and the built bundle; `scripts/test-334-ui.mjs` covers the top bar,
layout-jump and bell fixes, `boot.js` in a VM, and the field-round-2 intro,
cursors, compose, notifications, loading and FAB checks;
`scripts/run-all-334.sh` runs the full cycle
- README.md, README.fa.md, docs/USAGE.md and docs/USAGE.fa.md describe the
new setting, the intro, the cursor wardrobe, compose and the idle behaviour

Tested: `tsc` clean, i18n parity **1266/1266**, security matrix **113/113**,
v3.3.2 send-gate suite **21/21**, v3.3.3 suite **15/15**, v3.3.4 suite
**31/31**, v3.3.4 UI suite **61/61**, v3.3.4 round 3 suite **54/54**, legacy
v3.2.8 **28/28**, v3.2.9 **48/48**, v3.2.6 **22/22**, v3.2.5 **47/47**; bundle
built with the 3.3.4 stamp and 52 embedded assets. Browser checks on the seeded
demo (320×780, 360×780, 390×844, 820×900, 1280×900, fa/en): zero horizontal
overflow and zero offending elements at every width; glass pill tabbar centered
with 10px bottom gap and 44px+ tabs; row height 82px at 320/360, 84px at
390/820, 58px at 1280; CLS **0** with a 1-second delayed mail API at 390×844
(skeleton = row = 84px, same top, list scrollTop stable across refresh); touch
emulation gives no `cur-fx-on`, no follower, 16px/48px sending fields, and a
locked cursor card with the mouse-only note; `test-334-round3.mjs` adds 54
static/bundle checks for these changes. Legacy v3.2.2/v3.2.3 suites still point
at a hard-coded old seed path, and v3.2.0/v3.3.1 assert older version stamps.
Real laptop GPU temperature and real phone hardware were not measured in the
headless VM.

## 3.3.3 — 2026-12-15

**The sending room learns to guide.** The 3.3.2 fix answered the 422; this
release answers the room around it. The same user conversation produced
three asks: the pane must walk a beginner through the provider work, the
composer must say which API and address will send (and let the user pick),
and the Spam folder deserves an honest answer.

### The guided sending room
- the pane opens with **three numbered steps** and the provider's own
  doors: register the sender/domain at the provider first (Brevo's
  domain-auth guide, Resend's Domains page), then type the FULL address
  with the @, then the key + «Check API» (both providers' API-key pages
  linked)
- every field wears a **real label**; the sender-email field **echoes its
  domain** underneath while typing — the exact string the provider will
  verify — and says plainly «a bare domain is not enough» when the @ is
  missing
- the «add service» gesture is a full-width dashed card; the save row
  carries its own hint; the test send and the API check keep working
  exactly as before

### The composer names the service
- `/api/emails/sendable-domains` returns the **senders with ids**; the
  compose sheet shows a «Sending via» line — the exact provider + sender
  email behind the chosen mailbox — and a real select when several
  services share one domain
- the choice rides to `/api/emails/send` as `identity_id`; it is honoured
  only when its domain still matches the mailbox, and a stale id falls
  back to the domain match — never a cross-domain send
- the `domain_not_sending` detail now lists each domain once, however many
  services share it

### The Spam answer
- every letter rides with a well-formed **Message-ID rooted at the
  sender's domain** and an **X-Mailer** mark, as custom headers both
  providers pass through (Brevo `headers`, Resend `headers`)
- the settings pane grows a **deliverability card**: what SPF/DKIM/DMARC
  do, the per-provider steps (Brevo code + DKIM CNAMEs + DMARC with the
  Cloudflare grey-cloud warning; Resend `resend._domainkey` + SPF + MX
  from its Records tab), a copyable DMARC starter record, and five habits
  in the user's own hands — Cmail already sends text + HTML together

Tested: `tsc` clean, i18n parity **1116/1116**, the security matrix
**113/113** on a fresh local install, the v3.3.2 send-gate suite **21/21**,
the new v3.3.3 suite **15/15**, the bundle built with the 3.3.3 stamp.

## 3.3.2 — 2026-12-15

**The send section finally speaks the provider's language.** One field report
drove this release: a letter that would not send — the API key correct, the
domain registered in Cmail — while the corner toast said the email form was
wrong and a 422 glared from the detail. The 422 was never Cmail's own answer:
it was the provider (Brevo/Resend) refusing a sender whose domain it had
never heard of, and the composer happily offering every mailbox as the From.
Sending is now domain-bound to the registered sending services, those
services are many (many sender emails, many API keys), and every one of them
can be checked with the user's own eyes — before anything is saved.

### The 422, solved from the root
- the composer's From selector used to list **every** mailbox on every
  verified domain; the letter rode the global `sending_from_email` anyway,
  and when the provider did not know that sender's domain it answered
  **422 validation_error** — wrapped as a cryptic «send failed — resend_422»
  toast while the user had done everything right
- now `/api/emails/send` **resolves the sending identity whose domain equals
  the chosen mailbox's domain**; no match is a 400 `domain_not_sending` with
  the list of domains that CAN send, said **before** the provider is called
- the composer itself asks `/api/emails/sendable-domains` first: mailboxes on
  registered domains stay selectable, the rest wear «domain not registered»
  and lose their click when a registered sender exists; the registered
  domains sit under the picker in plain sight, and a From-row error line
  carries the server's verdict next to the field it belongs to

### Many sender emails, many API keys
- the single (provider + key + from) quartet grew into **sending
  identities**: one provider, one sealed API key, one sender email each, up
  to ten — every domain its own service
- the settings pane's sending card is rebuilt around the list: add, fill,
  remove, save; keys ride sealed (AES-GCM, the same vault cipher) and a
  saved key is only ever replaced, never echoed
- the legacy four settings keep working — an instance set up before 3.3.2
  answers as one identity until the panel saves the list; the setup wizard's
  legacy write folds itself into the identity store; the first identity
  mirrors back into the legacy settings so the wizard and the health panel
  keep answering the same truth

### The API check — see it with your own eyes
- each identity row carries **«Check API»**: the provider is asked over its
  own read endpoints (Brevo `GET /v3/senders`, Resend `GET /v3/domains`) —
  **no letter is sent**; the verdict lands as two plain lines — the key is
  valid / was rejected, the sender/domain is registered / not registered —
  plus the provider's own list of senders or domains with their verified
  state, exactly as the service reported it
- a **freshly typed key can be checked before it is saved**; admin-only,
  rate-limited with the same brake as the test send (10 / 10 min / IP)
- the real-letter test stays: «send test as» picks the service, the letter
  rides that identity

### Also fixed
- `sending_ready` (the compose lock everywhere) is now the identities' truth:
  at least one service with a key and a sender email; the diagnostics panel
  and `/api/setup/status` answer from the same source

Tested: `tsc` clean, i18n parity **1083/1083**, the security matrix green on
a fresh local install (113/113, the send and test-send storms included), the
bundle built with the 3.3.2 stamp.

## 3.3.1 — 2026-12-08

**The counter keeps its word, Chrome speaks the instant a letter lands, and
the island is a pill again.** Built from the field: the bell's badge counted
moments the poll had already counted (up, down, up — nonsense); a real letter
never rang Chrome while the Settings test always did (two doors the live path
had and the test did not); the music island's closed state still seized the
page (rebuilt from zero); the version beside the logo went stale (the build
stamp is the truth now). And the cursor wears a size — small, standard, large.

### The bell's badge counts each moment once
- the SSE wire reads the event log every 3 s and the 20 s poll reads it too —
  an event both saw was counted twice, and the next poll pulled the badge back
  down: the «nonsense numbers» report, reproduced and fixed
- the badge counts a moment **only when the current snapshot has never met its
  id**; the stream payload arrives **parsed and boolean-typed** (the raw JSON
  string and the bare 0/1 `seen` once painted garbage rows and misread the
  seen-flag), and the client still forgives an older worker's raw shape

### A real letter always rings
- the «stay quiet while the panel is in view» switch is **gone** — it
  swallowed every event the user was watching arrive, while the test button
  (`force`) bypassed it; the standing rule wins: every announcement reaches
  the user at once
- the service-worker registration now waits for the worker to be **truly
  active** (bounded by 6 s, never hanging) — a registration that answered
  early made `showNotification` throw, and Android has no plain-constructor
  fallback, so the moment died in silence

### The island, built from zero: the pill IS the closed island
- the closed state is one **content-sized capsule** (disc, one line of title,
  the equalizer, its own X) whose width is the width of its own text — it can
  never span the page, on no device, at no size
- the expanded player is a **separate card** that hangs under the pill and
  **does not exist until opened** (`display: none` — no grid-0fr tricks, no
  shrinking wrapper); the pill tap toggles, a press outside stands the card
  down, Escape collapses first and closes second

### The cursor wears a size (a standard range)
- small / standard / large — one CSS variable (`--cur-scale`) every face
  measures itself against; the dial lands instantly, rides every design, and
  is remembered for every boot (three stops under the design tiles in
  Settings → Appearance)

### The version beside the logo tells the truth
- `appVersion()` no longer lets the deployment's `APP_VERSION` var outrank the
  build-stamped version (a stale wrangler var reported an old release
  forever); the build stamp wins, the env var only answers for bundles built
  before the stamp existed

## 3.3.0 — 2026-12-08

**The island keeps its size, the cursor answers everywhere, and the moment
arrives the second it happens.** The corrections release, built from the
field reports: the collapsed island stopped pretending (it really collapses
now), the cursor wardrobe lost its silent gate (it applies on every device),
notifications ride a live wire (they arrive the second the event is written),
and the settings gained a real cron card with the run's status, hours and a
hand-run button.

### The island's collapse, fixed at the root
- the bug: `.island__full` declared `grid-template-rows: 0fr` but carried
  seven direct children — only the first row shrank, the rest grew to natural
  height, so the «collapsed» player kept painting a 320×376 blob over the page
- the fix: one `.island__clip` row wraps the whole expanded face; the morph
  animation is untouched, collapse really collapses (measured 320×54)
- the open face gains `max-height` + `overflow-y: auto` — even a long queue
  can never push past the viewport on small screens

### The cursor wardrobe, applied everywhere
- the whole wardrobe stood behind `matchMedia('(pointer: fine)')` — a probe
  that lies on touch-first devices (Android + mouse, touch laptops): the tile
  was picked, the choice saved, and nothing ever appeared
- the gate is removed: the design applies on every device, the follower rides
  mouse and pen, and a touch tap fires the burst ring at the touch point
  without sticking a dot to a scrolling finger

### Notifications: the live wire
- new `GET /api/admin/stream` — a Server-Sent-Events line that pushes every
  new bell event the moment the worker writes it; a buried tab's throttled
  timers are no longer the delivery path (network pushes are not timers)
- EventSource reconnects itself; `Last-Event-ID` resumes exactly where it
  left off; the 20-second poll stays as the safety net and both paths share
  one dedupe table so no moment is ever said twice
- the mail notification dropped the 120-second freshness gate — it dedupes by
  letter id now, so a letter seen late still rings (late news is news)
- the bell's Chrome path compared `ev.created_at`, a field the payload never
  sent (`at` is the real name) — the order guard compared against NaN and
  never guarded; fixed
- the service worker registers at boot (not only after opting in); a tab that
  just woke polls this second (visibility + focus catch-up)

### The cron card — status, hours, the hand-run
- `runCleanupTracked(env)` wraps the hourly sweep for both the scheduled
  trigger and `/api/admin/maintenance/run`: the outcome, the duration and the
  last 10 runs land in settings rows (`cron_last_ok`, `cron_last_ms`,
  `cron_log`)
- the health pane's cron card reads them: the status chip (Success / Failed),
  the last run and its duration, the run schedule with a live next-run
  estimate, the recent-runs log, and the **Run now** button with an honest
  succeeded/failed toast
- `/api/admin/bell` and `/api/admin/health` carry the tracked outcome too
- every word ships in both languages; the Persian card mirrors RTL

### Files
- package.json / wrangler.jsonc / index.html / badge / hero / README (en, fa)
  / USAGE (en, fa) / DEPLOY (en, fa) / CHANGELOG — all synced to 3.3.0

## 3.2.9 — 2026-12-07

**The island learns manners, the winter gets its page, and access gets finer.**
The response release: the player rebuilt from zero as a real Dynamic Island,
the suspended share turned into a blue winter page that lands the second
suspension happens, per-mailbox permission sets, a bell with row hands,
animated cursors, and Chrome notifications that actually arrive.

### The player, rebuilt (the Dynamic Island)
- `player.js` from zero: one compact pill under the top bar that morphs with
  a spring into the full player — no more nine buttons fighting for one line
- the play/pause faces crossfade through a class — the icon cannot lie about
  the sound; buffering spins on the disc; errors say their line
- seek is commit-on-release with a live preview (the stream moves exactly
  once), the paint loop is one rAF clock that stops when nothing needs
  painting, object URLs revoke the moment a track leaves
- queue, volume with mute memory, speed cycling, Media Session, Escape-first
  exits, and the download riding the honest pipeline as a real button
- CSS: the `.cmplayer/.cmx` block retires; `.island` takes the stage (the
  aurora, the morph, the phones' sizes, reduced-motion respected)

### Suspension: the winter page, live
- `shareFrozen` rebuilt: a full blue stage, 34 independent snow flakes (own
  size/drift/sway), a turning snowflake sigil, and the remaining time pinned
  at the top — a live countdown, or the frozen clock's constant
- the keepalive listens to `/me`'s `suspended` flag and every
  `403 suspended_share` raises the page the same second (no refresh); the
  page melts back on unsuspend (`shareUnfrozen` + toast)
- tests: the live-suspension contract in the v3.2.9 suite + visual smoke

### The finer hand — per-mailbox permissions (0017)
- `share_addresses.perms` (nullable = inherit); `shareCan(u, perm, addrId)`
  resolves the mailbox set first, the credential-wide set as the floor
- endpoints obey the mailbox they serve: PATCH star/archive, DELETE (with
  perm-before-existence kept for foreign ids), bulk (fail-closed across the
  mailboxes a selection touches), read-all, notes, folders, compose
- share CRUD: per-mailbox sets at create and edit; `address_perms` in the
  list payload; carried overrides survive mailbox-set rewrites
- the share editor wears the per-mailbox matrix (inherit + six chips per
  mailbox); the login response carries `addr_perms` so the shell paints the
  guest's powers without a second round trip

### The bell, row by row (0018)
- `events.seen` + graceful degradation for pre-0018 databases
- `POST /admin/bell/:id/seen`, `DELETE /admin/bell/:id`, `DELETE /admin/bell`
  (clear all) — the unseen badge counts per row; the legacy time-based count
  stays as the fallback
- `bell.js`: per-row mark-read + delete, clear-all in the head, unseen rows
  wear a dot, seen rows dim; a mail row jumps to `#/mail/m/<id>` and the
  reader now SWITCHES to the letter's mailbox instead of bouncing to #/mail
- `mail_in` events carry `address_id` (the deterministic deep link)

### The cursor wardrobe moves
- `scripts/gen_cursors.py` draws every face frame-by-frame at 3x and ships
  32px APNGs (24 files: main/hand/busy/press × six designs)
- `cursors.js` v2: the four faces ride `--cur-main/--cur-hand/--cur-busy/
  --cur-press`; busy rides the shell's request counter (`cmail:busy`), press
  rides pointerdown/up; `pointer: fine` gates the whole thing; the choice
  holds itself across the app (the `html[data-cursor]` rules)

### Chrome notifications actually arrive
- the keepalive no longer dies when the tab hides: a buried tab polls at
  45 s and the letter it finds becomes a system notification
- any unread growth fires (0 → 1 included) — the first letter of a session
  was silently dropped before

### The health panel's manual run
- `POST /api/admin/maintenance/run` (admin-gated) executes
  `scheduledCleanup` verbatim: temp sweep, retention, sessions, expired
  shares, the fuel gauge, the heartbeat re-stamp
- the `cron_dead` warning and the background card both carry **Run now**

### Phone + copy
- the mail drawer owns the phone screen: `body:has(.mail.show-sidebar)` puts
  the pill bar, tabbar, island and floating chips aside (opacity 0, no taps)
- the notifications section no longer describes the mouse cursor (which
  lives in Appearance) — fa + en copy corrected

Tested: `tsc` clean; i18n 1051/1051; security matrix 113/113; v3.2 22/22;
v3.2.2 29/29; v3.2.3 14/14; v3.2.5 47/47; v3.2.6 22/22; v3.2.8 28/28; the new
v3.2.9 suite 48/48; a 27-check visual smoke on a real browser (island
rise/morph/seek/close, snow page, drawer ownership, cursor faces).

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
