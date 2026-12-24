<div align="center">

# Using Cmail

**Everyday use, shortcuts, troubleshooting — the owner's manual.**

[راهنمای استفاده به فارسی](USAGE.fa.md) · [Deploy guide](DEPLOY.md) · [Back to README](../README.md)

</div>

---

## The inbox

The mail screen is built around one living inbox card: the inbox and folder rail sits on the side, while the card carries an identity oval, filter chips with live counts, smart sort and single-line rows. Opening a letter gives it its own page with a back button and older/newer arrows. On phones the sidebar folds into a drawer and the right-click menu docks as a bottom sheet — nothing is lost, it just tucks away.

### All inboxes, one stream

The first entry in the sidebar is **All inboxes**: every mailbox streamed into one live list, newest first. Each row carries a small chip naming the mailbox it landed in (with a colored dot for temporary ones). Tap any mailbox in the sidebar to make that space your whole world again — the list header follows you.

### It breathes on its own

Every 10 seconds the inbox quietly checks for new mail. Something landed? It slides in at the top with a soft highlight, the unread badges update everywhere, and a small toast lets you know. No refresh rituals — though the refresh button is still there for the impatient.

### Reading

Open any mail and it renders inside a sandboxed frame: full HTML with styles intact, RTL detected on its own, attachments above the body, plain-text view one toggle away. A width toggle narrows wide newsletters into something readable.

### Taking notes

Under every message lives a personal note — five colors, auto-saved, searchable. Order numbers, tracking links, "reply on Monday" — it stays with the mail.

### Star, mark, delete

Star from the row, from the row's ⋮ menu, or with the keyboard. Multi-select works with checkboxes, long-press on touch, or `x` on the keyboard; the bulk strip overlays the toolbar and does mark read / mark unread, move, delete and clear, without moving the list.

## Inboxes and addresses

- **Create:** pick a domain, type any local part (or hit the dice), choose its kind — temporary with a countdown (1 hour to 30 days, extendable) or permanent, yours forever.
- **Every inbox is an account:** tap ⋮ next to any inbox for its profile — label it, keep private notes, bind its own 2FA codes, copy its address, empty it, or delete it with all its mail.
- **Forwarding:** each inbox can mirror every incoming mail to an address you already check (the destination must be verified once in your Cloudflare dashboard).

## The 2FA vault

A real authenticator inside the panel: add a key by name (paste an `otpauth://` secret or import a QR), pick one of the 77 built-in marks, organize into folders. Codes refresh every 30 seconds with a visible countdown and copy with one tap. Sealed at rest with AES-256-GCM. Bind a key to a specific inbox and it lives inside that account only.

## Sharing a mailbox — guests

Hand someone limited access to one or several of your inboxes — their own username and password, your rules. Everything lives in **Settings → Sharing**.

- **Create a credential:** pick the mailbox(es) one chip at a time, choose the permission list (read · star · archive · delete · send · notes), set an expiry (presets or an exact date), a simultaneous device cap, and an optional welcome note the guest reads on arrival. The dice rolls a username or password whenever you would rather not invent one.
- **The guest's door:** guests sign in through **Shared access** on the sign-in card and land in a compact panel crowned by a floating **Dynamic Island** — the mailbox name (or a count) with a live countdown, and nothing else. Tapping **?** morphs it open with the essentials only: labeled time left, the mailbox list (tap a row to copy its address), the admin's note if there is one, and sign-out.
- **Only what you authorized:** controls the guest has no permission for never render — not even greyed out. Compose, star, delete, bulk selection, the settings pages and the command palette all trim themselves to the granted list, and a typed-in URL like `#/settings` folds straight back to the mail view.
- **Run the room:** the audit strip shows the online dot, the browsers inside and last seen; one press kicks the guest, revokes or hard-deletes the credential. Every credential also carries a **device list** and a **session list** — see each one and disable it on the spot.
- **Credentials you can always look up:** open a credential to read its username and password again (sealed with the same AES-256-GCM as the vault), or press **Regenerate** — a fresh username and password in one tap, optionally signing out every live guest browser.
- **Suspension, on your terms:** suspend any credential manually and choose what its clock does — **Freeze time** (nothing burns while suspended) or **Keep counting down** (suspension eats the remaining time). A suspended guest can still sign in but the frozen page answers, showing the remaining time. A credential left with **no mailbox assigned** suspends itself instead of vanishing — assign a mailbox again and it wakes up on its own. Deleting an inbox that is still shared warns you first, because it also leaves every guest who holds it.
- **One truth for 2FA codes:** a key the guest adds to a shared mailbox is the same row you see — the live code on your side and on theirs is always identical.

## Search — the operator set

