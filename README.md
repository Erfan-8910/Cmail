<div align="center">

<img src="docs/img/hero-en.svg" width="100%" alt="Cmail — a complete email universe on your own Cloudflare">

# Cmail

[![Version](docs/img/badge-version.svg)](https://github.com/Erfan-8910/Cmail/releases)
[![Platform](docs/img/badge-platform.svg)](https://workers.cloudflare.com)
[![Storage](docs/img/badge-storage.svg)](#the-whole-system-one-diagram)
[![License](docs/img/badge-license.svg)](LICENSE)
[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Erfan-8910/Cmail)

**A complete mail ecosystem that lives entirely inside your own Cloudflare account — one worker file, one database, zero servers, zero monthly bills.**

[Deploy guide](docs/DEPLOY.md) · [Usage guide](docs/USAGE.md) · [Releases](https://github.com/Erfan-8910/Cmail/releases) · [فارسی](README.fa.md)

</div>

---

## What is Cmail?

Cmail answers a simple question: **why pay rent for a mailbox?**

The whole ecosystem runs inside the Cloudflare account you already own. Incoming mail arrives through **Email Routing**, everything is stored in **D1** (SQLite at the edge), and the entire interface — pages, styles, scripts, fonts, icons — is served by a **single Worker file**. There is no server to babysit, no database to tune, no panel subscription, and nothing that can be taken away from you.

What you get is a personal mail space you genuinely own: the domain, the data, the keys. Burner addresses for signups, permanent boxes for real work, a colored note under any message, a built-in 2FA vault, outgoing mail from your own domain — all in one liquid-glass panel that speaks Persian and English.

## 📬 The inbox and its letters
| | |
|---|---|
| 🖨️ **The print studio — letters become paperwork** | Every letter wears a **Print / PDF** button. One press builds a real sheet: textured paper with grain and laid lines, a letterhead with **your own mark** (upload it in Settings), and an official round stamp drawn live in SVG — double ring, star arc, laurel, the ribbon, and a plaque carrying the **exact date and time from your device**. Wavy cancellation lines cross the corner; *Save as PDF* and it's paperwork. |
| 📂 **The identity oval and the one big card** | The inbox reads the way a grown-up mail client reads: the account's **identity oval** — its face, its name and its full address with a one-tap copy button — sits above one living card that holds the entire mailbox. A toolbar with a select-all box, a refresh and a breathing auto-refresh dot; single-line rows (face · sender · subject — preview · star · time); the folder rail beside it with **All · Unread · Starred · Noted** and live counts — plus **your own folders per account**, each with a color dot, a counter and an optional sender rule that files incoming mail by itself. |
| 📄 **Every email gets its own page** | Opening a message navigates to a real page of its own — its own URL, its own back button, older/newer arrows — never a popup floating over your list. HTML mail renders sanitized inside a sandboxed frame; plain text has its own toggle. |
| ⏱️ **The inbox breathes on its own** | Every 10 seconds the inbox quietly pulls for new mail, highlights what just landed and syncs the unread badges — no refresh button rituals. And nothing loads in silence: a thin living progress bar rides the top of the page the moment anything drags, and the inbox's own status strip says what is happening. |
| 🗒️ **Notes on emails** | A colored personal note under any message — order numbers, tracking links, anything. Search finds it instantly. |

<div align="center">

| **The cockpit** — the identity oval (name + address + copy) above one living card; single-line rows, folder rail with live counts — and a right-click management menu on every letter |
|---|
| <img src="docs/img/en/inbox.png" width="620" alt="Inbox — identity oval, one card, single-line rows, folder rail with live counts, right-click management"> |

| **The right-click menu** — open, reply, star, read state, Print / PDF, copy the sender's address, move to folder, delete; it opens at the pointer, clamps inside the viewport and docks as a bottom sheet on phones |
|---|
| <img src="docs/img/en/ctxmenu.png" width="620" alt="Inbox context menu — Print / PDF, copy sender address, move to folder, delete"> |

| **One email, one page** — its own URL, back button and action bar; never a popup. The letter's own pictures render **in their place** — `cid:` references become real images, the cover art sits exactly where the sender put it |
|---|
| <img src="docs/img/en/reader.png" width="620" alt="Dedicated email page — back to inbox, older/newer, star, Print / PDF, note, inline cover art"> |

</div>


## ⭕ Accounts and sharing
| | |
|---|---|
| ⭕ **The account circle — the only switcher** | Every mailbox is its own account. The circle at the top of the page is the one and only place accounts switch — each account shows its tiny details before you even enter: how many mails it received, how many 2FA codes it holds, what's unread. Add another account from the same panel. Nothing inside the inbox, the sidebar or the folders ever jumps accounts by accident. |
| 👤 **Every inbox is an account** | Each mailbox behaves like a standalone account: its mail, its private notes and its own 2FA codes stay inside that space. |
| 🤝 **Share a mailbox — or five** | Hand anyone a guest credential for **as many mailboxes as you pick**: its own username/password (always viewable again, **Regenerate** rolls a fresh pair), a permission list (read · star · archive · delete · send · notes) — **or finer: its own set per mailbox** (the noisy inbox full-access, the private one read-only; “inherit” keeps the credential-wide set), an expiry with presets, a device cap, even a welcome note the guest reads on arrival. Every credential carries its own **device list** and **session list** — disable any of them on the spot — plus live audit, one-press kick, instant revoke and a manual suspension switch with a **freeze-time / keep-counting** choice — suspended guests land on the **blue winter page** with falling snow and the remaining time at the top, the second it happens, no refresh. Guests sign in through the **Shared access** door on the login card, live under a compact **Dynamic Island**, and see nothing but what you handed over — unauthorized controls never render at all. |
| 🛡️ **Account 2FA** | Signing in itself can be protected with TOTP. |

<div align="center">

| **The account circle** — the one and only place accounts switch, with each account's details before you even enter |
|---|
| <img src="docs/img/en/switcher.png" width="620" alt="Account switcher — per-account mails, 2FA codes, unread badge, add account"> |

| **One account, one card** — stat strip, expiry countdown, one-click entry |
|---|
| <img src="docs/img/en/addresses.png" width="620" alt="Addresses — permanent and temporary inboxes with TTL and forwarding"> |

</div>


## 🔐 The 2FA vault
| | |
|---|---|
| 🔐 **2FA vault — account by account** | A built-in authenticator: live 6-digit codes with a countdown ring, sealed with AES-256-GCM, 77 built-in marks. The vault always opens on the account you are in — and **folders belong to one account each**, so account B's groupings can never swallow account A's keys. |
| ❄️ **Frozen until you decide** | The compose button and the temp-address vault wear an icy snowflake-and-padlock badge while their authorization is missing — the logo stays, the badge tells the truth. Grant the responsibility once and the badge flips to an open flame; the dialog never asks twice. |

<div align="center">

| **The account's own vault** — live codes scoped per account, **folders bound to that account**; temp addresses wear the frozen badge until you decide |
|---|
| <img src="docs/img/en/vault.png" width="620" alt="2FA vault — per-account codes and folders, live countdown rings"> |

</div>


## 📎 Attachments and outgoing mail
| | |
|---|---|
| 📎 **Real outgoing attachments** | The composer takes **files and images** — up to twenty files, 20 MB each, 20 MB per letter (Gmail's own ceiling) — with live image thumbnails and desktop-style drag-and-drop onto the body. They go out through your provider *and* stay in the sent copy, downloadable exactly like incoming mail — with Cc/Bcc, per-account signatures and reusable templates beside them. |
| 📤 **Outgoing mail — optional, guided** | Connect **Brevo or Resend** — many sender emails, many API keys. The settings room walks a beginner through the three steps (register at the provider, the full @ address, key + «Check API»), the composer **names the service** each letter rides — a real picker when several share one domain — and a deliverability card shows the honest SPF/DKIM/DMARC work that keeps letters out of Spam. It never gates the rest of the app. |

## 🌐 Domains
| | |
|---|---|
| 🌐 **Domain connect wizard** | Add a domain and it takes your hand: a crisp connect guide, then a verification code you mail to your own domain. The screen re-checks itself every few seconds until the loop proves itself — and mailboxes unlock. Walked away mid-way? The draft waits in the setup screen and on the domains page with a **Continue** button — nobody ever retypes a domain. |

<div align="center">

| **Every domain, one card** — lifecycle trail, stat strip, Active & Catch-all keys, a heartbeat ring when mail is flowing; the Details button opens the full dossier |
|---|
| <img src="docs/img/en/domains.png" width="620" alt="Domains — status chips, catch-all switches, inbox counts, details dossier"> |

| **The domain dossier** — live DNS verdicts (MX, SPF), a troubleshooting list that names each problem with its fix, and the exact records to compare against |
|---|
| <img src="docs/img/en/domain-details.png" width="620" alt="Domain dossier — live DNS status and full troubleshooting with the correct records"> |

</div>


## 🩺 Health, storage and self-repair
| | |
|---|---|
| 🩺 **System health, on stage** | A full health report in Settings: D1 connection with live latency, every table with its row count and column state, the cron heartbeat, and the mail flow — each with its own fix button. |
| 🚨 **Problems announce themselves** | When something serious breaks — D1 unreachable, tables missing, schema outdated, mail stalled — a banner appears above the app with the cause and the one-press fix. You hear it from your app first, never from a broken inbox. |
| 🔎 **D1 inspector** | The setup screen lists every expected table with its row count; build the missing ones with a button, drop the strays, keep your database honest. The health tab carries the same inspector, forever. |
| 🧹 **Auto-cleanup** | An hourly cron expires temporary inboxes and purges old mail — and its heartbeat shows up in the health tab. |

<div align="center">

| **The fuel gauge** — one D1 database is the whole disk, and the card owns it: a ring that draws itself in, bytes and percentage counting up, a segmented bar growing from zero, a live mini rail per kind, and the quota editor with the auto-clean permission |
|---|
| <img src="docs/img/en/storage.png" width="620" alt="Storage management — animated ring gauge, segmented bar, per-kind rows, quota editor"> |

| **Mission control for your database** — a score ring that reads the database itself, connection, tables, cron heartbeat, mail flow; every problem carries its own fix button |
|---|
| <img src="docs/img/en/health.png" width="620" alt="System health — score ring, D1 connection, tables and columns, cron heartbeat, mail flow"> |

</div>


## 🎨 The look and the feel
| | |
|---|---|
| 🎨 **A room that matches your color** | The whole environment repaints with the palette you pick — **fourteen palettes named after their actual color** (orchid and sand joined in 3.2.5), each one re-tinting the stage glow, the beams, the glass and every accent in one breath. One living backdrop, always alive — no settings row needed. |
| ⌘ **Command palette** | Press <kbd>Ctrl/⌘</kbd>+<kbd>K</kbd> anywhere: jump to anything, run actions, search mail live as you type. |
| 🌙 **Liquid-glass UI** | Dark & Daylight themes, fourteen color palettes named by their color, one living backdrop, Persian (RTL) + English — AA-contrast meta text and a settings room with a sticky section rail, live search and one-press reset. |
| 📱 **Truly responsive** | From a 320px phone to a 1920px desktop — panes fold into drawers and bottom sheets. |
| 🔒 **Your data, your rules** | Your D1, your keys, your domain. Nobody else holds your mail. |

<div align="center">

| **One keystroke from anywhere to everywhere** |
|---|
| <img src="docs/img/en/cmdk.png" width="620" alt="Command palette — navigation, actions, live mail search"> |

| **Daylight mode** |
|---|
| <img src="docs/img/en/light.png" width="620" alt="Daylight theme"> |

| **The whole cockpit, in a shirt pocket** — and the player rides along: a letter's songs play right there, the Dynamic Island hanging under the top bar |
|---|
| <img src="docs/img/en/mobile.png" width="300" alt="Mobile inbox"> <img src="docs/img/en/mobile-player.png" width="300" alt="Mobile reader with the risen audio player"> |

| **The pointer's wardrobe** — seven living cursor designs in Settings → Appearance; animated faces (a busy orbit while the app works, a burst on click) that hold themselves across the whole app |
|---|
| <img src="docs/img/en/appearance.png" width="620" alt="The cursor wardrobe in Settings → Appearance — seven designs with live previews"> |

</div>

## What's new in 3.3.4 — Simple mode for weak systems, and a room that rests when you do

3.3.4 answers a field report from MORY: with only Cmail open, a laptop's GPU sat at 74% (70 °C) on the discrete card and 46% on the integrated one. The room itself was the cost — a full-screen stage with two turning 145vmax/105vmax conic beams behind `filter: blur(90px)`, three drifting blurred glows and an SVG grain layer, about 65 live `backdrop-filter` glass rules on top of that, and timers that kept working in a buried tab. The liquid-glass look stays the default; the heavy room now knows when to stop, and weak systems get a genuinely simple theme.

- 🪶 **Simple (lite) mode — Settings → Appearance → Display mode → Simple (lite).** One press swaps the moving stage, grain, every backdrop blur, decorative animation and the custom pointer for flat, opaque cards and native controls. It opens in Daylight, keeps every feature (mail, compose, vault, domains, settings, both languages and RTL), and remembers the choice on the device. Dark is still available inside Simple mode. The full-glass option sits beside it, and *Reset appearance* returns to full glass.
- 🧠 **Weak systems are recognised automatically.** `prefers-reduced-motion`, Save-Data, 2 GB of device memory or 2 logical cores turn Simple mode on until the user picks either mode by hand. An automatic start says so under the switch.
- 🌙 **Idle and hidden tabs stop painting.** After 8 quiet seconds the decorative ambient animations pause (stage, auroras, breathing dots/badges); menus, dialogs, toasts and page entrances keep working. The first pointer, key, wheel, touch or scroll wakes the room. A hidden tab pauses immediately and catches up when it returns.
- 🧭 **Field round — top bar, layout jumps and the bell.** The pill bar respects top/side safe areas, keeps 44 px touch targets and truncates long names; the saved language, theme and Simple mode apply before the first paint (no whole-page RTL↔LTR flip), the mail view no longer double-pads, the progress bar moves with `transform`, mobile rows are two lines with matching skeletons and list refreshes anchor the visible row; the bell baseline no longer depends on Chrome notifications, stale polls merge live arrivals, its panel closes on navigation and repositions on resize, and every action shows pending/error feedback.
- 🪄 **First-run intro.** On the very first launch Cmail now opens a three-step welcome with a live preview: pick Persian or English (RTL/LTR), Dark or Daylight, Full glass or Simple, an accent colour and a cursor design — each choice applies at once and is explained. *Settings → Appearance → Show intro again* replays it any time.
- 🖱️ **A cooler cursor wardrobe.** Eleven hand-drawn pointer designs (including Bolt, Little ghost, Rocket and Crown), a direct `pointerrawupdate` follower with no frame queue, working size dial, and a matching static cursor inside email reading frames. Simple mode turns the custom cursor and its controls off automatically.
- ✉️ **Compose, notifications and speed.** The compose sheet is compact and bounded (fields 32–43 px, body 130–300 px) with the Send button pinned above menus on phones and desktop; the floating compose button stays fixed above the tab bar. The Notifications tab in Settings opens again (deep link fixed), settings panes load their requests in parallel without collapsing, and the loading skeleton keeps its shape.
- ♿ **Reduced motion is respected everywhere.** One global rule now stops animation and transitions in every component, not only the 18 places that remembered to ask; the custom pointer retires and the stage stays still.
- ⏱️ **The bell poll no longer wakes a hidden tab.** The live SSE wire still delivers events while buried; the 20-second poll sleeps until the tab returns.
- 📱 **Field round 3 — the phone rebuild.** The bottom navigation is a floating glass pill (max 520px, centered above the safe area) with a gliding active indicator and 44px+ targets; tabs compact in landscape; views, FAB and toasts reserve its height; modals fit the screen with fixed head/footer and a scrolling body; the mobile sidebar slides over the list as a drawer. No horizontal overflow from 320px up in Persian and English. Layout shift is gone: the filter bar reserves its height, the slow-load strip floats over the list, and skeleton rows share the exact row height (`--row-h`: 84px phone, 82px ≤360px, 58px desktop) — measured **CLS 0.051 → 0** with a 1-second delayed mail API at 390×844.
- 📬 **Gmail-style mail list.** Circular colored avatars, bold unread sender and subject with accent time, separate subject and snippet lines on phones (one-line rows on desktop), smart dates (time today, Yesterday, short date, full year), star, attachment/note/folder flags, filter chips (All · Unread · Starred · Attachments with live counts), sort menu (Newest · Oldest · Sender · Unread first, remembered), search with a clear key, phone selection mode with avatar→checkbox swap, sideways-scrolling bulk actions and per-filter empty states.
- 🖱️ **Mouse-only pointer with every state designed.** The custom cursor starts only when a fine, hover-capable pointer exists and the first real mouse move arrives; touch devices never see it. States: default, link (↗ + halo ring), grab (dashed ring + ✥), text (glass caret replaces the dot), busy (orbit spinner + dashed ring), not-allowed (red dashed ring + ✕), resize-x / resize-y / resize, and press burst — all disabled in Simple mode, with the Settings card explaining the mouse requirement and locking tiles on touch devices.
- ✉️ **Sending fields right-sized.** Two-column identity grid (one column on phones), 46px fields (48px, 16px text on touch), clear labels, required marks, helpers, inline errors, email keyboard/autofill hints, show/hide eye inside the API key, Save validating every row with a named error instead of silently dropping it, and a proper test-send grid.
- 🌐 **Add domain, step by step.** A shared guide now powers the Add-domain modal, connect wizard, DNS guide and dossier: what the domain does, four Cloudflare steps with a dashboard link, the exact records (3 MX at @ with priorities 10/20/30 + SPF TXT) each with its own copy button, how to check, green/amber/red result states with fixes, five common mistakes, plus an Add modal that normalizes pasted URLs, previews mailboxes, validates inline and disables Save until valid.
- ✨ **Cheap extras:** View Transitions API with a transform/opacity fallback (off in Simple/reduced motion), press/hover micro-interactions, haptics on send/delete/long-press select, mouse-only composer resize grip, system font stack in Simple mode, and reduced-motion/Simple guards for all new animation.
- 🧪 **Focused v3.3.4 suites** check mode selection, automatic detection, persistence across reloads, idle/hidden pause, both-language strings, the built bundle, the top bar / layout-jump / bell fixes, plus the intro, cursor wardrobe, compose sheet, notifications tab, parallel panes and FAB position.

Tested: `tsc` clean, i18n parity **1266/1266**, security matrix **113/113**, v3.3.2 send-gate suite **21/21**, v3.3.3 suite **15/15**, v3.3.4 suite **31/31**, v3.3.4 UI suite **61/61**, v3.3.4 round 3 suite **54/54**, legacy v3.2.8 **28/28**, v3.2.9 **48/48**, v3.2.6 **22/22**, v3.2.5 **47/47**; browser checks at 320–1280 px in fa/en measured zero horizontal overflow, a centered glass pill tabbar with 44px+ tabs, row heights 82/84/58 px matching their skeletons, and **CLS 0** with a 1-second delayed mail API at 390×844 (list scrollTop unchanged across refresh); touch emulation showed no cursor/follower, 16px/48px sending fields and a locked cursor card. On the earlier round, CLS was **0** on inbox, bell, compose and settings tabs, with the Notifications tab ready in ~70 ms and the General pane (three parallel requests) in ~350 ms. GPU temperature on a real laptop and real phone hardware were not measured here — the automated checks ran in a headless VM; a manual check on MORY's machine and Erfan's phone is still worthwhile.

## What's new in 3.3.3 — the sending room learns to guide, the composer names the service, and the letters learn the way out of Spam

3.3.3 is the clarity release, built from the same conversation that produced 3.3.2's fix: the fix worked, but the room around it still read like an engineer's notepad. One sentence told the story — «I could not register my domain and press Check, because nobody told me I first have to add something at my provider and type the address WITH the @». So the sending pane became a **guided room**, the composer **names the service** every letter rides, and a **deliverability card** takes on the other half of the report: letters landing in Spam.

<div align="center">

| **The guided room** — three numbered steps stand above the form: register the sender at the provider first (with the provider's own doors to walk through), type the FULL address with the @, then the key and «Check API». Every field wears a label, and as you type the address its **domain echoes underneath** — the exact string the provider will verify — or a plain warning when a bare domain arrives without its @ |
|---|
| <img src="docs/img/en/sending.png" width="620" alt="The guided sending room — three steps, labeled fields, the live domain echo"> |

| **The composer names the service** — under the From picker, a «Sending via» line shows the exact API + sender email that will carry the letter; when two services share one domain it becomes a real picker, not a silent guess |
|---|
| <img src="docs/img/en/compose-via.png" width="620" alt="The composer's Sending-via line naming the service that carries the letter"> |

</div>

What changed under the hood:

- 🧭 **The sending pane grew a guide, labels, and a live domain echo.** Three numbered steps with direct links (Brevo's domain-auth guide, Resend's Domains, both providers' API-key pages) stand above the form; every input has a real label; and the sender-email field now talks back while you type: a valid address → «this sender's domain: … — mailboxes on this domain send through this service», a bare domain → «the address is incomplete — it needs one @». The «add service» gesture is a whole dashed card, and the save row carries its own hint.
- 📮 **The composer says which API and address will send — and lets you choose.** `/api/emails/sendable-domains` now also returns the **senders with their ids**; the compose sheet shows a «Sending via» line naming the exact service (provider · sender email) behind the chosen mailbox, and when several services share one domain it becomes a select. The choice rides to `/api/emails/send` as `identity_id` — honoured only when its domain still matches the mailbox; a stale id falls back to the domain match, never to a cross-domain send.
- 📬 **The Spam answer — honest, not magic.** Every letter now rides with its own paperwork: a well-formed **Message-ID rooted at the sender's domain** and an X-Mailer mark go out as custom headers (both providers pass them through). And because no code can promise the INBOX, the settings pane grew a **deliverability card**: what SPF/DKIM/DMARC actually do, the exact steps per provider (Brevo's code + DKIM CNAMEs + DMARC — with the Cloudflare grey-cloud warning; Resend's `resend._domainkey` + SPF + MX rows from its Records tab), a **copyable DMARC starter record**, and the five habits in your own hands (one steady sender, warm the volume gradually, no ALL-CAPS or link piles, keep the plain-text part, test to your own Gmail and Outlook). Cmail already sends text + HTML together — that balance keeps the spam score down.
- 🌐 **The honest sentence got tidier.** The `domain_not_sending` detail lists each domain once, no matter how many services share it.

Tested: `tsc` clean, i18n parity **1116/1116**, the security matrix green on a fresh local install (**113/113**), the v3.3.2 send-gate suite (**21/21**), the new v3.3.3 suite (**15/15** — same-domain sender ids, the explicit-identity send, the other-domain refusal, the stale-id fallback, the paperwork in the bundle), and the room walked live in both languages.

## What's new in 3.3.2 — the send section speaks the provider's language, and every sending service shows its face

3.3.2 is the send-fix release, built from one loud field report: **the letter would not send** — API key correct, domain registered — while the corner toast said the email form was wrong and a **422** glared from the detail. The 422 was never Cmail's own answer: it was the provider (Brevo/Resend) refusing a sender whose domain it had never heard of, while the composer happily offered **every mailbox** as the From. Now sending is **domain-bound to the registered sending services**, those services are **many** (many sender emails, many API keys), and every one of them can be **checked with your own eyes** — before anything is saved.

What changed under the hood:

- 🚫 **The silent 422 is gone, solved from the root.** `/api/emails/send` now **resolves the sending identity whose domain equals the chosen mailbox's domain**; a mailbox on a domain no service knows is refused **before** the provider is ever called, with one honest sentence (`domain_not_sending`) plus the list of domains that CAN send — no more cryptic `resend_422: …` after the fact.
- 👁️ **The composer shows the gate instead of guessing.** It asks `/api/emails/sendable-domains` first: mailboxes on registered domains stay selectable, the rest wear «domain not registered» on their face and lose their click when a registered sender exists; the **registered domains sit under the picker in plain sight**, and the From row now carries its own error line, so the server's verdict lands next to the field it belongs to.
- 🧩 **Many sender emails, many API keys.** The single (provider + key + from) quartet grew into **sending identities** — one provider, one sealed API key (the same AES-GCM vault cipher), one sender email each, up to ten, every domain its own service. The settings pane's sending card is rebuilt around the list: add, fill, remove, save. Instances set up before 3.3.2 keep working unchanged — the legacy four settings answer as one identity until the panel saves the list.
- 🛡️ **«Check API» — see it with your own eyes.** Each identity row carries its own probe: the provider is asked over its **own read endpoints** (Brevo `GET /v3/senders`, Resend `GET /v3/domains`) — **no letter is sent** — and the verdict lands as two plain lines (the key is valid / was rejected, the sender/domain is registered / not registered) **plus the provider's own list** of senders or domains with their verified state. A freshly typed key can be checked **before** it is saved. Admin-only, rate-limited like the test send.
- ✉️ **The test send picks its service.** «Send test as» chooses the identity; the letter rides that provider and that sender. And `sending_ready` — the compose lock everywhere — is now the identities' truth: at least one service with a key and a sender email.

Tested: `tsc` clean, i18n parity **1083/1083**, the security matrix green on a fresh local install (**113/113**, the send and test-send rate storms included), the bundle built with the 3.3.2 stamp.

## What's new in 3.3.1 — the counter keeps its word, Chrome speaks the instant a letter lands, and the island is a pill again

3.3.1 is the honesty release, built from four field reports: the bell's counter **showed nonsense numbers** (it counts each moment exactly once now), a letter that landed **never rang Chrome while the test button always did** (the two doors the live path had and the test did not are gone), the music island's **closed state still seized the page** (it is rebuilt from zero — the closed island is a pill, full stop), and the **version beside the logo went stale** (the build's own stamp is the truth now). Plus one wish granted: the **cursor wears a size** — small, standard, large.

What changed under the hood:

- 🔢 **The bell's counter cannot be fooled anymore.** The live wire (SSE) reads the event log every 3 seconds while the 20-second poll reads it too — an event both of them saw was counted twice, the badge climbed, the next poll pulled it back down: up, down, up, «nonsense». The badge now counts a moment **only when the current snapshot has never met its id**; the stream's payload also arrives **parsed and boolean-typed** (the raw JSON string and the bare `0/1` `seen` once painted garbage rows and misread the seen-flag until the next poll corrected them), and the client still forgives an older worker's raw shape.
- 🔔 **A real letter always rings now — the quiet gate is gone.** The audit found the two doors the live path had and the Settings test did not: a «stay quiet while the panel is in view» switch that swallowed every event the user was watching arrive, and a service-worker registration that could answer **before its worker was active** — `showNotification` then throws, Android has no plain-constructor fallback, and the moment dies in silence. The switch is removed (the standing rule wins: **every announcement reaches the user at once**), and the pipe now waits for the worker to be truly alive (bounded, so it can never hang) before it speaks.
- 🏝️ **The island is built from zero: the pill IS the closed island.** The old build kept the pill and the expanded face inside one morphing wrapper — fragile collapse tricks, and the closed state could still paint a blob over the page. The new architecture cannot lie: a **content-sized capsule** (disc, one line of title, the equalizer, **its own X**) whose width is the width of its own text — it can never span the page on any device at any size. The expanded player is a **separate card** that hangs under the pill and **does not exist until it is opened** (`display: none`, no half-collapsed grids). The pill tap toggles, a press anywhere outside stands the card down, Escape collapses first and closes second.
- 🖱️ **The cursor wears a size — one standard range.** Small, standard, large: one CSS variable (`--cur-scale`) every face measures itself against, so the dial lands instantly, rides every design, and is remembered for every boot. The three stops sit right under the design tiles in Settings → Appearance.
- 🏷️ **The version beside the logo tells the truth.** `appVersion()` used to let the deployment's `APP_VERSION` var outrank the build-stamped version — a release cut with an older wrangler var reported an old version forever. The **build stamp wins** now; the env var only answers for bundles built before the stamp existed. The chip beside the logo shows the major.minor pair, synced with every release.

Tested: `tsc` clean, i18n parity **1065/1065**, the security matrix green on a fresh local install, plus a functional round on the dev build: the stream payload arrives parsed with a boolean `seen`, a replayed event no longer double-counts, the closed island is a pill whose card does not exist until opened, and the size dial lands on `<html>` before first paint.

## What's new in 3.3.0 — the island keeps its size, the cursor answers everywhere, and the moment arrives the second it happens

3.3.0 is the corrections release, built straight from the field reports: the Dynamic Island **stayed a giant blob over the page** (it doesn't anymore), the cursor wardrobe **never applied at all** on exactly the devices that picked it (it applies everywhere now), the notifications **arrived late or never** (they arrive the second the event is written — a live wire, not a throttled timer), and the settings grew a real **cron section** with the run's status, its hours and a hand-run button.

<div align="center">

| **The island, finally the size of an island** — the collapsed pill is one compact 320×54 capsule under the top bar; the letter, the attachments and the whole page stand fully visible behind it. The bug was one CSS line: the expand/collapse trick (`grid-template-rows: 0fr`) only ever sized the FIRST row of the expanded face, while its other six elements grew to natural height — the «collapsed» island kept painting a 320×376 blob over the page. Every expanded-face element now lives inside **one clip row**, so collapse really collapses; the open face scrolls itself on small screens instead of pushing past them |
|---|
| <img src="docs/img/en/island.png" width="620" alt="The fixed Dynamic Island — a compact pill under the top bar with the letter fully visible"> |

| **The cron card** — Settings → System health names the truth in one place: the **status chip** (Success / Failed), the **last run and its duration**, the **run schedule** with a live next-run estimate, the **recent-runs log**, and a **Run now** button that executes the very same hourly sweep by hand. The outcome is **tracked server-side** (migration-free settings rows: ok / duration / the last 10 runs) for both the hourly trigger and the manual press — a failing sweep is a NAMED failure now, not a silent one |
|---|
| <img src="docs/img/en/cron.png" width="620" alt="The cron card — status chip, last run, duration, schedule, recent runs and the manual Run now"> |

</div>

What changed under the hood:

- 🏝️ **The island's collapse was an illusion — fixed at the root.** `.island__full` declared `grid-template-rows: 0fr` but carried **seven direct children**: only the first row shrinks to zero, the rest become implicit auto rows. So the «collapsed» player kept painting its glass background over a 320×376 rectangle — the «the island takes the whole page» report, reproduced and fixed. One `.island__clip` row wraps the whole expanded face now (the morph animation is untouched), and the open face gains `max-height` + `overflow-y: auto` so even a long queue can never push past the viewport.
- 🖱️ **The cursor wardrobe applies everywhere — the silent gate is gone.** The whole wardrobe stood behind a `matchMedia('(pointer: fine)')` probe, and that probe **lies on touch-first devices**: Android with a mouse, touch laptops, Chromebooks report coarse — the tile was picked, the choice was saved, and **nothing ever appeared** (the exact «the cursors don't apply» report). The gate is removed: the design applies on every device, the follower rides mouse and pen, and a **touch tap fires the burst ring at the touch point** without ever sticking a dot to a scrolling finger. Verified live: pick a tile → `cur-fx-on` lands on `<html>`, the follower builds, and it follows the pointer on the very first frame.
- ⚡ **Notifications ride a live wire — the second the event is written.** A buried tab's timers are throttled to one tick a minute — or one an hour — which is why «notifications never come». The bell now opens **`/api/admin/stream`**, a Server-Sent-Events line that pushes every new bell event **the moment the worker writes it** (network pushes are not timers; they fire with the tab buried exactly as in front). The 20-second poll stays as the safety net, both paths share one dedupe table, and EventSource reconnects itself with `Last-Event-ID` resuming where it left off.
- 📬 **A letter that arrives late still rings.** The mail notification used to die behind a **120-second freshness window**: a letter the throttled tab only saw an hour later failed the check and was silent forever. The notification now dedupes by **letter id** instead of age — late news is news; the island keeps its own freshness manners. The bell's Chrome path carried a real bug too: it compared `ev.created_at`, a field the payload never sent (`at` is the real name), so the order guard compared against `NaN` and never guarded — fixed. The service worker registers **at boot** (not only after opting in), and a tab that just woke polls **this second** (visibility + focus catch-up), not on the next timer tick.
- ⏱️ **The cron leaves a paper trail.** `runCleanupTracked` wraps the hourly sweep (both the scheduled trigger and the manual run): the outcome, the duration and the last 10 runs land in settings rows the cron card reads. The manual run's toast tells the truth too — **succeeded** or **failed**, never a generic «done».
- 🌐 **Every word ships in both languages** — the cron card, its log rows, the run toasts; the Persian card mirrors RTL like the rest of the panel.

Tested: `tsc` clean, i18n parity **1062/1062**, the security matrix **113/113** on a fresh local install, and a live browser round on the dev build: the collapsed island measured **320×54** (was 320×376), the expanded face carrying the letter's papers and the queue, the cursor follower applied and riding the pointer with `pointer: fine` false, the SSE stream pushing an inserted event in **~3 s** and the badge climbing, the manual cron run flipping the card to **Success** with the run log below it.

## What's new in 3.2.9 — the island learns manners, the winter gets its page, and access gets finer

3.2.9 is the response release: the music player was **rebuilt from zero** into a real **Dynamic Island** — the play icon can never lie again, seeking obeys the finger, the download button finally looks like one; a suspended share now turns the whole page into a **blue winter** — falling snow, a turning snowflake, the **remaining time pinned at the very top** — and it rises **the second the admin suspends, no refresh**; permissions grow a **finer hand** (their own set per mailbox); the bell grows hands; the cursor wardrobe starts **moving**; and Chrome notifications **actually arrive** now — even when the tab is buried.

<div align="center">

| **The Dynamic Island** — one compact pill hangs under the top bar and breathes with the sound; tapped, it morphs with one spring into the full player: the seek rail that answers the finger and moves the stream exactly once on the release, the queue, volume, speed and a download button that looks like one |
|---|
| <img src="docs/img/en/player.png" width="620" alt="The Dynamic Island player — compact pill morphing into the full glass player"> |

| **The winter page** — a suspended share no longer hides behind a card: the whole page turns blue with real falling snow, a turning snowflake, and the remaining subscription time pinned where the first glance lands. It rises **the second** suspension happens (the server's own word, no refresh) and melts back the moment it is lifted |
|---|
| <img src="docs/img/en/snow.png" width="620" alt="The suspended-share winter page — blue stage, falling snow, the remaining time at the top"> |

| **The bell grows hands** — every row carries its own mark-read and delete, the whole feed clears in one press, the unseen badge counts per row (0018), and a mail row walks to **that letter in that mailbox** — the reader switches accounts by itself |
|---|
| <img src="docs/img/en/bell.png" width="620" alt="The bell panel with per-row mark-read and delete on every event"> |

</div>

What changed under the hood:

- 🏝️ **The player, built again from zero.** The old docked bar was nine buttons fighting for one line — the play icon fought its own CSS, the rail fought its neighbours, seeking lost. The new **Dynamic Island** hangs under the top bar as one compact pill that bothers nothing, breathes its equalizer, and **morphs into the full player with one spring**: a thumb-wide seek rail (**commit-on-release with a live preview** — the stream moves exactly once), the queue, volume with mute memory, speed cycling, Media Session on the lock screen, object URLs revoked the moment a track leaves, and one rAF paint clock that stops when nothing needs painting (its handles are cached once at build — no lookups per frame). The **download rides the honest pipeline** and wears a real button now. And the expanded face carries **the letter's own papers** — the subject, the sender and the landing time of the very email whose sound is playing — on one quiet strip, no dead button to reach them.
- ❄️ **Suspension becomes a page — and lands instantly.** The frozen page is a full **blue stage**: 34 independent snow flakes with their own size, drift and sway, a slowly turning snowflake, and the **remaining time at the top** (a live countdown; a frozen clock shows its constant). The keepalive now **listens to `/me`'s `suspended` flag** and every endpoint that answers `403 suspended_share` raises the page the same second — no refresh anywhere — and the page melts back when the admin unsuspends.
- 🎚️ **Permissions, the finer hand (migration 0017).** A credential may hold many mailboxes; now **each mailbox can carry its own permission set** — the noisy inbox full-access, the private one strictly read-only. "Inherit" keeps the credential-wide set; once a mailbox has its own set, "read" stays the floor. Every scoped endpoint obeys: star, delete, archive/move, bulk selections (fail-closed across mailboxes), read-all, notes, folders, compose. The share editor wears the **per-mailbox matrix**; carried overrides survive mailbox-set rewrites; guests see exactly their own powers.
- 🔔 **The bell, row by row (migration 0018).** Events carry their own seen bit: **mark one row read**, **delete one row**, or **clear the whole feed** — the badge counts per row and never lies. Opening the panel no longer silently reads everything; the admin decides.
- 🖱️ **The cursor wardrobe truly moves.** An image cursor can never animate — Chrome plays exactly one frame of it, which is why the first wardrobe attempt sat still. The pointer is **drawn by the app now**: one small glass follower rides the pointer (a rAF-coalesced transform, nothing else moves), the native arrow steps aside, and **every state is a CSS animation every engine can play** — the design breathes at rest, a **halo rises over everything one can press**, a **burst ring flies while the button is down**, and an **orbiting spark rides along while any request is in flight**. Applied once on the document element, the choice **holds itself across the whole app**; text fields keep the native I-beam (the follower steps aside), touch screens never see any of it, and `prefers-reduced-motion` calms everything down.
- 📣 **Chrome notifications actually arrive — for every system moment.** Two real defects fell: the poll **died when the tab hid** — exactly when a notification should fire — so a buried tab still breathes; and the **first letter of a session** (unread 0 → 1) never counted as growth — now any growth announces itself. And the owner's rule stands now in full: **whatever reaches the bell reaches Chrome too** — a fresh letter, an expired temp inbox, a retention sweep, a storage warning — each moment walks straight into the browser's own notifications with the same title, the same one-line story and the same jump, fired the second the 20-second poll sees it (buried tab included, at most four at once so a busy minute never becomes a wall of bubbles). The quiet switch is now an opt-out: by default every event notifies **even while the panel stands in view**, and if the service worker ever fails to register the plain Notification constructor takes over — the pipe does not go dark.
- 🩺 **The cron error carries its own answer.** The health panel's `cron_dead` warning gained a **Run now** button: one press executes the whole hourly sweep — expired temp inboxes swept, retention applied, stale sessions and dead shares removed — and the fresh heartbeat retires the warning.
- 📱 **The drawer owns the phone screen.** While the mail sidebar is open on a phone, the pill bar, the tabbar, the island and every floating chip **step aside** — the top used to keep floating over the menu's glass and catching its taps. And the notifications section no longer describes the mouse cursor (which lives in Appearance) — the copy tells the truth now.

Tested: `tsc` clean, i18n parity **1051/1051**, the security matrix **113/113** (the read-only guest still hits the perm wall before existence), v3.2 **22/22**, v3.2.2 **29/29**, v3.2.3 **14/14**, v3.2.5 **47/47**, v3.2.6 **22/22**, v3.2.8 **28/28**, the v3.2.9 suite **48/48** — re-run end to end after this round on a fresh local install — per-mailbox sets end to end (deny on the read-only box, pass on the inheriting one, the override surviving a mailbox-set rewrite), the bell's row manners, the manual maintenance run, and the live-suspension contract — plus a **27-check visual smoke** on a real browser: the island rising/morphing/seeking/closing, the snow page falling, the drawer owning the screen, the cursor follower breathing/pressing/orbiting app-wide.

## What's new in 3.2.8 — Chrome speaks, the bell rings, and every player gets new clothes

3.2.8 is the attention release: the panel can now reach you while you are somewhere else — **Chrome announces the letter and one tap on the notification opens that very letter**; the owner gets a **glass bell** that remembers the system's moments; the **pointer joins the wardrobe**; and every player — audio, video, lightbox — got its polish round.

<div align="center">

| **The system bell** — one glass bell at the top, the owner's eyes only: a badge with the unseen count, the live gauges (the disk, the cron's heartbeat, the last mail) and every moment in a human sentence — a letter landed, a temp inbox was swept away, retention let go, the auto-clean freed room; one click walks to the very place it talks about |
|---|
| <img src="docs/img/en/bell.png" width="620" alt="The admin bell panel — the live gauges and the event feed, all in glass"> |

| **Notifications, told honestly** — a settings room of its own: the permission chip that says the truth (granted · denied · not asked yet), the enable key, the background-only toggle and a test button that exercises the whole pipe |
|---|
| <img src="docs/img/en/notifications.png" width="620" alt="The notifications settings room — the permission state, the enable key, the background-only toggle and the test button"> |

| **The player window, now with its own light** — a live spectrum breathing behind the spinning disc, the loop key beside the speed, a queue whose little bars ride the real sound |
|---|
| <img src="docs/img/en/player.png" width="620" alt="The expanded player window — the spinning disc, the live spectrum, the loop key, volume, speed and the queue"> |

| **The lightbox's filmstrip** — every picture of the letter as a thumb on a glass rail, the live one lit; the zoom reads itself honestly |
|---|
| <img src="docs/img/en/lightbox.png" width="620" alt="The lightbox with its filmstrip rail, the honest zoom counter and the download"> |

| **The video player, drawn in the house glass** — no more the browser's bare controls: a railed seek with the buffered trail and commit-on-release scrubbing, fa-digit clocks, a big center play, ±10 skippers, speed, volume with mute memory, PiP and true fullscreen — and the keyboard: Space · ←/→ · M · F |
|---|
| <img src="docs/img/en/video.png" width="620" alt="The custom video player — the glass control bar, the railed seek with the buffered trail, the center play, PiP and fullscreen"> |

</div>

- 🔔 **Chrome notifications, end to end.** Flip the key in **Settings → Notifications** and the browser asks right there. From then on, a letter that lands **while the panel is not in view** becomes a real system notification — sender + subject — and **one tap opens that very letter**: a service worker at `/sw.js` focuses the living window and hands it the deep link, or opens a fresh one. The room tells the truth in every state — *granted*, *denied* (with the way back through the browser's own settings), *not asked yet*, and *unsupported*: a browser without the API gets a word, never a broken switch. **Background-only** is on by default: when the inbox is on screen, its own island announces and Chrome stays quiet. And a **test notification** exercises the whole pipe in one tap.
- 🔔 **The system bell.** A little glass bell rides the top bar for the admin: a **badge with the unseen count** and a panel carrying the **live gauges** (the disk's percentage, the cron's heartbeat, the last mail) plus the **event feed** — a letter landed (with a click that opens it), a temp inbox was swept away, retention let letters go, the auto-clean freed room, the disk hit its ceiling. Everything the panel has shown counts as seen in one press; the hourly cron prunes the log so it can never become the disk's own bloat (migration **0016**). Guests never see it — the endpoints refuse them at the door.
- 🖱️ **The pointer joins the wardrobe.** Settings → Appearance grew a **cursor card**: seven designs — the default, a glass orb, a heart, a star, a paw, a gem, a comet — each with a main face and a "hand" face for the things one can press. The tap applies **the very moment you click**, the choice survives reloads, and the I-beam stays native inside text fields — pretty never costs usability.
- 🎛️ **The audio window paints its own light.** A **live spectrum** now breathes behind the spinning disc — 48 bars off a WebAudio analyser, tinted with the mood's accent, wired only when real user activation stands behind the sound, because a decoration must never stall the song. The queue's "now" row rides the same data. And two small memories arrived: a **loop key** (off → all → one) beside the speed, and **volume + speed that survive the session**.
- 🎥 **The video player got its own glass.** The browser's bare controls are gone: the film wears a **glass control bar** — a railed seek with the **buffered trail** and commit-on-release scrubbing, fa-digit clocks, a big center play, **±10-second skippers**, **speed cycling**, **volume with mute memory**, **picture-in-picture**, **true fullscreen** — and the keyboard: <kbd>Space</kbd> · <kbd>←</kbd>/<kbd>→</kbd> · <kbd>M</kbd> · <kbd>F</kbd>. The resume memory stays: the film reopens exactly where the eye left it.
- 🖼️ **The lightbox grew a filmstrip.** Every picture of the letter sits as a thumb on a glass rail at the bottom — the live one lit, one click jumps straight there — and the zoom counter **reads itself honestly** while you pinch and wheel.

Tested: `tsc` clean, i18n parity **1034/1034**, the security matrix **113/113** on a fresh install (the bell's endpoints refuse guests), the v3.2 suite **22/22**, v3.2.2 **29/29**, v3.2.3 **14/14**, v3.2.5 **47/47**, v3.2.6 **22/22**, and the new v3.2.8 suite **28/28** — the `/sw.js` worker and its headers, the bell's honest gates, the cron's real events (the temp sweep, retention, storage), the seen-marking flow, and the manual cleanup ringing the bell too.

<details>
<summary><b>3.2.6 — the player becomes a window, and every number learns the truth</b></summary>

## What's new in 3.2.6 — the player becomes a window, and every number learns the truth

3.2.6 is the media release the panel was asking for: the music player stops being a bar and becomes a **window that descends from the top of the page**, videos get their own professional player, pictures get hands, the download button can no longer hand you a useless file — and the unread badge finally says what you can actually see.

<div align="center">

| **The player takes the stage** — a song starts and the window **descends from the top edge with a spring**: an aurora breathing behind the glass, an equalizer dancing with the sound, the letter's audio files as one playlist with next/prev, a wave seek that previews under the finger and commits on the release, speed cycling, volume and the honest download — all from the bar itself; tap it and the full window unfolds: a spinning vinyl disc, the visible queue, the comet knob |
|---|
| <img src="docs/img/en/player.png" width="620" alt="The audio player descended from the top edge — aurora glow, dancing equalizer, playlist, wave seek with the comet knob, speed and volume"> |

</div>

- 🎬 **The player hangs from the top — and unfolds into a window.** The bar now **descends from the top edge with a spring**, right under the pill bar, the Climind-W way. Tap its body and the full player window unfolds in place: a **vinyl disc that spins while the sound flows**, the letter's audios as a **visible queue** with the playing row lit, a thumb-wide seek rail with a **glowing comet knob**, the clocks on both ends, and every control — play, prev/next, volume, speed, download, collapse. <kbd>Space</kbd> toggles, <kbd>←</kbd>/<kbd>→</kbd> scrub, <kbd>Esc</kbd> folds the window first and closes the bar second.
- 🧲 **Seeking without the stutter.** The rail answers the finger **instantly** — the fill, the knob and the clock preview while you drag — and the stream itself jumps **once, on the release**. The old per-move `currentTime` storm (every move re-seeking the decoder: the hang you felt) is gone; the paint loop is a `requestAnimationFrame` clock, not the 4 Hz `timeupdate` drip, so the fill glides; the **buffered trail** shows how much of the song has already arrived. And the rail finally learned direction: in Persian the fill grows from the right edge and dragging mirrors with it — 3.2.5 dragged the song backwards in RTL.
- ⬇️ **The download that can never be useless again.** Every download now rides an honest pipeline: the file is **fetched with your session**, refused if the server answers anything but the file itself (a dead session becomes a clear "sign in again" toast — never a saved `.json`), **named from the server's RFC 5987 disposition** (Persian filenames survive) with a content-type extension as the safety net, saved through an object URL, and confirmed with a toast carrying the real name and size. The player, the attachment cards, the lightbox and the viewers all ride it.
- 🎥 **Videos get their own professional player.** Video cards wear a **real frame of the film** as their thumbnail (a range-request preview — the server serves single ranges), and the viewer grew a real control strip: **±10-second skippers**, playback **speed cycling**, **fullscreen**, **picture-in-picture** on the desktop, the honest download — on top of the platform's own touch controls — and the film **remembers where you left it**, reopening exactly there.
- 🖼️ **The lightbox grew hands.** **Pinch** to zoom, **double-tap** to dive in and out, **pan** with one finger while zoomed, **swipe** to flip through the letter's pictures — and the neighbours **preload quietly** so a swipe never lands on a blank frame. The wheel zooms on the desktop.
- 🔢 **The badge beside the mail pill tells the truth now.** It wore the unread sum of **every account**, so the opened mailbox could look clean while the badge kept its meaningless number. Now `/api/auth/me` takes the opened `address_id`, the keepalive and the switcher scope to it, and the count is **incoming only** — a legacy unread outgoing row can never join. The number on top is the number you see.
- ✈️ **The send button crossed the road.** The compose footer now reads the way messengers taught the world: tools first, the draft note after, and the **send key at the far end of the reading direction** — right edge in English, **left edge in Persian** — and the paper plane mirrors itself to fly the way the letter flies.
- 📱 **The phone pass.** The inbox, the reader, the composer, the settings room, the attachment studio and the player were all re-walked at 320–400 px: tighter rows, bigger touch targets, the attachment grid and the video card fitting small screens, the expanded player window sizing itself to the phone.

Tested: `tsc` clean, i18n parity **985/985**, the security matrix **111/111** on a fresh install, the v3.2 feature E2E **22/22**, the v3.2.2 suite **29/29**, the v3.2.3 suite **14/14**, the v3.2.5 suite **47/47**, and the new v3.2.6 suite **22/22** — the address-scoped unread counter (owner, foreign-scope fallback, share guest), the honest download headers (RFC 5987 Persian names, active-type neutralization, byte-exact ranges, the 401 that is never a file).

</details>

<details>
<summary><b>3.2.5 — the inbox grows up, the music travels, and every word tells the truth</b></summary>

## What's new in 3.2.5 — the inbox grows up, the music travels, and every word tells the truth

3.2.5 is the foundation release: the full audit (`AUDIT.md`) became 90+ fixes and a wave of Gmail-grade mail features — an inbox that finally pages, deletes with a real Undo, a player that keeps singing across pages, Cc/Bcc + signatures + templates in the composer, deterministic domain diagnostics, and a settings room with its own section rail.

- 📬 **The inbox pages like Gmail.** The hard 80-mail ceiling is gone: an **Older mail** sentinel at the bottom of the list pulls page after page as you scroll, and a background refresh merges the new arrivals **on top of your deep scroll** instead of truncating it. The sidebar speaks server truth now — the All-mail count and the unread badge come from the database, and a cut that runs past the loaded window wears an honest **“+”**.
- ⌨️ **Keyboard-first, the grown-up set.** <kbd>#</kbd> deletes (with undo), <kbd>r</kbd> replies, <kbd>c</kbd> composes, <kbd>e</kbd> archives into the account's own Archive folder (born on first use), <kbd>?</kbd> opens the shortcut sheet — on top of the <kbd>j</kbd>/<kbd>k</kbd>/<kbd>x</kbd>/<kbd>s</kbd> set that was already there.
- ↩️ **Undo, for real.** Single and bulk deletes leave the screen at once and the DELETE request waits **6 seconds** — the toast's Undo puts every letter back exactly where it came from. Hard delete stays a server fact; a slip just never becomes permanent. Read/unread flips optimistically too.
- 🎛️ **The player survives navigation.** The song no longer dies when you leave the letter — the bar lives **outside the router** and keeps playing across pages and folders; it retires on logout, the privacy wipe or an account switch. The **Media Session API** puts the song on the lock screen with play/pause/prev/next/seek hardware keys, and a dead stream says so instead of staying mute.
- 🧲 **Search learned operators.** `from:` `to:` `subject:` `text:` `folder:` `has:attachment` `is:unread` `is:read` `is:starred` `before:YYYY-MM-DD` `after:YYYY-MM-DD` — composed freely and wildcard-escaped (a literal `100%` finally matches `100%`, not the whole world), plus a server-side `folder=` filter so pages inside one folder are a first-class thing.
- ✉️ **Compose, specialized.** **Cc/Bcc** with field-level validation riding Brevo/Resend and the sent copy's headers; **per-account signatures** (written in the account modal, auto-appended while the sheet is still empty, insertable with the tool key); **templates** saved from the current letter and re-inserted in two taps — all persisted server-side, never in localStorage alone.
- 🩺 **Domain diagnostics turned deterministic.** The dossier's troubleshooting list is **computed on the server from real rows** now — draft/verifying/inactive, the mailbox count, catch-all honesty, the last arrival's age (fresh = healthy, 48 h+ = stale) — and every finding states the exact fix in your language. The guessing game is gone.
- ⚙️ **Settings got a room of its own.** On the desktop a **sticky section rail** carries every section with a one-line description, a live search filters the cards of the pane, and Appearance owns a one-press reset; phones keep the chip strip. **Two premium palettes** (Orchid · Sand) join the wall — fourteen now.
- 🛡️ **The crash and leak sweep.** The toolbar crash that faked “load failed” on non-inbox cuts, the command palette that opened the inbox instead of the letter, the open letter that **survived an account switch**, the reader that could hand the player another letter's playlist, N per-card 2FA pollers, the forever-growing caches, the listeners that outlived their menus, the compose send row that hid behind the mobile keyboard — all dead, all regression-tested.
- 🚄 **Under the hood.** Attachments serve **HTTP Range** (audio/video seek at last — only the touched chunks decode), the vault lost its 1+N poll, `/me` batches its counters and ships starred/noted, the domains list stopped scanning the whole emails table, chunk inserts ride one `DB.batch()`, hung reads die at 45 s, and migration **0015** gives every poll-count its own index seek path.

Tested: `tsc` clean, i18n parity **975/975**, the security matrix **111/111** on a fresh install, the v3.2 feature E2E **22/22**, the v3.2.2 suite **29/29**, the v3.2.3 suite **14/14**, and the new v3.2.5 suite **47/47** — search operators, LIKE escaping, the folder filter, read-all, signatures/templates, byte-exact ranged reads (206/416), Cc/Bcc validation gates and the full diagnostics rule table.

</details>

<details>
<summary><b>3.2.3 — the song finally lands, and the letter shows its own pictures</b></summary>

3.2.3 finishes what 3.2.2's attachment rebuild started: two reports that survived the rebuild — the song that vanished on arrival, the letter's own pictures that never rendered in place — plus a player and a fuel gauge that learned to perform, and a dashboard that learned to tell one truth.

- 🎵 **Music no longer vanishes on arrival.** 3.2.2 grew the storage to 8 files × 6 MB — and a song is 5–12 MB: the mail landed, the text was there, and the song was dropped AFTER the letter existed (the over-budget branch just `continue`d — not even a "refused" chip survived). The budget now matches Gmail's own ceiling: **20 files up to 20 MB each, 20 MB per letter** — songs, voice notes, long videos. And a file past the budget is no longer invisible: it gets its honest metadata row, and the studio names it with the dead chip. The composer and the server double-check the same numbers (Brevo's 20 MB total ceiling sets the out path).
- 🖼️ **The letter's own pictures render in place — and on paper.** Two fixes to the 3.2.2 pipeline. First: the cid map keys kept the angle brackets postal-mime preserves (`<part1@host>`) while the lookup normalized only the reference side — the match never fired and the image was DELETED from the body ("attachments show separately, never inside the letter"). Both sides are stripped to bare ids now, whatever dress the Content-ID wears. Second: the print studio never rewrote cid refs at all, so the printed PDF kept broken boxes — the paper gets the same map now, plus a **gallery strip**: a plain-text letter's image attachments render as real figures in their own place under the body, and the certificate names a refused attachment honestly.
- 🎛️ **The player learned to perform.** The audio bar rebuilt the Climind-W way: it **rises from the bottom edge with a spring**, an **aurora breathes behind the glass while the music plays**, a tiny **equalizer dances** with the sound (and stands still, honest, when paused), a **volume rail** joins on desktop, and the letter's audio files travel as **one playlist** — next/prev buttons, a ۲/۵ counter, and a song that ends hands the stage to the next one. Speed cycling, the wave seek and the honest download stay.
- ⛽ **The fuel gauge learned to move.** The storage card is animated now: the **ring draws itself in** on mount, the **used bytes and the percentage count up**, the segmented bar **grows from zero**, every kind row carries its own **live mini rail** in its color, the state glow breathes behind the card, the full-disk border **pulses**, and the cleanup button spins while it works — all of it respectful of `prefers-reduced-motion`.
- 🧭 **One truth for “storage used”.** The Settings tiles and the fuel gauge told two different stories about the same disk: the tile summed the **raw wire size** of every letter — a refused 30 MB FLAC that never touched D1 still weighed 30 MB — while the card measured what actually lives in the database. The tile now reads the **same honest bytes** the gauge does (bodies + stored payloads), so the number on top and the number in the card can never disagree again.

Tested: `tsc` clean, i18n parity **938/938**, the security matrix **111/111** on a fresh install, the v3.2 feature E2E **22/22**, the v3.2.2 suite **29/29**, and the new v3.2.3 suite — a 20 MB chunked read-back byte-exact, refused files named honestly, cid matching across every dress of Content-ID, and the print document built with the cid map.

</details>

<details>
<summary><b>3.2.2 — attachments grow up, the disk gets a fuel gauge</b></summary>

## What's new in 3.2.2 — attachments grow up, the disk gets a fuel gauge

3.2.2 answers two new reports and turns the second one into the release's biggest upgrade: the attachment system was rebuilt end to end, and the mailbox disk — one D1 database — finally got an honest, manageable gauge.

- 🛠️ **Pressing the alert banner's × no longer tears the page down.** Dismissing a system banner retired the card but left the `has-alert` state behind — the view kept its banner-era padding and shrunken height with nothing above it, so the whole app slid up under the pill bar: the "we pressed the × and everything fell apart" report. The banner chrome now syncs in one place (`has-alert` + the banners' **measured** height in a CSS var), the hidden state is real CSS, and the layout reads the banners' actual height instead of a guessed 150 px — correct with one banner, three banners, or Persian text wrapping to three lines.
- 📎 **Attachments grew up.** A payload bigger than the old ~650 KB row budget used to be stored as metadata with a dead chip that could never open or download — while the list still showed the paperclip, because the flag guessed from the letter's size. Now: **chunked storage** (migration 0014, ordered slices in `attachment_chunks`, reassembled on read) carries **8 files up to 6 MB each, 18 MB per letter** — the photos, voice notes and PDFs real mail actually brings. The paperclip flag is the attachment's own truth (`has_att`), refused files say so honestly, download names ride RFC 5987 (Persian filenames survive), and a storage hiccup on one file can never reject the whole letter — rule zero stands: the old code answered `setReject()` and bounced mail the inbox had already half-stored.
- 🖼️ **The attachment studio.** Images preview as live thumbnails and open in a **lightbox** (keyboard arrows, zoom, download). Audio gets **Cmail's own player** — a glass bar that docks to the bottom: play/pause, waveform seek, timer, speed cycling (0.75×–2×), download. Video opens in the viewer; PDF and plain text open in-app; everything downloads. And the letter body finally shows its own pictures: **`cid:` references are rewritten** into real same-origin URLs inside the sandboxed frame — embedded images render in the letter instead of broken boxes.
- ⛽ **The fuel gauge.** One D1 database is the whole disk, and its first symptom of being full is mail that stops syncing — so now the panel speaks first. Settings → General carries **Storage management**: a donut gauge, a segmented bar and per-kind rows (bodies · images · video · audio · pdf · documents · archives · other), the quota editor (default 450 MB — the free plan's D1 ceiling), an **auto-clean permission** ("when storage is full, the oldest letters step aside for fresh ones — never starred ones, the newest ten stay"), and a one-press cleanup. At ≥80% the admin gets the low-storage banner — *"your storage is low; if it stays like this, your mail may stop syncing"* — and a full disk raises a serious alert. The gauge is honest about itself too: content bytes, not invented numbers.
- 🧮 **The composer matches.** 8 files, 6 MB each, with a live total meter and honest toasts when a file or the letter's budget tops out.

Tested: `tsc` clean, i18n parity **935/935**, the security matrix **111/111** on a fresh install, the v3.2 feature E2E **22/22**, and the new v3.2.2 suite **29/29** — chunked byte-exact read-back, the inline/MIME discipline (SVG never renders inline), the storage endpoints, the quota/auto-clean flow and the health flags, all on a live worker.

</details>

<details>
<summary><b>3.2.1 — the seal earns its face, the context menu returns, and the lock shuts tighter</b></summary>

## What's new in 3.2.1 — the seal earns its face, the context menu returns, and the lock shuts tighter

3.2.1 answers three reports from the first days on paper — and all three turned out to be honest bugs worth telling in full.

- 🪧 **The context menu is back — it had been buried under one broken character.** Right-clicking a letter did open the menu, but the CSS rule that makes it float had been swallowed by the stylesheet parser: a merge had eaten the `/*` of a comment banner above it, and everything up to the next rule folded into one invalid selector. The menu existed in the DOM and rendered nowhere — exactly the "nothing happens" report. Found by diffing the browser's parsed stylesheet against the file on disk, fixed with one character, and verified by measuring the menu's `position: fixed` live on a real page.
- 🖨️ **The printed letter now wears the real insignia.** The hand-drawn round stamp is gone; in its corner sits the **official house seal** — the worn royal-blue rubber stamp with the Cmail mark inside, the name, the OFFICIAL ribbon, the laurel branches and the stars, exactly like the sample. The letterhead carries **Cmail's own logo** (or the admin's uploaded mark, as before). The certificate block grew a double frame, a ghost watermark of the mark, and the full paperwork: parties, mailbox, type, size, route, the SPF · DKIM · DMARC verdicts as ink chips, attachments with their sizes, and the letter's note. The date-and-time plaque is drawn in isolated HTML cells now, so Persian digits never reorder themselves, and the document speaks the panel's language on both sides — a Persian panel prints a fully RTL certificate even for an English letter.
- 🔒 **The lock stopped having a spare key under the mat.** The server gate was always solid — a locked session gets `403` on every data endpoint, re-verified 111/111 — but the browser side had two soft spots. The password field invited the browser to pour the **saved panel password** into the lock screen on its own (`current-password` autofill); it asks for `new-password` now, so autofill stays out and the inspect-reveal trick starves. And deleting the overlay in the inspector used to leave an empty shell until the next navigation — a `MutationObserver` puts the lock straight back now, and the shell around it goes dark: blurred, dead to the pointer, not even the unread count showing.
- 🧬 **The cache buster grew a fingerprint.** Every release stamped its asset URLs with the package version (`?v=3.2.0`) — and a rebuild under the same number could leave some browsers on the old css/js for good; that same-version cache was the quiet hand behind the first two reports. Asset URLs now carry a fingerprint of every embedded file's bytes — any content change anywhere mints a fresh URL by itself.

Tested: `tsc` clean, i18n parity **893/893**, the security matrix **111/111** on a fresh install, the v3.2 feature E2E **22/22**, and the print document walked live in both languages — seal, plaque, certificate, note and watermark all on the page.

</details>

<details>
<summary><b>3.2.0 — the paper release: letters become paperwork</b></summary>

## What's new in 3.2.0 — the paper release

This one began with a question nobody had answered for Cmail yet: **why does a letter have to stay glass?** Mail is paperwork. 3.2.0 lets it finally touch paper — and along the way it fixes the three things you actually reported, rebuilds the composer, and gives the app an honest answer about its own version.

- 🖨️ **The print studio** *(the 3.1.5 exporter, rebuilt on real paper)*. Every letter now has a **Print / PDF** button. It builds a real sheet of paper inside a hidden frame: warm textured stock with grain and laid lines, a letterhead with your mark, and — the ceremony — an **official round stamp** drawn live in SVG: double ring, star arc, laurel branches, the mark in the middle, a ribbon that says OFFICIAL, and a plaque that carries the **exact date and time from your device**, the second you press print. Wavy cancellation lines drag across the corner like the postman just left. Choose *Save as PDF* and the letter becomes paperwork.
- 🖋️ **Your mark, not ours.** Settings → Appearance → *Letter paper & stamp* takes any PNG/JPG and puts **your image** where the Cmail logo used to sit — in the center of the stamp and on the letterhead. No image? The drawn Cmail mark stands in.
- 📎 **Real attachments, outgoing.** The composer now takes **files and images** — up to four, ~650 KB each. Images ride as live thumbnails; drop a file straight onto the body like the desktop clients taught you. Attachments go out through Brevo/Resend *and* stay in the sent copy, downloadable exactly like incoming mail.
- ✈️ **The composer, rebuilt.** A gradient paper-plane sigil, icon rails beside the fields, a tool rail in the footer (attach · discard draft), a `Ctrl ↵` hint that says what it does, and errors inline instead of shouted.
- 🔄 **The Update center, rebuilt.** 3.1.5's small check line grew into a full update center: pills comparing the installed build against the latest GitHub release, live states, release notes, and the three steps to update when a new version lands — backed by the worker's own cached check. It celebrates when you're current.
- 🧭 **The version lie is dead.** Builds now carry their version **stamped into the bundle** (`scripts/build-worker.mjs` → esbuild `--define`). A worker pasted by hand into the Cloudflare dashboard — where `wrangler.jsonc` vars don't exist — used to fall back to a stale `3.0.0` in the UI. The build itself tells the truth now: deploy 3.2.0 and every surface says 3.2.0.
- ⭐ **The hover star tells the truth and stops flickering.** The quick-action star never showed a mail's starred state, and tapping it repainted the whole list under your pointer — the pill vanished mid-click. Stars flip in place now, filled amber when on, with a pop; the list only reloads when the Starred box really changes membership.
- 🎛️ **Appearance, tightened.** The background presence picker retired (the living stage is the one backdrop — it doesn't need a settings row), the theme/language cards are icon-led and tighter, and every settings pane shares one card language: gradient-tile headers, dashed row rules, less padding, more signal.

Tested: `tsc` clean, i18n parity **886/886**, the full security matrix green on a live worker, and the whole flow exercised through `wrangler dev` — version stamp, print doc, attachments in and out, the doors, the star.

</details>

<details>
<summary><b>3.1.5 — the right-click inbox, the first PDF export, the domain dossier, D1 errors as sentences</b></summary>

## What's new in 3.1.5

This release was assembled from a stack of real reports: the inbox wanted desktop-grade behavior (a right-click menu, like the clients people already know), the tables section kept surfacing raw `D1-Error: not authorized SQLITE_…` dumps, the sign-in page's tabs sat in the wrong place on desktop, the setup completion page pretended to update itself, and the domain wizard handed out a fresh verification address every time someone stepped away and came back. Beside them, the standing request to make several rooms read like a proper control panel: domain details, system health, the in-app guide, and the sharing and security settings. All of it went through one cycle:

- **The inbox got a real context menu.** Right-click any letter and the management menu opens at the pointer: open, reply, star, mark read/unread, PDF export, copy the sender's address, move to folder and delete. The menu clamps inside the viewport, closes on scroll or Escape, and docks as a bottom sheet on phones — where the row's three-dot button now opens the same menu instead of a modal. A guest sees exactly the items its credential allows.
- **Official PDF export.** Any letter — received or sent — can leave as an A4 document with the Cmail letterhead, a dated official seal, a details table (sender, recipient, mailbox, type, size, route, and the SPF/DKIM/DMARC verdicts), the body in its true direction, attachments and the note. The document speaks the panel's language — RTL Persian in Vazirmatn, English in Inter — and the browser's own print dialog provides "Save as PDF". No PDF library sits in the middle, so Persian text is never reshaped into mush.
- **D1 errors arrive as sentences, not dumps.** Every database failure is classified before it reaches the UI and translated into one line in the panel's language, with the pointer to where the actual fix lives — Settings → System health. The setup screen's table inspector catches its own database errors and answers with the same classified code instead of stopping raw.
- **The sign-in tabs moved above the card.** They were appended after it in the DOM and sat stranded below the form on desktop — exactly the "options in the wrong place" report.
- **The setup completion page updates itself, honestly.** The auto-recheck loop no longer gives up forever after one failed fetch — it counts down and genuinely retries while offline; it retires itself when the page is gone; and the departure is visible: a real "moving on in 5s…" countdown on the page, the button becoming "Enter Cmail", and a "Stay here" brake for the admin who wants a last look first. (The rewrite also caught a double-handler bug: the main button fired both the old recheck listener and its new handler on one press.)
- **The domain wizard keeps its promise.** Verification used to re-arm a new code on every resend or resume, silently invalidating the address the owner had already mailed to. The code is the domain's identity now: leave mid-way, come back later — the same verify address is still there, only its 24-hour window is re-armed, and a new letter to that address completes the loop.
- **The full domain dossier.** A "Details" button on every domain card opens one complete window: the numbers, live DNS status from a real resolver (MX and SPF, auto-run), a troubleshooting list that names each problem with its fix — unfinished registration, inactive switch, closed catch-all, missing MX, unpublished SPF, silent mail flow — and the exact records to compare against. The DNS verdict lines also stopped repeating themselves.
- **The sending core, tightened.** Provider calls get a hard 20-second ceiling so the composer can't hang on "sending…" forever; plain text now travels as a styled block instead of a bare `<pre>`; provider failures translate with their technical detail trimmed; and reply carries a proper quote — the dated original, prefixed line by line — with "Re:" added only when the subject doesn't have it.
- **System health reads like an instrument.** The hero carries a score ring built from the database's own words (the share of whole tables), quick actions beside it (run cleanup, refresh), and a new outgoing-mail card with a shortcut into the sending settings.
- **Sharing and security, compact.** The shared-access form sits in two calm columns on wide screens — who enters and what they may do, beside how long and from how many devices; the security cards tightened their spacing.
- **The in-app guide became searchable.** A live filter at the top of the page steps irrelevant chapters aside; new chapters cover the inbox's right-click management, the PDF export and the domain dossier; troubleshooting moved to chapter seven.
- **Update check in About.** A new card shows which version this install runs, checks the repository automatically (a ten-minute cache inside the worker; when the REST API's quota bites, the `releases/latest` redirect answers instead), and offers a manual re-check. When a newer release exists, its version and a direct link to the repository appear right there.

Tested: the security matrix stands at 111/111 on a live worker, `tsc` clean, i18n parity 848/848, and every new surface walked in a browser in both languages — the context menu, the PDF document, the domain dossier, the guide search, the update card, the two-column share form and the health ring. The version badge, download links, single-file worker and one-click installer all ship on 3.1.5.
</details>

<details>
<summary><b>3.1.3 — the last step of the Deploy button goes green, and a spent code stays spent</b></summary>

The report that built this release was specific: the last step of the Deploy button failed with an error that pointed nowhere. Replaying the whole pipeline from a fresh clone showed nothing in Cmail was broken — the account had simply run out of room. Cloudflare's free plan allows 10 D1 databases per account, and leftover test databases had quietly filled it. 3.1.3 turns that dead end into a clear message:

- The installer detects the quota in step one, not after minutes of work, and explains the fix in plain words: Dashboard → Storage & Databases → D1 → delete a database you honestly no longer use, then run the install again.
- `CMAIL_D1_ID=<id>` skips database discovery entirely and points the installer at an id copied from the dashboard.
- `deploy.sh` got the same friendlier failure text.

A UI fix grew out of the same report: on a 320px screen the setup screen's D1 inspector was falling apart — the "not built" tag, the table name and the Build button each slid onto their own line. The rows are rebuilt: at any width every table reads as one line (icon, name, status), and on narrow screens the Build button compresses to a + glyph, with the full label returning when it fits. Checked at 320/360/390/1280px in both languages and themes, plus a full sweep of every view at 320px — no overflow anywhere.

Security work this time targets the one-time codes themselves:

- **TOTP codes are single-use now.** Each door — sign-in, panel unlock, 2FA disable — tracks the last accepted step under `totp_step:<userId>:<door>` and refuses the same code twice, so an intercepted code can never be replayed. The tracking is per-door: a code used to unlock can still turn 2FA off within the same step, the way people actually work with authenticators.
- `/totp/enable` got its own rate limit (10 per 10 min per IP), and re-enabling 2FA resets all ledgers so a fresh secret starts with a clean history.
- Unknown usernames cost the same as wrong passwords: a decoy PBKDF2 hash is computed either way, so response timing no longer reveals which usernames exist.
- Attachments a browser could execute (HTML, SVG, XHTML, XML) always download as `application/octet-stream` with an explicit `nosniff` — they never render.
- The session cookie moved to SameSite=Strict; it no longer travels with cross-site navigation.

Tested: the security matrix stands at **111/111** on a live worker, with eleven new checks covering the replay wall — the spent code refused, the older step refused, the drifted current step accepted, and the per-door isolation kept. `tsc` clean, i18n parity 799/799. The version badge, download links, single-file worker and one-click installer all shipped on 3.1.3.

</details>

<details>
<summary><b>3.1.2 — icon placement fixed, outbound-mail rate limits, COOP/CORP headers</b></summary>

The report came from the setup-completion screen itself: symbols refusing to sit where they belong. Three culprits, proven live, all fixed:

- The "Optional" tag stretched into a full-width dashed box — a broad CSS selector (`.check__txt span`) meant for the row description was hijacking the chip. The selector now scopes to the description only, and the tag is a small inline pill again.
- The "SERVER ONLINE" badge landed on the floating logo — logo and badge were both inline elements sharing one line box, worst on phones. The logo is a block now and the badge owns its own line; the same fix went to the sign-in logo.
- The celebration confetti rained on top of the card (z-index 320). It now falls behind the app — background only, faintly through the glass — and stays fully hidden under reduced motion.

Responsiveness got hard braces: eleven `minmax(N, 1fr)` auto-grids carry a `min(N, 100%)` guard (the health cards were pushed half off-screen on 320–360px RTL phones), long domain names ellipsize with the copy icon always visible, D1 inspector rows wrap instead of squeezing, wizard rail labels ellipsize at ≤360px, and status pills compress. Verified at 320px in both languages and both themes: zero overflow in every view.

And security climbed one step: `POST /api/emails/send` is capped at 20 per 10 minutes per IP, `POST /api/admin/test-send` at 10 (429, one clean bucket per IP) — a leaked session or an over-privileged guest can no longer pump unlimited mail through the owner's Brevo/Resend account. COOP and CORP headers ride every response. The security matrix stands at 100/100 (six new checks) plus all 94 checks of the 3.1.1 matrix, still green.

</details>

<details>
<summary><b>3.1.1 — the panel lock moves to the server, plus a second CSRF wall</b></summary>

The report was exact: the panel lock could still be walked around — right-click, delete the overlay element in the inspector, and the panel opened without any password. True: 3.1.0 verified the unlock credential on the server, but the locked state itself was still a browser flag, and the server never knew the session was locked. 3.1.1 moves the lock itself into the server:

- Pressing the padlock stamps `sessions.locked_at` in D1 (migration 0013), and from that moment the worker refuses every data endpoint for that session — mail, vault codes, attachments, folders, addresses, admin, send — all answer `403 session_locked`. Only the surfaces the lock needs stay open: `/me`, `/lock`, `verify-unlock`, logout, the public setup status and the health probe. Nothing inside the browser can change a D1 row: the data simply never leaves the worker.
- Locking wipes the panel behind the overlay — the app root, open dialogs, the command palette, the account cache. There is no mail list or vault code hiding under the cover; unlocking re-renders the page fresh.
- A locked `/me` leaks nothing: unread counts and the newest-email line stay behind the credential.
- It locks per session. Other signed-in devices keep working, and any tab that sheds its overlay gets re-locked by the server's next word — the 20-second keepalive, or the next data call.
- Every state-changing API call checks its `Origin`/`Referer` against the request host; a forged cross-site POST is refused before it runs.
- Upgrade-safe: databases upgraded in place are answered without the new column until migration 0013 or the heal pass adds it, and the first lock press heals the table itself. Existing sessions are preserved. Expired 2FA pending tokens are swept by the hourly cron.

Security matrix: 94/94 on a real worker — 23 new checks covering the lock itself plus all 71 checks of the 3.1.0 matrix.

</details>

<details>
<summary><b>3.1.0 — the security release: every lock moves to the server</b></summary>

Users found it, and they were right: too much of the security was client-side theater. A suspended credential could still read its mailboxes through the API; the sign-in page carried a permanent recovery password readable with devtools; the password meter lived in the browser. 3.1.0 moves every lock to the server:

- The permanent recovery password is dead. The recovery panel now generates a fresh one-off password and its matching PBKDF2 hash in your browser every time it opens — nothing reusable exists in the app, the repo or the docs.
- Every hash is peppered: the PBKDF2 output is HMAC'd with a key derived from `APP_SECRET`, which lives in Worker Secrets — not the database. A leaked D1 alone can no longer verify a single password guess. Legacy hashes re-hash transparently at each successful sign-in.
- The password bar is server-owned: length 8+, letters and digits required (Unicode-aware — Persian passphrases pass exactly like Latin ones), a denylist of top-common passwords, repeated-character junk rejected.
- A suspended share is suspended for real: mail, vault, folders, addresses and send all answer `403 suspended_share`; only `/me` and logout stay open.
- Guest windows stopped leaking (`forward_to` and private-notes fields removed) and `shareCan` fails closed.
- Turning 2FA off demands the password; changing the password kills every other live session and carries its own rate limit.
- The sending API key is sealed at rest as AES-GCM ciphertext; rendered emails run under their own strict CSP with meta-refresh stripped; HSTS and `frame-ancestors 'self'` everywhere; admins can no longer demote their own role.

Dedicated security matrix (`scripts/test-security.mjs`): 71/71 on a real worker.

</details>

<details>
<summary><b>3.0.3 — root-causing the sign-in loop (issue #2)</b></summary>

The password was never wrong. On installs built through the terminal migration chain (`deploy.sh`, `npm run setup`, `wrangler d1 migrations apply`), the `share_links` table was missing two columns (`max_devices`, `guest_note`) — migration 0010 had handed them to a deploy script that never ran — and the session lookup that answers every signed-in request touched exactly those columns. It threw, the error was swallowed as "no user", and the panel bounced back to the login form right after a successful sign-in. An invisible loop no password reset could fix.

Three layers bury it:

- The columns got their own migration 0012.
- The worker's session reader is two-stage and shape-agnostic: owner sessions never touch `share_links`, on any database shape.
- The health panel's **Repair** button, the setup gate and a new healing pass in `deploy.sh` add the columns wherever they are still missing; a drifted table is flagged as `schema_outdated` with the exact column names.

Also: a failed sign-in on a drifted database now answers a clean `401 invalid_credentials` instead of a raw `500 server_error`; and the recovery script is shell-proof — the reset SQL contains `$` characters and pasting it in double quotes silently corrupts the hash, so the guide warns about it and ships single-quote and `--file=` variants. Verified with 41/41 E2E checks on a live worker.

</details>

<details>
<summary><b>3.0.2 — one database per install; the cron-cap deploy failure fixed</b></summary>

Two separate failures shared one symptom — a fresh button install asking for a password:

- The button reused a database whose name it recognized, so the new Worker could get wired to the first install's live data. The deploy step now gives every install its own database named after its Worker (`<worker-name>-db`), finds-or-creates it, re-binds any foreign id, and patches the working config itself (database name, id, and a `CMAIL_DB_NAME` marker).
- A deploy that had actually succeeded still went red when the account was out of cron slots — the free plan caps cron triggers at 5 per account (error 10072), and attaching the hourly cleanup cron was the last step. The resolver catches it, deploys without the cron, and says how to attach it later.
- The database id is recoverable three ways — `wrangler d1 list`, the live Worker's own bindings, or creation — so a CI token that may create but not list still deploys.
- The deploy log reads plainly, and `deploy.sh` runs its final deploy through the same resolver.

Verified end-to-end, 21/21 checks: the second install came up with its own empty admin table while production didn't lose a row.

</details>

<details>
<summary><b>3.0.1 — the setup gate, a self-healing Deploy button, several installs per account</b></summary>

- A fresh install always lands on the setup door. On an empty or unknown database, every route folds into the setup gate; the sign-in card shows an honest "database not ready" panel instead of a credential form; and `POST /api/setup/admin` answers a clean `409 tables_missing`. The create-access door appears only once the tables exist.
- The Deploy button heals itself. The repo ships a placeholder `database_id` on purpose, and the button's Deploy step used to die on error 10021; a self-resolving script (`scripts/deploy-resolve.mjs`, wired as `npm run deploy`) now reads the binding, finds the database by name or creates it, patches the working copy of `wrangler.jsonc`, then hands over to wrangler.
- Several installs on one account, zero collisions. The installer opens with an identity prompt — Enter keeps the default single install, a typed name spins up an independent one, and `CMAIL_WORKER_NAME` / `CMAIL_DB_NAME` skip the prompts for scripted installs. The identity is written into the config so the resolver always binds the database that belongs to the chosen name. Email Routing's catch-all can aim at any instance (`configure-email-routing.sh` takes the worker name), and the deploy guide gained a "Several instances on one account" section — free plan cap: 10 D1 databases.
- The whole flow was verified live: the second instance came up with its own empty admin table while production didn't lose a row. i18n parity 794/794.

</details>

<details>
<summary><b>3.0.0 — multi-mailbox sharing and two doors on the sign-in card</b></summary>

- One guest credential can hold as many mailboxes as you choose — not just one. The mailbox picker lives in Settings → Sharing; guests see exactly what you hand over. List, search, star, folders, notes, bulk actions and sending (as any shared address) all speak multi-mailbox.
- Every credential carries a simultaneous device cap (unlimited / 1 / 2 / 3) and a welcome note the guest reads the moment it lands. Perms, expiry presets plus an exact date, custom username/password, live audit, kick, revoke, hard delete — still one pane.
- The login page wears a slim segmented control: **My account** for the owner, **Shared access** for guests.
- The guest panel became a Dynamic Island: one floating pill with the mailbox name, a live D-H-M-S countdown and a single ? that morphs open — remaining time, the mailbox list, the admin's note, sign-out. It re-syncs every 20 seconds.
- Each credential got a control room: device and session lists with one-press disable, username/password always lookable again (AES-256-GCM), and **Regenerate** with an optional sign-out of every live browser.
- Suspension became a proper lifecycle: a share with no mailbox assigned suspends itself and wakes when you assign one; manual suspension keeps counting down or freezes time; deleting a mailbox that still has guests warns first.
- A 2FA key a guest adds is the same row the admin sees — the live code is identical on both sides. The D1 parameter-binding bug that broke every guest vault query is fixed at the root (migration `0011_share_control`).
- Nothing unauthorized ever renders — not even disabled — and hard-typed `#/settings` or `#/domains` folds straight back to the mail view.

</details>

<details>
<summary><b>2.9.5 — folders per account, scene backgrounds, a rebuilt composer</b></summary>

- Folders gained a second level: build your own folders per account — each with a color dot, a live counter and its own rule, never mixing two accounts' mail. Move a mail from its row menu, move a whole selection with the "Move to folder" bar, and give a folder a sender rule (a few comma-separated words like `news, bills`) so fresh mail from those senders lands inside the moment it arrives. Deleting a folder returns its mail to the main inbox — nothing is lost.
- Settings → Appearance gained a scene-background picker: four hand-drawn animated scenes — green hills, aurora, sunset, night sky — plus no scene at all. All of them respect reduced motion.
- The composer was rebuilt: aligned rows, a message body that grows as you type, the sender with a live avatar beside the picker, errors stated beside the field itself, a send button with its own spinner, Ctrl/Command + Enter, and a draft that saves itself and survives closing the tab.
- The guide gained the official Deploy to Cloudflare button; the terminal installer (`deploy.sh`) now recognizes both config shapes.
- Rapid-click safety extended: folder loads carry sequence tokens, account switching clears the previous account's folders first, and nothing paints outside the live view.

</details>

<details>
<summary><b>2.9 — the inbox rebuilt from zero</b></summary>

- One identity oval above a single living card: account face, name and full address with one-tap copy. Rows read like the big clients — face · sender · subject — preview · star · time — and unread rows show a dot where the checkbox would be; reach for the row and the checkbox takes its place. The unused reading column is gone: the list owns the full width and every mail still opens in its own page.
- Loading never lies. Anything that drags gets a thin progress bar at the top; the inbox has its own status strip, even during background refreshes; failed loads offer a retry; and empty folder, fruitless search and "no mailbox picked" each speak for themselves.
- The About ribbon learned mobile manners: a proper two-row grid on phones, and the aurora at rest on mobile GPUs.
- One boot, guaranteed. The entry script was versioned but the module imports were not, so the whole shell loaded twice — two routers, two hash listeners, an inbox occasionally painting into a detached view. That was the real face of the "two sections open at once" bug family. Every import now carries the entry's version stamp.

</details>

<details>
<summary><b>2.8 — switching lives in one place; vault folders belong to each account</b></summary>

- Account switching lives only in the top avatar circle. The inbox sidebar no longer lists accounts, and the header chip is a quiet identity plate. Below it sits the account's own folder rail — All · Unread · Starred · Noted — with exact live counters, cut client-side so switching is instant.
- Every vault folder is now bound to one account (`0006_vault_folder_scope.sql`, auto-healed on older installs): the folder picker only offers that account's groupings, and moving a key to another account releases the old folder.
- The frozen badge follows temporary accounts everywhere they appear — the sidebar identity card, the vault chip, the add-code button — flipping to the breathing flame once responsibility is granted.
- The rapid-click bug family met its actual root cause: stale async continuations could reach the fresh view's DOM through `getElementById` and paint twice. Every view now paints only into its own captured nodes, and open dialogs, floating menus and popovers retire the moment you navigate.
- Settings lost the Service-name field; assets ship versioned URLs (`app.css?v=2.8.0`) so no browser runs an old script after an update; the About page wears the animated Climind-W ribbon; domains got a hover aurora and a heartbeat ring; the mobile badge-overlap on Inboxes is fixed; and 24 screenshots were retaken — every view, both languages.

</details>

<details>
<summary><b>2.7 — palettes named by their color; frozen locks for sending and the temp vault</b></summary>

- Palettes say what they are: Green · Blue · Purple · Amber. Background modes too: Animated · Still · Plain. Old poetic names fold into their color automatically, and switching a palette still repaints the whole room live.
- While no sending provider is connected, the compose buttons (header and floating) and the reader's reply wear a frozen badge — tapping it explains what is missing instead of vanishing silently. Connect a provider and the badge becomes an open shackle.
- The temporary-address vault works the same way: adding a 2FA code to a temp account starts frozen behind the responsibility dialog; accept the deletion countdown once and the badge flips to a breathing flame — remembered per address, while every other temp account stays independently frozen.
- The inbox tightened: slimmer rows, auto-refresh every 10 seconds.
- Rapid clicking can't break things anymore: settings tabs, palette cards, inbox filters and account switches carry render tokens; compose can't be double-stacked; dropdown menus live on a fixed page layer and survive background refreshes; the sidebar only repaints when something actually changed.
- Sending settings open with a live locked/ready chip.

</details>

<details>
<summary><b>2.6 — account and domain cards; the vault gets account scope</b></summary>

- The inbox header carries the active account as a chip (avatar, address, kind, mail count); open it and a glass card lists every account with its unread badge — switch without leaving the inbox.
- The Inboxes page traded its table for real cards: a stat strip up top, then one card per account — avatar, permanent/temporary tag, mail count, last mail, expiry countdown, and copy / forwarding / +1 day / open inbox / delete actions.
- Domains got the same treatment: a stat strip (domains · verified · in progress · mailboxes) and a card per domain with the lifecycle trail (saved → verify code → live), honest status pills, and explained Active / Catch-all switches.
- The 2FA vault opens scoped to the account you are in, and the add-code button defaults to it.
- For temporary addresses the add-code button shows a lock; the responsibility dialog names the exact deletion countdown, and codes tied to a temp address carry a live countdown.
- Visual bugs closed: notifications dismiss with their own × (timer cancelled), dialogs retire their Escape listener, rapid menu clicks can't paint two sections, and the menu indicator became a real glass pill that springs from page to page.

</details>

<details>
<summary>
  <b>2.5 — the account circle and a page for every email</b></summary>

- The avatar at the top opens a real account switcher, the way you know from the big clients: every mailbox with its details — mails received, 2FA codes held, unread count — plus **Add another account** and a manage / settings / sign-out row. One click moves the whole app into that account's space.
- Every email gets its own page with its own URL (`#/mail/m/:id`), a real back button, older/newer arrows and the full action bar. No more popups over the list.
- The whole shell condenses into one floating glass pill: brand on one side, Mail · Inboxes · 2FA Vault · Guide in the middle, search / theme / language / account on the other.
- Four named moods — Sage, Serene, Violet, Amber — each repaint the entire room: background, glass tints, accents, highlights, even the browser chrome. Old picks migrate to the nearest mood.
- Installs upgraded from older builds could silently lose the admin role and with it System health, domains and every admin section. The app now restores the single-user admin role at boot — no SQL involved.

</details>

<details>
<summary><b>2.4 — a tidier setup screen and a tunable living background</b></summary>

- Setup forms are genuinely centered on desktop at any window size — the double-padded stage that nudged the cards aside is gone. Every saved domain keeps its seat with a status chip and a Continue-setup button; re-adding an existing domain is a soft notice that opens its own wizard, never an error; and unverified domains offer Verify-with-code whenever you come back.
- The room behind the app re-tints with the active mood — one living stage (drifting glows, turning light beams, film grain), always alive unless the system asks for reduced motion.
- The sidebar quote card retired; the space belongs to your inboxes. The About page introduces the maker with a proper gradient-ring card.
- TypeScript compiles with zero errors; fresh screenshots everywhere and the hero banners carry the 2.4 chip.

</details>

<details>
<summary><b>2.3 — the unified inbox and the system health panel</b></summary>

- All mailboxes land in one live list, each row tagged with the mailbox it arrived in, and the sidebar switches without reloads.
- The inbox breathes: every 15 seconds it quietly pulls for new mail, highlights what just arrived and keeps every unread badge honest.
- Settings gained a System health panel: D1 connection with live latency, every table with row and column state, the cron heartbeat, and a mail-flow checklist for "not receiving mail?" moments. A missing table gets a Build button; an outdated schema gets Repair.
- Serious problems surface at the top in plain language — D1 unreachable, tables missing, schema outdated, cron gone quiet, mail stalled, domains half-registered — each banner with its fix built in.
- Incoming mail became drift-proof: the email handler falls back to legacy column shapes instead of silently bouncing mail after a worker upgrade without migrations, and the health panel flags the drift for a one-press repair.
- The docs split into deploy and usage guides per language, with an animated hero per language, per-language screenshot galleries — every old image retired — and the Persian README in proper RTL.

</details>


## 🚪 The front door and the maker card

<div align="center">

| **The front door** — centered card, living aurora, recovery guide built in |
|---|
| <img src="docs/img/en/login.png" width="560" alt="Sign-in — centered card, aurora stage, recovery guide"> |

| **About** — the maker card, the update check and the Climind-W ribbon |
|---|
| <img src="docs/img/en/about.png" width="620" alt="About panel with the update-check card and the Climind-W ribbon"> |

</div>

## Who is it for?

- **Anyone tired of spam** — mint a one-hour address for every signup and keep your real inbox spotless.
- **Developers and testers** — spin up dozens of test inboxes, catch system emails, let them expire when done.
- **Privacy-minded people** — no analytics, no third-party scripts; everything lives in your account, under your keys.
- **Domain owners** — turn the domains already sitting on your Cloudflare into a complete mail ecosystem, with a real wizard instead of tribal knowledge.
- **Anyone who wants their tools to actually belong to them** — set it up once, own it forever.

## Downloads — no clone needed

- **Prebuilt [`worker.js`](https://github.com/Erfan-8910/Cmail/releases/download/v3.3.4/worker.js)** — the entire application in one file (~2.1 MB, ~480 KB gzipped). This is all the graphical install needs.
- **Full package v3.3.4:** [`cmail-3.3.4-src.zip`](https://github.com/Erfan-8910/Cmail/releases/download/v3.3.4/cmail-3.3.4-src.zip) — sources, [`schema.sql`](schema.sql), [`migrations/`](migrations) and scripts.
- The zip mirrors the v3.3.4 tag — Simple (lite) mode for weak systems, the idle/hidden pause, the global reduced-motion calm, the quieter hidden-tab bell poll, plus the guided sending room (three numbered steps with the providers' own doors, labeled fields, the live domain echo, the dashed add-card), the composer's «Sending via» service picker, the deliverability card (per-provider SPF/DKIM/DMARC steps, the copyable DMARC starter, the honest habits), and every letter riding a Message-ID rooted at the sender's domain — plus sending domain-bound to the registered services (many sender emails, many API keys, the per-row «Check API» probe, the silent 422 answered before the provider is called), the Dynamic Island that truly keeps its collapsed size (one clip row; the 320×54 pill instead of the page-covering blob), the cursor wardrobe applying on every device (the silent `pointer: fine` gate gone, touch taps get the burst ring), notifications arriving **the second the event is written** (the `/api/admin/stream` SSE wire, the freshness window replaced by letter-id dedupe, the bell's `at`-field bug fixed, the SW registering at boot, the focus/visibility catch-up poll), the settings' cron card (status Success/Failed, last duration, run schedule with a next-run estimate, the recent-runs log, and the tracked manual run), Chrome notifications for every system moment (bell events included, click-through to the very page, the plain-constructor fallback), the cursor wardrobe drawn by the app (breathing, halo, press burst, orbiting busy spark — animated in every engine), the Dynamic Island audio player with the letter's own papers on the expanded face (subject, sender, landing time), the winter suspension page with its live countdown, per-mailbox permission sets (0017), the bell's row manners (0018), the manual maintenance run, the drawer owning the phone screen, the commit-on-release seek with the RTL-correct rail, the honest download pipeline, the professional video player with real frame thumbnails, the gesturing lightbox, the address-scoped unread badge, the end-of-row send key, the paging inbox with server-truth counters, undo deletes, search operators with escaping, Cc/Bcc + signatures + templates, deterministic domain diagnostics, the settings section rail, ranged attachment reads, migration 0015's poll indexes, Gmail-scale attachments (20 files × 20 MB) with refused files named honestly, cid images rendering in the letter and on paper, the animated storage fuel gauge, the hardened lock screen, the full domain dossier with live DNS troubleshooting, the TOTP replay wall and the whole 3.1.x security legacy are inside; the Deploy button and a fresh clone always carry the newest of everything.
- All versions: [Releases](https://github.com/Erfan-8910/Cmail/releases)
- Just here for the database shape? It is one file: [`schema.sql`](schema.sql) — console-proof and re-runnable.

## The guides — per language

| | Deployment | Everyday use |
|---|---|---|
| **English** | [docs/DEPLOY.md](docs/DEPLOY.md) | [docs/USAGE.md](docs/USAGE.md) |
| **فارسی** | [راهنمای نصب](docs/DEPLOY.fa.md) | [راهنمای استفاده](docs/USAGE.fa.md) |

## The whole system, one diagram

```
                     ┌──────────────────────────────────────────┐
                     │               Cloudflare                  │
 incoming mail       │                                           │
 SMTP ──────────►  Email Routing (MX)                            │
                     │        │ catch-all                        │
                     │        ▼                                  │
 browser ────────►  Worker ── serves embedded UI (single file)   │
                     │   │  │                                    │
                     │   │  └── Brevo / Resend ──► outgoing mail │
                     │   ▼                                       │
                     │  D1 (SQLite) — mail · inboxes · account   │
                     │               · notes · TOTP · settings   │
                     └──────────────────────────────────────────┘
```

One Worker serves the UI, the API, the incoming-mail handler and the hourly cleanup. One D1 database holds everything. The UI is part of the Worker bundle, so deployments are atomic: paste one file, and interface and backend always match.

**Sealed, not just stored.** Every 2FA secret is encrypted with AES-256-GCM before it touches the database, passwords run through PBKDF2 (100,000 iterations, per-user salt), sessions are signed tokens, and rendered HTML mail lives in a sandboxed frame with scripts stripped. Encryption here is not a checkbox — it is the material the vault is made of.

**Built to survive a bad day** — the incoming-mail handler degrades gracefully on older databases instead of bouncing your mail, every crash turns into a bilingual guide page instead of a raw error, and the health panel knows the difference between "nothing is wrong" and "here is exactly what to press".

## Contributors

Thanks to everyone who makes Cmail better. The picture below is generated live from the repository's commit history, so a new contributor appears on their own — nothing to edit here.

<div align="center">

<a href="https://github.com/Erfan-8910/Cmail/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=Erfan-8910/Cmail" alt="Cmail contributors" />
</a>

<sub>Contributors image by <a href="https://contrib.rocks">contrib.rocks</a>.</sub>

</div>

**Simplified Chinese (简体中文)** — thank you to [**iamoio**](https://github.com/iamoio) for the complete zh dictionary, first-class Chinese formatting and direction, and the three-language cards.

## License

GPL-3.0 © [Erfan-8910](https://github.com/Erfan-8910) — Cmail is free software under the [GNU General Public License v3](LICENSE): use it, study it, change it, share it.

---

<div align="center">

[![Climind-W — a modern weather web app from the same maker](docs/img/climind-promo-en.png)](https://github.com/Erfan-8910/Climind-W)

**[Climind-W](https://github.com/Erfan-8910/Climind-W)** — a modern weather web app with the same liquid-glass obsession.
Same hand, same taste — go give it a star.

</div>

---

<div align="center">

Made with intention by **[Erfan](https://github.com/Erfan-8910)** and **AI**

**[Cmail](https://github.com/Erfan-8910/Cmail)** — *your mailbox, your rules.*

[Deploy guide](docs/DEPLOY.md) · [Usage guide](docs/USAGE.md) · [Releases](https://github.com/Erfan-8910/Cmail/releases) · [Climind-W](https://github.com/Erfan-8910/Climind-W) · [فارسی](README.fa.md)

</div>
