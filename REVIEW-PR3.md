# Full review — PR #3 "Add Simplified Chinese (zh) language" (iamoio)

- Reviewed on: 2026-12-23
- Repository: `Erfan-8910/Cmail`
- PR: https://github.com/Erfan-8910/Cmail/pull/3
- Head: `46ac9294561aa33046cfbe0bb2d0a74ca39f5d73` (fork `iamoio:feat/zh-cn`)
- Base: `5673bf359b37e51d077d1a4e31de6f8d7e7f5ff2` (`main`, release v3.3.3)
- Diff: 11 commits, 9 files, +5064 −84
- Compared against: branch `fix/idle-gpu-load` head `3685ea0` (3.3.4, round 1–4 + zh round)
- Method: fresh review from scratch. Every commit and every changed line read; the fork's `i18n.js` was loaded key by key; the fork was rebuilt from its own source in a clean worktree (`npm ci`, `node scripts/build-worker.mjs`) and compared byte for byte (fingerprint/tag normalised); the final `worker.js` was compared with `main`'s `worker.js` outside the embedded asset table.

## Verdict

**Safe to merge — but not as-is for a complete Chinese release.** The PR adds no hidden code, no new network call, no redirect, no auth or Worker logic change, no dependency, no schema or data change. Its zh dictionary is complete and well written (1176/1176 keys, parity with fa and en, no empty value, every `{placeholder}` preserved). Its two real code fixes are correct: the language cycle (`nextLang`) and the crash on the Settings → Notifications tab (`bgRow`). Its settings.js string extraction (`devUnknown`, `devBrowser`, `noSubject`, `sendServiceIntro`) is correct.

The PR is **not reproducible and not complete** at source level:

1. Its committed generated files (`src/generated/assets.ts`, `worker.js`) were built from a **dirty local tree**, not from the committed `public/` files: 13 embedded UI files differ from the PR's own source, and the cache-buster fingerprint is stale.
2. Several UI files in the PR's source still hold hardcoded Persian/English branches, so a Chinese user still sees English text and `en-GB` dates in About, Help, Domains, the domain wizard, Gate, Share countdown, player and mail dates.
3. `cmdkLang` and `lookLangD` name only two languages in all three locales, although the language action now cycles through three.
4. No README, docs, zh font stack or zh locale handling.

Our branch `fix/idle-gpu-load` already contains the dictionary, the tri-state wiring, the keyed view strings and every fix listed above, plus the full zh surface (1345 keys) and the rebuilt worker. Merging this PR now keeps iamoio's authorship, and our branch commit then supplies the missing work. That is the recommended path.

## 1. Commits (all authored by iamoio, all signed by GitHub)