The inbox search understands Gmail-style operators, freely combinable, and escapes wildcards (a literal `100%` matches `100%`):

| Operator | Finds |
|---|---|
| `from:alice` | letters from that sender (name or address) |
| `to:boss@x.com` | letters to that recipient |
| `subject:invoice` | words in the subject |
| `text:tracking` | words in the plain-text body |
| `folder:Ops` | letters filed in a folder by name |
| `has:attachment` | letters carrying files |
| `is:unread` / `is:read` | by read state |
| `is:starred` | by the star |
| `before:2026-01-01` / `after:2026-01-01` | by arrival date |

Plain words still search subject, sender, recipient and preview at once. The search box's tooltip carries the same list.

## The music player — the Dynamic Island

A song or voice note keeps playing while you browse: the player lives outside the router and only retires on sign-out, the privacy wipe or an account switch. It hangs under the pill bar as **one compact pill** (the iPhone Dynamic Island's manners — it bothers nothing and its collapsed size is truly collapsed), breathes its equalizer with the sound, and **morphs with one spring into the full player** on tap: the letter's audios as a visible queue, a comet-knob seek that previews under the finger and commits on the release (no stutter), volume · speed · an honest download button inside — and the letter's own papers (subject, sender, landing time) on one quiet strip. <kbd>Esc</kbd> folds first, a second press closes. The lock screen answers too (Media Session): play/pause, previous/next, seek — with the song's real title and sender.

## Videos, pictures — dedicated players

- **Video attachments** wear a real frame as their thumbnail and open in a professional player: ±10-second skippers, speed cycling, fullscreen, picture-in-picture on the desktop, the honest download — and the film remembers where you left it.
- **Pictures** open in a gesturing lightbox: pinch zoom, double-tap, one-finger pan while zoomed, swipe to flip through the letter's images, wheel zoom on the desktop; the neighbours preload so a swipe never lands on a blank frame.
- **Every download is honest**: fetched with your session, named from the server's disposition (Persian filenames survive), saved only when the server really answered the file — and confirmed with a toast that carries the name and size.

## Compose — Cc/Bcc, signatures, templates

- **Size and send button:** the compose sheet is compact and bounded on every screen — fields are standard height, the body grows between 130 and 300 px, the cards never overlap, and the footer (with **Send**) stays pinned above menus and the tab bar. On phones it opens as a bottom sheet; the floating compose button sits just above the tab bar.
- **Notifications settings:** **Settings → Notifications** opens directly from the link (`#/settings/notifications`) and on phones; it shows the browser-notification card, its permission state, the enable/disable chip and the test button.
- **Cc / Bcc:** the chip beside *To* unfolds both fields; every address is validated in place (comma-separated, up to 10 each) before anything is sent.
- **Signature:** write one per account in the account modal (its identity card). The composer appends it while the sheet is still empty and carries a tool key to insert it later.
- **Templates:** the composer's template tool saves the current subject + body under a name you pick and brings any of them back in two taps; templates live server-side, so they survive browsers.

## ⌘K — the command palette

Press <kbd>Ctrl/⌘</kbd>+<kbd>K</kbd> anywhere: jump to any page, switch inboxes (All inboxes included), run actions like cleanup or logout, and search your mail live while you type.

## Keyboard map

| Key | Action |
|---|---|
| `/` | focus search |
| `j` / `k` | move down / up |
| `Enter` or `o` | open the pointed mail |
| `x` | select / deselect |
| `s` | star / unstar |
| `#` | delete the pointed mail (6 s undo) |
| `r` | reply to the pointed mail |
| `c` | new email |
| `e` | archive into the account's Archive folder |
| `?` | the shortcut sheet |
| `Esc` | clear selection, close the reader |
| <kbd>Ctrl/⌘</kbd>+<kbd>K</kbd> | command palette |

## Make it yours

**Settings → Appearance:** **Display mode** — Full glass or **Simple (lite)** for weak systems; Dark or Daylight, twelve named color palettes (the rail on the right lists every section with its own description; the search box filters the cards of the pane; *Reset appearance* returns full glass + dark + green in one press), English, فارسی (RTL) or 简体中文 — all applied instantly and remembered.

**First-run intro:** the first time Cmail opens it shows a three-step welcome (welcome → preferences → ready) with a live preview card: language and direction, Dark/Daylight, Full glass or Simple, accent colour, and cursor design and size. Each pick explains itself and applies immediately; Simple mode grays out the cursor choices. Escape or Skip closes it, and **Settings → Appearance → Show intro again** replays it whenever you like.

**Custom pointer:** eleven designs (Default plus the app's own set, including Bolt, Little ghost, Rocket and Crown) with a small/standard/large dial. The follower is matched to the standard OS cursor size and glides smoothly on one animation loop, appears only with a real mouse, hides over text fields, stays active inside the email reader frame (a matching static SVG cursor is injected there), and steps aside whenever Simple mode is on — the cursor card dims its controls and says why.

**Mail list controls:** the chips above the list filter it to **All**, **Unread**, **Starred** or **Attachments** (each with its live count); the sort key beside them switches **Newest first / Oldest first / Sender (A–Z) / Unread first** and remembers the choice on the device. The search box has its own clear key. On phones, long-press a letter (or press the select key) to enter selection mode: the avatar becomes a checkbox and bulk actions scroll sideways in one strip. Rows show a circular colored avatar, the sender and a smart date (time today, Yesterday, short date, year), the subject, the snippet and the star/attachment/note flags.

**On a phone:** the bottom navigation is a floating glass pill above the home indicator with a gliding active indicator; the sidebar opens as a drawer from the edge; every view, the compose button and toasts keep clear of the pill; modals fit the screen with fixed header/footer and a scrolling body; landscape uses a compact pill. The custom pointer works only with a mouse (a fine pointer with hover after the first real mouse move) — touch devices always use the system pointer, and Simple mode still turns it off.

**Pointer states:** default, link (↗ mark), grab (dashed ring + ✥), text fields (a glass caret replaces the dot), busy (spinning orbit), not-allowed (red dashed ring + ✕), resize-x / resize-y / resize edges, and a burst on click. In **Settings → Appearance** the cursor card explains the mouse requirement and locks its tiles when no mouse is detected.

**Simple (lite) mode** is the light room for slow laptops and integrated graphics: no moving stage, no grain, no backdrop blur, no decorative animation and the normal system pointer. It opens in Daylight (Dark is still one press away), keeps every feature, and is remembered per device. On weak hardware — reduced motion, Save-Data, 2 GB memory or 2 cores — it turns on by itself and says so under the switch. In full glass, the page still rests when you do: after 8 quiet seconds the decorative ambient animations pause (the stage, auroras and breathing dots/badges), while menus, dialogs, toasts and page entrances keep working. A hidden tab pauses at once until you come back.

**Settings → Security:** change password, enable TOTP two-factor, switch username-at-sign-in.

**Settings → General** *(admin)*: app name, default TTL for temp inboxes, address cap, session length, retention — plus a stats strip and a manual cleanup button.

**Settings → Outgoing mail** *(admin, optional)*: the guided sending room. Three numbered steps lead the form — register the sender at the provider first (direct links into Brevo's domain-auth guide and Resend's Domains page), type the **full sender address with the @** (the field echoes its domain as you type and warns when a bare domain arrives), then paste the API key and press **Check API** to see the key and the sender turn green with your own eyes. Each service is a card: one provider + one sender email + one sealed API key, as many as you need — several services may share one domain. **Test send** rides the chosen service. A **deliverability card** closes the room: what SPF/DKIM/DMARC do, the per-provider DNS steps (with the Cloudflare grey-cloud warning for Brevo's DKIM), a copyable DMARC starter record and the habits that keep letters out of Spam. In the composer, a «Sending via» line names the exact service that will carry the letter — a real picker when several share one domain.

**Adding a domain — the exact steps:** open **Domains → Add domain**. The dialog explains that the domain becomes the suffix of your mailboxes, accepts a bare name (pasted `https://`, `www`, paths and slashes are cleaned for you), shows a mailbox preview and validates the shape before enabling **Save**. The connect wizard that opens next walks four Cloudflare steps: put the domain on Cloudflare, enable **Email Routing** (Email → Email Routing → Enable), point **Routing → Catch-all address → Send to Worker** at the Cmail worker, then press **I connected the domain** and verify with the one-time address. If you add records by hand, the guide lists the exact four records with a copy button per value: three **MX** on name `@` with values `route1.mx.cloudflare.net` (priority 10), `route2.mx.cloudflare.net` (20), `route3.mx.cloudflare.net` (30), and one **TXT** on `@` with `v=spf1 include:_spf.mx.cloudflare.net ~all` (Proxy off, TTL Auto). Press **DNS check** on the card for a live green/amber/red result with a fix list and the common mistakes — including never swapping Name and Value and waiting for DNS to propagate.

## System health — the control room

**Settings → System health** (admin) is the honest dashboard of your install:

- **D1 connection** — binding, connectivity, live latency.
- **Tables & schema** — every expected table with its row count and its column state. Missing table? **Build** right there. Old columns? **Repair** right there. Unknown strays? **Drop**, with confirmation. One **Repair everything** button covers the whole schema.
- **Cron & automatic cleanup** — the whole story of the hourly sweep in one card: the **status chip** (Success / Failed), the **last run** and its duration, the **run schedule** with a live next-run estimate, the **recent-runs log**, and a **Run now** button that executes the very same sweep by hand. A failing run is a named failure, not a silent one.
- **Mail flow** — last mail received, totals, ready domains, unfinished domains, and the *not receiving mail?* checklist.

### Notifications that actually arrive

When the bell's toggle is on (Settings → Notifications), every system moment — a fresh letter, an expired temp inbox, a retention sweep, a storage warning — walks into Chrome's own notifications **the second it happens**: the bell holds a live Server-Sent-Events line (`/api/admin/stream`) that pushes each event the moment the worker writes it, so a buried tab hears the bell as instantly as the focused one. One tap on the notification opens that very page. The service worker registers itself at boot; the 20-second poll stays as the safety net.

### Banners above the app

When something serious breaks, a banner appears **above the content** — plain language, cause and fix together:

| Banner | What it means | The fix |
|---|---|---|
| D1 connection is down | no binding or the database is unreachable | check the binding, then Setup |
| `{n}` tables are missing | schema incomplete — sign-in and delivery stay broken | **Build tables** button on the banner |
| Database schema is outdated | old columns missing — **incoming mail bounces** | **Repair** button on the banner |
| Cleanup has gone quiet | cron hasn't run in ages | **Run now** on the banner or the cron card, then add the Cron Trigger in the dashboard |
| No mail has arrived yet | domain + inbox ready, zero mail ever | walk the Email Routing checklist |
| `{n}` domains left half-registered | drafts still locked | continue from Domains |

Banners dismiss with the ✕ and come back only if the problem does.

## Troubleshooting

| Symptom | Meaning | Fix |
|---|---|---|
| A health banner above the app | see the table above | the banner carries its own fix |
| Bilingual guide page titled "Database binding is missing" | the D1 binding named `DB` is not set | Deploy guide, step 3: Settings → Bindings → D1 → variable `DB` |
| Mail never arrives | usually the catch-all | Dashboard → domain → Email Routing → Catch-all → Send to Worker → `cmail`; then send a test mail and watch the health tab |
| Mail stopped arriving after an update | database behind the worker (old columns) | Settings → System health → **Repair everything** — delivery never stopped in the meantime |
| "This domain has not finished registration" | the domain's wizard is unfinished | Domains panel → **Continue** — the wizard reopens at the saved stage |
| The verification code never arrives | the mail route is still closed | wizard step 2: check Email Routing and Catch-all, grab a fresh code |
| Outgoing mail fails | key/sender | Settings → Outgoing mail → **Check API** per service, then Test; the sender's domain must be registered and verified at the provider first |
| A raw Worker error (`1101`) | should not happen | every error converts into the guide page; if you ever see a raw one, the text inside is enough to report — `npx wrangler tail` gives live logs |
| The page does not load at all | dashboard/service issue | check [cloudflarestatus.com](https://www.cloudflarestatus.com) |

## FAQ

<details>
<summary><b>How do I update Cmail?</b></summary>

Graphical install: paste the new `worker.js` into Edit Code and Deploy — if the schema moved, the health panel flags it and Repair fixes it in one press. Terminal install: `git pull`, `npx wrangler d1 migrations apply cmail-db --remote`, `npx wrangler deploy`.
</details>

<details>
<summary><b>I left a domain half-registered — what happens to it?</b></summary>

Nothing is lost. It stays in the domains table wearing its Draft chip; **Continue** reopens the wizard at the exact stage. If you did not want the draft either, "Exit without saving" in the wizard removes it. Until it verifies, mailboxes stay locked on it.
</details>

<details>
<summary><b>Can I use several domains?</b></summary>

Yes — enable each domain on Cloudflare, add it under Domains, walk its wizard. Inboxes across all verified domains work instantly.
</details>

<details>
<summary><b>Where does my data live? Can I back it up?</b></summary>

Everything is in your single D1 database. Export a full SQL snapshot from the dashboard at any time — that is your backup.
</details>

<details>
<summary><b>worker.js is large — is that a problem?</b></summary>

No. It is ~2.5 MB because the entire interface (logos, fonts, icons) is embedded; after the gzip Cloudflare applies automatically it shrinks to ~900 KB and sits comfortably inside free-plan limits. In exchange: no separate files, no extra bindings.
</details>

<details>
<summary><b>Does the auto-refresh drain my battery / API limits?</b></summary>

No. It is one small JSON request every 10 seconds while the tab is visible, paused when the tab is hidden or an overlay is open. Workers free tier is 100,000 requests/day — months of idling would not dent it.
</details>

---

<div align="center">

[Deploy guide](DEPLOY.md) · [Back to README](../README.md)

</div>
