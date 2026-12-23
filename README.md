<div align="center">

<img src="docs/img/hero-en.svg" width="100%" alt="Cmail — a complete email universe on your own Cloudflare">

# Cmail

[![Version](docs/img/badge-version.svg)](https://github.com/Erfan-8910/Cmail/releases)
[![Platform](docs/img/badge-platform.svg)](https://workers.cloudflare.com)
[![Storage](docs/img/badge-storage.svg)](#the-whole-system-one-diagram)
[![License](docs/img/badge-license.svg)](LICENSE)
[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Erfan-8910/Cmail)

**A complete mail ecosystem that lives entirely inside your own Cloudflare account — one worker file, one database, zero servers, zero monthly bills.**

[Deploy guide](docs/DEPLOY.md) · [Usage guide](docs/USAGE.md) · [Releases](https://github.com/Erfan-8910/Cmail/releases) · [Changelog](CHANGELOG.md)

**English** · [فارسی](README.fa.md) · [简体中文](README.zh.md)

</div>

---

## What is Cmail?

Cmail answers a simple question: **why pay rent for a mailbox?**

The whole ecosystem runs inside the Cloudflare account you already own. Incoming mail arrives through **Email Routing**, everything is stored in **D1** (SQLite at the edge), and the entire interface — pages, styles, scripts, fonts, icons — is served by a **single Worker file**. There is no server to babysit, no database to tune, no panel subscription, and nothing that can be taken away from you.

What you get is a personal mail space you genuinely own: the domain, the data, the keys. Burner addresses for signups, permanent boxes for real work, a coloured note under any message, a built-in 2FA vault, outgoing mail from your own domain — all in one liquid-glass panel that speaks **English, فارسی (RTL) and 简体中文 (LTR)**.

## Features at a glance

| | Feature | What you get |
|---|---|---|
| 🖨️ | **Your own mail space** | Permanent and temporary inboxes, unlimited addresses per account, unlimited domains, private notes under every letter, and a built-in 2FA code vault. |
| 📬 | **Inbox and letters** | One living card with an identity oval, single-line rows (avatar · sender · subject · preview · star · time), filter chips with live counts, smart sort, per-account folders with sender rules, and a right-click management menu. |
| 📄 | **Every email gets its own page** | A real URL, back button, older/newer arrows, sanitised HTML in a sandboxed frame, plain-text toggle, inline pictures, attachments, notes and **Print / PDF** with a letterhead, official stamp and full details table. |
| ⭕ | **Accounts and sharing** | Every mailbox is its own account. Share any selection of mailboxes with a guest credential: per-mailbox permissions (or one set), expiry presets, device cap, device and session lists, live audit, instant revoke, manual suspension with a winter page, and a guest Dynamic Island that shows only what you handed over. |
| 🔐 | **2FA vault** | Live 6-digit codes with countdown rings, AES-256-GCM sealed, per-account folders, QR import, and an optional account-level TOTP lock for sign-in. |
| ✉️ | **Compose and outgoing mail** | Up to twenty files (20 MB each, 20 MB per letter) with thumbnails and drag-and-drop, Cc/Bcc, per-account signatures and templates. Connect **Brevo or Resend** through a guided room — many sender emails, many API keys, «Check API» before saving, a «Sending via» picker in the composer, and a deliverability card with SPF/DKIM/DMARC steps and a DMARC starter record. |
| 🌐 | **Domains** | A connect wizard with a verification code, resumable drafts, a domain card with Active and Catch-all switches, a live DNS check (MX and SPF), a dossier with troubleshooting and the exact records to compare against. |
| 🩺 | **Health, storage and self-repair** | System health with D1 latency, every table and column, cron heartbeat and mail flow — each with a fix button. Top-of-page banners announce real problems. Storage shows one D1 database as a fuel gauge with quota and auto-clean. |
| 🎨 | **Look and feel** | Dark and Daylight themes, twelve colour palettes, a live backdrop, a command palette (<kbd>Ctrl/⌘</kbd>+<kbd>K</kbd>), an animated cursor wardrobe with size dial, a Dynamic Island audio player, a glass lightbox and video player, Chrome notifications and a system bell. |
| 🪶 | **Simple (lite) mode and the intro** | One press turns off the moving stage, blur, decorative motion and custom pointer for flat, opaque cards — for weak systems and phones. A three-step first-run intro lets you pick language, theme, display mode, accent and cursor with a live preview. |
| 🌍 | **Three languages** | **English**, **فارسی** (right-to-left) and **简体中文** (left-to-right). Language cards in the intro and in Settings apply at once without a reload; dates and numbers follow the chosen language; Persian stays right-to-left. |

## Screenshots

All screenshots below are captured from the current **3.3.4** build in English.

### 📬 Inbox, reader and right-click

| **The cockpit** — identity oval (name, address, copy) above one living card; single-line rows, folder rail with live counts, filter chips and smart sort | |
|---|---|
| <img src="docs/img/en/inbox.png" width="620" alt="Inbox — identity oval, one card, single-line rows, folder rail with live counts, filter chips"> | |

| **The right-click menu** — open, reply, star, read state, Print / PDF, copy sender, move to folder, delete; opens at the pointer and docks as a bottom sheet on phones |
|---|
| <img src="docs/img/en/ctxmenu.png" width="620" alt="Inbox context menu — Print / PDF, copy sender address, move to folder, delete"> |

| **One email, one page** — its own URL, back button and action bar; inline pictures render in their place |
|---|
| <img src="docs/img/en/reader.png" width="620" alt="Dedicated email page — back to inbox, older/newer, star, Print / PDF, note, inline pictures"> |

### ⭕ Accounts and mailboxes

| **The account circle** — the one place accounts switch; each account shows its mail count and unread badge before you enter |
|---|
| <img src="docs/img/en/switcher.png" width="620" alt="Account switcher — per-account mails, unread badge, add account"> |

| **Mailboxes** — permanent and temporary inboxes with expiry countdown, forwarding, copy and one-click entry |
|---|
| <img src="docs/img/en/addresses.png" width="620" alt="Mailboxes — permanent and temporary inboxes with expiry, forwarding and one-click entry"> |

### 🌐 Domains

| **Every domain, one card** — lifecycle trail, Active and Catch-all switches, inbox count, last mail; Details opens the full dossier |
|---|
| <img src="docs/img/en/domains.png" width="620" alt="Domains — lifecycle trail, stat strip, Active and Catch-all switches, inbox count, details button"> |

| **The domain dossier** — live DNS verdicts (MX, SPF), a troubleshooting list that names each problem with its fix, and the exact records to compare against |
|---|
| <img src="docs/img/en/domain-details.png" width="620" alt="Domain dossier — live DNS status, troubleshooting list and the records to compare against"> |

### 🩺 Health and storage

| **The fuel gauge** — one D1 database is the whole disk: an animated ring, segmented bar, per-kind rows and the quota editor |
|---|
| <img src="docs/img/en/storage.png" width="620" alt="Storage management — animated ring gauge, segmented bar, per-kind rows, quota editor"> |

| **Mission control for your database** — score ring, D1 latency, every table with row counts and columns, cron heartbeat, mail flow, and a fix button on every problem |
|---|
| <img src="docs/img/en/health.png" width="620" alt="System health — score ring, D1 connection, tables and columns, cron heartbeat, mail flow"> |

### ✉️ Sending and composing

| **The guided sending room** — three numbered steps, labeled fields, the live domain echo, and «Check API» |
|---|
| <img src="docs/img/en/sending.png" width="620" alt="The guided sending room — three numbered steps, labelled fields, the live domain echo"> |

| **The deliverability card** — what SPF, DKIM and DMARC do, per-provider steps, a copyable DMARC starter record and practical habits |
|---|
| <img src="docs/img/en/deliverability.png" width="620" alt="The deliverability card — SPF/DKIM/DMARC steps, copyable DMARC record, practical habits"> |

| **The composer names the service** — a «Sending via» line shows the API and sender that carry the letter; a picker when several share one domain |
|---|
| <img src="docs/img/en/compose-via.png" width="620" alt="The composer with the Sending-via line naming the service and sender that carry the letter"> |

### 🎨 Look, language and comfort

| **One keystroke to everywhere** — <kbd>Ctrl/⌘</kbd>+<kbd>K</kbd> opens navigation, actions and live mail search |
|---|
| <img src="docs/img/en/cmdk.png" width="620" alt="Command palette — navigation, actions, live mail search"> |

| **The room matches your colour** — display mode, Dark or Daylight, twelve colour palettes and the three language cards |
|---|
| <img src="docs/img/en/appearance.png" width="620" alt="Settings → Appearance — display mode, theme, colour palettes and language cards"> |

| **Three languages, one press** — English, فارسی (RTL) and 简体中文 (LTR), applied at once without a reload |
|---|
| <img src="docs/img/en/languages.png" width="620" alt="Language cards — English, فارسی and 简体中文 with native names, samples and direction"> |

| **First-run intro** — pick language, theme, display mode, accent and cursor with a live preview; replay any time from Settings → Appearance |
|---|
| <img src="docs/img/en/intro.png" width="620" alt="First-run intro with live preview and language choices"> |

| **Daylight** — the same liquid-glass room in daylight |
|---|
| <img src="docs/img/en/light.png" width="620" alt="Daylight theme inbox"> |

| **Simple (lite) mode** — flat, opaque cards without blur or moving stage; every feature stays, for weak machines and phones |
|---|
| <img src="docs/img/en/simple.png" width="620" alt="Simple (lite) mode inbox — flat opaque cards, no blur, no moving stage"> |

### 🔔 Notifications and bell

| **Notifications, told honestly** — permission state, enable switch, background-only behaviour and a test notification |
|---|
| <img src="docs/img/en/notifications.png" width="620" alt="Settings → Notifications — permission state, enable switch and test notification"> |

| **The system bell** — unseen badge, live gauges, per-row read and delete, and every event jumps to its page |
|---|
| <img src="docs/img/en/bell.png" width="620" alt="The bell panel — unseen badge, live gauges and event feed"> |

### 🚪 Front door and about

| **The front door** — centred card, living aurora, recovery guide and the shared-access door |
|---|
| <img src="docs/img/en/login.png" width="560" alt="Sign-in — centred card, aurora stage, recovery guide"> |

| **About** — version, update check, maker card and the Climind-W ribbon |
|---|
| <img src="docs/img/en/about.png" width="620" alt="About panel with the update-check card and the Climind-W ribbon"> |

### 📱 On a phone

| **In your pocket** — floating glass pill tabs, drawer sidebar and 44 px touch targets |
|---|
| <img src="docs/img/en/mobile.png" width="300" alt="Mobile inbox with floating glass pill tabs"> <img src="docs/img/en/mobile-reader.png" width="300" alt="Mobile reader — full-width letter, fixed action bar, next and previous"> |

## What's new in 3.3.4

- 🪶 **Simple (lite) mode** — Settings → Appearance → Display mode → Simple. It swaps the moving stage, grain, backdrop blurs, decorative animation and custom pointer for flat, opaque cards and native controls. It opens in Daylight, keeps every feature, and remembers the choice on the device. Weak systems are recognised automatically (`prefers-reduced-motion`, Save-Data, 2 GB memory or 2 cores).
- 🌙 **Idle and hidden tabs stop painting.** After 8 quiet seconds decorative ambient animation pauses; the first pointer, key, wheel, touch or scroll wakes it. A hidden tab pauses at once and catches up when it returns.
- 🪄 **First-run intro** — a three-step welcome with a live preview: language, theme, display mode, accent and cursor, each applied at once. Replay it from Settings → Appearance.
- 🌍 **Simplified Chinese is complete and first class.** The **简体中文** dictionary has the same keys and placeholders as English and Persian (1345 keys each), natural Simplified Chinese, Chinese dates and numbers, a CJK font stack and left-to-right layout. Language cards in the intro and Settings show English, فارسی and 简体中文 with native names, sample lines and direction, and apply at once without reloading. Settings updates in place without a full redraw.
- 📱 **The phone rebuild** — floating glass pill tabs with a gliding indicator, a drawer sidebar, bounded modals, zero horizontal overflow from 320 px, and record layout stability.
- 📬 **Gmail-style mail list** — coloured avatars, bold unread rows, two-line phone rows, smart dates, filter chips with live counts, sort menu, bulk selection and per-filter empty states.
- ✉️ **Compose, sending and notifications** — compact bounded compose sheet with pinned Send, guided sending room with «Check API», composer «Sending via» picker, deliverability card, reliable bell and Chrome notifications, working Notifications tab and parallel settings loading.
- 🖱️ **Cursor wardrobe, intro and speed** — eleven hand-drawn pointer designs with a size dial, a direct `pointerrawupdate` follower, reduced-motion support everywhere, and a quieter idle room.
- 🌐 **Add domain, step by step** — a shared guide in the Add-domain modal, connect wizard, DNS guide and dossier, with the exact records, copy buttons, result states and common mistakes.

Tested: `tsc` clean, i18n parity **1345/1345** (fa · en · zh), v3.3.4 suite **31/31**, UI suite **61/61**, round 3 suite **54/54**, round 4 suite **63/63**, Simplified Chinese suite **43/43**. Full release history lives in [CHANGELOG.md](CHANGELOG.md).

## Who is it for?

- **Anyone tired of spam** — mint a one-hour address for every signup and keep your real inbox spotless.
- **Developers and testers** — spin up dozens of test inboxes, catch system emails, let them expire when done.
- **Privacy-minded people** — no analytics, no third-party scripts; everything lives in your account, under your keys.
- **Domain owners** — turn the domains already sitting on your Cloudflare into a complete mail ecosystem, with a real wizard instead of tribal knowledge.
- **Anyone who wants their tools to actually belong to them** — set it up once, own it forever.

## Install and deploy

**Requirements:** a Cloudflare account with a domain, and Node.js 18+ for the command-line path.

**One-command install (recommended):**

```bash
git clone https://github.com/Erfan-8910/Cmail.git
cd Cmail
bash deploy.sh
```

**Or step by step:**

```bash
npm install
npx wrangler login
npx wrangler d1 create cmail-db        # put database_id into wrangler.jsonc
npx wrangler d1 migrations apply cmail-db --remote
npx wrangler secret put APP_SECRET     # a long random string
npx wrangler deploy
```

Then open the Worker address: Cmail shows a setup gate that walks through the admin account, the domain and Email Routing. On the graphical path, paste the prebuilt [`worker.js`](https://github.com/Erfan-8910/Cmail/releases/download/v3.3.4/worker.js) into the Worker editor, bind the D1 database as `DB`, add `APP_SECRET`, and deploy.

- **Prebuilt [`worker.js`](https://github.com/Erfan-8910/Cmail/releases/download/v3.3.4/worker.js)** — the entire application in one file (about 2.5 MB). This is all the graphical install needs.
- **Full package v3.3.4:** [`cmail-3.3.4-src.zip`](https://github.com/Erfan-8910/Cmail/releases/download/v3.3.4/cmail-3.3.4-src.zip) — sources, [`schema.sql`](schema.sql), [`migrations/`](migrations) and scripts, built from the tagged source.
- **All versions:** [Releases](https://github.com/Erfan-8910/Cmail/releases)
- **Just the database shape:** [`schema.sql`](schema.sql) — console-proof and re-runnable.

Step-by-step deployment and everyday use are covered in the guides listed under [Languages](#languages) below.

## Languages

Cmail ships three complete interface languages. Dates, numbers and direction follow the selected language; Persian stays right-to-left.

| Language | Interface | README | Deployment and usage guides |
|---|---|---|---|
| **English** | Complete (default) | [README.md](README.md) | [docs/DEPLOY.md](docs/DEPLOY.md) · [docs/USAGE.md](docs/USAGE.md) |
| **فارسی** | Complete, right-to-left | [README.fa.md](README.fa.md) | [docs/DEPLOY.fa.md](docs/DEPLOY.fa.md) · [docs/USAGE.fa.md](docs/USAGE.fa.md) |
| **简体中文** | Complete, left-to-right | [README.zh.md](README.zh.md) | Chinese README covers setup and use; the detailed guides are available in English and Persian |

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

**Built to survive a bad day** — the incoming-mail handler degrades gracefully on older databases instead of bouncing your mail, every crash turns into a guide page instead of a raw error, and the health panel knows the difference between "nothing is wrong" and "here is exactly what to press".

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

[Deploy guide](docs/DEPLOY.md) · [Usage guide](docs/USAGE.md) · [Releases](https://github.com/Erfan-8910/Cmail/releases) · [Climind-W](https://github.com/Erfan-8910/Climind-W)

**English** · [فارسی](README.fa.md) · [简体中文](README.zh.md)

</div>