| Commit | Author | Subject | Files | Content |
|---|---|---|---|---|
| `85741a4` | iamoio <3050149@gmail.com> | Add Simplified Chinese (zh) language | app.js, cmdk.js, i18n.js | First zh dictionary (1117 keys, parity with fa/en); `nextLang()` (en→zh→fa→en); globe button, login, gate and command palette use `nextLang()`; `storedLang` accepts `zh`; `navigator.language` starting with `zh` selects zh; `applyLang()` sets `lang`, `dir=ltr` for zh and the Chinese title; cmdk `kw` gains `zh`, `chinese`, `简体中文`. |
| `47308f1` | iamoio | Add Simplified Chinese (zh) language | views/auth.js, views/gate.js, views/settings.js | auth/gate use `nextLang()`; Settings → Appearance gains a 简体中文 chip (`setLang('zh'); location.reload()`). |
| `240cc9c` | iamoio | Add Simplified Chinese (zh) language | scripts/check-i18n.mjs | Parity check extended to `fa`, `en`, `zh`: reports missing and extra keys per language. |
| `d2bf2c4` | iamoio | Add Simplified Chinese (zh) language | src/generated/assets.ts | Rebuild (fingerprint `3.3.3.11v59zm-1kr`). |
| `c4fed79` | iamoio | Add Simplified Chinese (zh) language | worker.js | Rebuild. |
| `7b7cb84` | iamoio | Complete Simplified Chinese translations | i18n.js | +59 keys × 3 languages (1117 → 1176): `devUnknown`, `devBrowser`, `noSubject`, `sendServiceIntro`, `dhmsDay`, `cloudflareDashboard`, the `aboutStat*`, `dnsCol*`, `help*`, `dom*` blocks. |
| `8b9cf3c` | iamoio | Complete Simplified Chinese translations | src/generated/assets.ts | Rebuild. |
| `419cef0` | iamoio | Complete Simplified Chinese translations | worker.js | Rebuild (large line diff vs `c4fed79` is only escaping/formatting of the embedded table; final file matches main's style). |
| `3e002b8` | iamoio | Fix notifications settings pane | views/settings.js | Removes the undefined `bgRow` from the notifications card; replaces hardcoded `Unknown device`/`Browser`/`(no subject)`/the long sending intro with `devUnknown`, `devBrowser`, `noSubject`, `sendServiceIntro`. |
| `6221cf1` | iamoio | Fix notifications settings pane | src/generated/assets.ts | Rebuild. |
| `46ac929` | iamoio | Fix notifications settings pane | worker.js | Rebuild. |

Merge state on GitHub: `mergeable: true`, `mergeable_state: clean`. `git log` shows all 11 commits with author `iamoio <3050149@gmail.com>`, committer `GitHub <noreply@github.com>`, GPG status `E` (signed on GitHub, public key not in the local keyring).

## 2. Security

**Pass. No hidden or suspicious change.**

- `worker.js` compared with `main`: everything before the embedded asset table and everything after it is **byte-identical**. Only the table changed. No Worker logic, route, auth, cron, bindings, schema or credential change.
- Diff of non-generated files: imports `nextLang`, language buttons, one language chip, dictionary entries, `check-i18n.mjs`. No `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `postMessage`, `eval`, `new Function`, `import()`, `<script`, `innerHTML`, `onerror`, cookie access or redirect.
- The only URL added is inside `helpInstallScript` (zh), the same `git clone https://github.com/Erfan-8910/Cmail.git` install snippet already present in fa and en; it is rendered as monospace text, not as a link or HTML.
- zh strings contain no markup, no protocol handler and no injected attribute.
- No dependency change (`package.json`, lockfile untouched). No schema or migration change. No new settings key or API field. No credential or data change.
- `localStorage` use is unchanged (`cmail_lang`, now accepting `zh`).

## 3. Correctness

### 3.1 Language cycle and detection — correct

- `nextLang()`: `en → zh → fa → en`. Whole cycle, no dead state.
- `storedLang` accepted only when in `['fa','en','zh']`; `navigator.language` starting with `zh` (e.g. `zh-CN`, `zh-TW`) selects zh; `fa` selects fa; otherwise en.
- `applyLang()`: `document.documentElement.lang = lang`, `dir = fa ? rtl : ltr`, zh title `Cmail — 你的液态玻璃邮箱`.
- Wired in: top-bar globe (`app.js`), command palette action (`cmdk.js`), login and setup gate (`views/auth.js`, `views/gate.js`), Settings chip (`views/settings.js`). Command palette search keywords include `zh`, `chinese`, `简体中文`.
- Note: `zh-TW`/`zh-HK` browsers receive Simplified Chinese — acceptable and stated in the PR title ("Simplified Chinese").

### 3.2 Notifications pane fix — correct and important

On `main` (`5673bf3`), `notificationsPane()` in `public/assets/js/views/settings.js` passes `bgRow` to `h(...)` at line 306, but `bgRow` is declared **nowhere** in the file. Opening Settings → Notifications therefore threw a `ReferenceError` and the pane failed to render. The comment above already says the «quiet while in view» switch is gone (v3.3.1). PR commit `3e002b8` removes that single line; the card then renders toggle + permission chip + test row. Correct, minimal, no leftover `notifBg*` key (none exists in main, PR or our branch).

### 3.3 Keyed strings in settings — correct

`devUnknown`, `devBrowser`, `noSubject`, `sendServiceIntro` exist in all three dictionaries and are used in the right places (devices card, storage "biggest" list, sending pane intro). The old hardcoded fa/en branches in those three spots are gone.

### 3.4 Generated files do NOT reproduce from the PR's own source — major finding

A clean build of `origin/pr3-head` in a separate worktree (`npm ci` from the PR's lockfile, then `node scripts/build-worker.mjs`) produces:

- `src/generated/assets.ts`: 25 lines differ from the committed file.
- `worker.js`: 30 lines differ from the committed file.
- Fingerprint: committed `?v=3.3.3.11v59zm-1kr`; rebuilt `?v=3.3.3.fd5hw6-1ko`. The fingerprint is a hash of all `public/` files, so it proves the committed build was made from a **different tree**.

After normalising the fingerprint and its derived asset tags, the committed build **still differs from the PR source in 13 embedded files**:

| Embedded file | Committed generated build (worker.js + assets.ts) | PR source (`public/…`) |
|---|---|---|
| `assets/js/app.js` | Share countdown uses `t('dhmsDay')` (42072 chars) | hardcoded Persian/English `lang === 'fa' ? … : …` (41753 chars) |
| `assets/js/cmdk.js` | `em.subject \|\| t('noSubject')` | `em.subject \|\| '(no subject)'` |
| `assets/js/help.js` | different (shorter) revision, 3567 chars | 6625 chars |
| `assets/js/views/help.js` | different (shorter) revision, 6167 chars | 13402 chars |
| `assets/js/player.js` | date locale includes `zh-CN` | `fa-IR : en-GB` only |
| `assets/js/ui.js` | `toLocaleString` includes `zh-CN` | `fa-IR : en-GB` only |
| `assets/js/views/about.js` | `t('aboutStatModes')`, `t('aboutStatDomains')`, `t('aboutStatDigitCodes')`, `t('aboutStatEncryption')` | hardcoded `'حالت حساب' : 'account modes'`, `'دامنه' : 'domains'`, `'رقم برای هر کد' : 'digit codes'`, `'رمزنگاری …' : 'encryption …'` |
| `assets/js/views/auth.js` | DNS table headers use `t('dnsColType'/'dnsColName'/'dnsColValue'/'dnsColPriority')` | hardcoded `'Type'`, `'Name'`, `'Value'`, `'Priority'` |
| `assets/js/views/domains.js` | DNS headers keyed; 19404 chars | hardcoded headers; 21105 chars |
| `assets/js/views/domwiz.js` | `t('cloudflareDashboard')` | `'Cloudflare Dashboard'` |
| `assets/js/views/gate.js` | `t('gateConnectionsUp')` | hardcoded `'اتصال برقرار است' : 'connections up'` |
| `assets/js/views/mail.js` | `t('noSubject')` | `'(no subject)'` |
| `assets/js/views/share.js` | `t('dhmsDay')` | hardcoded Persian/English `d` suffix |

(`index.html` differs only because the build injects the version query; `assets.ts` and `worker.js` agree with each other — counts of these usages match in both — so they were built together from a **dirty local working tree** containing uncommitted edits. The PR's source does not contain those edits.)

Consequences:

- A maintainer who rebuilds the PR from its committed source gets a **different UI** from the committed `worker.js`: those 13 files lose the keyed strings and the zh-CN date locale.
- The new keys added in `7b7cb84` (`noSubject`, `aboutStat*`, `dnsCol*`, `cloudflareDashboard`, `gateConnectionsUp`, `dhmsDay`, …) are used **only in the generated build**, not in the committed source views. The commit "Complete Simplified Chinese translations" therefore shipped uncommitted view code inside the bundle.
- The fingerprint in the committed files (`11v59zm-1kr`) does not match the committed tree, so clients cache-bust against the wrong value.
- In our branch these files are already properly keyed in source, and the generated files are rebuilt from that source, so this does not carry into our branch.

### 3.5 Chinese is not first-class in the PR's source (gaps that remain visible in zh)

Even ignoring the reproducibility issue, the PR's committed source leaves these two-language branches:

- `views/about.js`: stat labels `account modes`, `domains`, `digit codes`, `encryption` hardcoded; docs link `docs/DEPLOY.(fa|en).md`.
- `views/help.js`, `help.js`: `const fa = lang === 'fa'` template content; zh falls to English.
- `views/domwiz.js`: `const fa = lang === 'fa'`; wizard steps and `'Cloudflare Dashboard'` fall to English.
- `views/domains.js`: FAQ summary hardcoded; DNS headers hardcoded.
- `views/gate.js`: `connections up`, `toFa` only for fa.
- `views/share.js`: duration suffix `d` for non-fa (English `1d 02:03:04`).
- `player.js`, `ui.js`, `print.js`, `views/mail.js`: dates/formatters check only `fa` and fall back to `en-GB`; zh gets British dates, not zh-CN. `print.js` falls back to English copy for zh.
- `bootstrap`: no zh font stack/style (CJK falls back to whatever the OS picks).
- Language selection in Settings reloads the whole page (`setLang('zh'); location.reload()`), same as the existing fa/en chips. Works, but slow and jumps.

Our branch already replaced each of these with keyed strings / `locale()` / `fmtNum()` / `fmtDate()` / zh font stack / language cards.

### 3.6 check-i18n script — weaker than ours

PR version checks key parity only for fa/en/zh (exit 1 on missing/extra). It does not fail on empty values or on `{placeholder}` mismatches, and it reads `keys.en` as the reference (fine). No regression to our branch (we keep our stricter three-language check: missing, extra, empty, placeholder mismatch).

### 3.7 Commit-level observations

- `85741a4` was 1117 keys (matching main's en/fa count at that time). No partial language state: each dictionary commit updates fa, en and zh together.
- `240cc9c` has no dictionary change; script only.
- `c4fed79` and `419cef0` both touch `worker.js`; the 3701-line diff of `419cef0` is only the embedded table being re-serialised (escape style) plus the new i18n — final content matches the expected bundle shape. No logic change.
- Rebuild commits (`d2bf2c4`, `8b9cf3c`, `6221cf1`, `c4fed79`, `419cef0`, `46ac929`) are generated-file-only.

## 4. Translation quality (zh, 1176 keys)

Automated checks on the PR's zh dictionary:

- Key count: fa 1176 · en 1176 · zh 1176. Missing 0, extra 0, empty 0.
- `{placeholder}` sets match en in all keys (0 mismatch).
- Values equal to en: `appName` "Cmail", `persian` "فارسی", `english` "English", `chinese` "简体中文", `byName` "Erfan", `viewGithub` "GitHub" — all proper names / native names. `storageOf` "/" and `gateOf` "/" are symbols.
- No CJK-less value other than the above and `stKind_pdf` "PDF".
- No unexpected Persian/Arabic script: only `persian` ("فارسی") and `cmdkLang` (which names the languages). No Persian sentence leaks into zh.
- No markup, no URL, no protocol.
- Punctuation is consistent Simplified Chinese: full-width colon/comma/period, `「」` quotes, `——` dashes, `…`. Latin technical terms are used where natural and kept from the original (DNS, MX, SPF, DKIM, DMARC, API, Worker, D1, TOTP, 2FA, Base32, PDF, GitHub, Cloudflare, Brevo, Resend, Catch-all, Cron, Cloudflare dashboard labels).
- Long strings spot-checked for meaning and tone: tagline, sending intro (`sendServiceIntro`), the three-step sending guide, deliverability card, help guide (inbox, PDF, recovery, domains, deploy fail), share/permission copy, 2FA vault, updater. They read natural Simplified Chinese, same tone as the en original (direct, second person, short sentences), no machine-translation artefacts found.
- Two strings are wrong for a three-language UI (they still describe two languages, in all three locales):
  - `cmdkLang`: zh `切换语言（English / فارسی）`, en `Switch language (English / فارسی)`, fa `تغییر زبان (فارسی / English)` — should name 中文/简体中文 too.
  - `lookLangD`: zh `波斯语（从右到左）或英语——一次选择，全部焕新`, en `Persian (right-to-left) or English — one pick repaints everything`, fa `فارسی راست‌به‌چپ یا English …` — should name Simplified Chinese.
- `notifTestD` uses "service worker" untranslated — acceptable technical term.

Our branch keeps all 1176 values except those two strings (both updated to name the three languages) and adds the 169 keys of our newer 1345-key surface, all translated.

## 5. Parity against our branch (3.3.4, 1345 keys)

- Main base: 1117 keys. PR: 1176 keys. Our branch: 1345 keys (`fa 1345 · en 1345 · zh 1345`).
- 169 keys exist in our surface but not in main/PR (rounds 1–4 and the zh round: language cards, `fmtNum`/`fmtDate`, simple mode, intro, swipe, upload texts, health rows, etc.). Our zh covers all 1345; PR's zh covers its own 1176.
- PR zh vs our zh: 1174 values identical, 2 improved by us (`cmdkLang`, `lookLangD`).
- Conflict areas for the merge: `public/assets/js/i18n.js` (our dictionary is a superset), `public/assets/js/views/settings.js` (ours has language cards + in-place sync; PR removes `bgRow` and keys four strings — our file already has all five changes), `scripts/check-i18n.mjs` (ours is stricter and includes zh), `src/generated/assets.ts` and `worker.js` (ours rebuilt from current source). `app.js`, `cmdk.js`, `views/auth.js`, `views/gate.js` are already compatible (`nextLang`). No conflict in behavior; take our side for all five files where they differ in superset form.
- Regressions against rounds 1–4: none introduced by the PR once merged with our code; the PR's generated files must be discarded and not shipped.

## 6. What our branch already fixes (mapped to findings)

| Finding | Status on `fix/idle-gpu-load` |
|---|---|
| 13 embedded files differ from source; stale fingerprint | Fixed: generated files rebuilt from our source; our source has the keyed views. |
| `bgRow` crash on Notifications | Already removed; same fix as PR. |
| `cmdkLang` / `lookLangD` omit Chinese | Fixed in fa, en, zh. |
| Hardcoded English/Persian in About, Help, Domains, wizard, Gate, Share, print, player, mail dates | Fixed with keys, `locale()`, `fmtNum()`, `fmtDate()`. |
| zh locale/dates use en-GB | Fixed (`zh-CN`). |
| No zh font stack | Fixed in CSS (`--font-zh`). |
| Settings language switch reloads | Replaced by three language cards, applied in place without reload. |
| Weaker i18n check | Replaced by three-language check with missing/extra/empty/placeholder. |
| zh surface 169 keys behind our 1345 | Covered; `npm run check:i18n` reports `fa 1345 · en 1345 · zh 1345`, exit 0. |

## 7. Recommendation

1. Merge PR #3 with `--no-ff` (GitHub merge commit) so iamoio's 11 commits stay in history with their authorship.
2. Do not ship the PR's `worker.js` / `src/generated/assets.ts`; our rebuild from current source replaces them.
3. Keep our `i18n.js`, `settings.js`, `check-i18n.mjs` and generated files at merge time (superset of the PR's work).
4. Thank iamoio in all three READMEs (already done; add Chinese README in the README round).
