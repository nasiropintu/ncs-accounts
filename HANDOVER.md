# NCS Accounts — Handover | v11.30.90 | ncs-v185 | 2027-01-02

| | |
|---|---|
| **Shop** | Nur Computer & Stationery |
| **Current version** | **v11.30.90** (`versionCode 113090`) |
| **Service worker cache** | `ncs-v185` |
| **Last entry** | 2027-01-02 (UTC+6)
| **Latest change** | Show one theme-appropriate header logo in Android WebView |
| **Contributors** | Codex, ChatGPT, Claude profiles, Antigravity, Manus |

Two Claude profiles work on this app and **do not share memory**. This file is their shared memory.
Section numbers are referenced by the rules below. Do not renumber them.

**Contents:** Priority Actions · 0 Session Protocol · 1 Files · 2 Architecture · 3 Data Model · 4 Rules · 5 Known Quirks · 6 Roadmap · 7 Session Log · 8 Bug Fix History · 9 Native Apps

---

## Priority Actions (Beta Test Gate)

Verify these before starting or continuing the Beta Test.

| # | Check | Requirement | Status |
|---|---|---|---|
| 1 | **Auto-sync on save** | Every `save()` must trigger `schedulePush()`. Syncing only on manual refresh fails the beta. Since v10.1.2, `save()` in `src/js/01-core.js` calls `window.NcsSync.schedulePush()` directly. | Verify |
| 2 | **`config.js` cleanup** | One object only, containing `SYNC_MODE`, `API_URL`, `API_TOKEN`, `BETA`. Remove any duplicate `window.NCS_CONFIG` block holding an encrypted `"enc"` object. | Verify |
| 3 | **Roadmap versioning** | Future features use `v10.x`, not `v9.x`. | Done |

---

## 0. Session Protocol

### 0.1 Start-of-session checklist (both profiles)
1. Ask the owner to upload the **latest** `index.html`, `sw.js` and this `HANDOVER.md`. Never work from an older copy.
2. Read Sections 2 and 4 before changing anything.
3. One feature per version. Do not refactor unrelated code.

### 0.2 Version Release Contract (modular source)
- The single source of truth for the version is `APP_VERSION` in `src/js/10-sound-clock.js`.
- Add a `VERS.unshift` entry in ascending order (Rule 36).
- Add a `UPC.unshift` entry, moving the state `Planned` to `Done`.
- Bump the service worker cache in `sw.js`: `ncs-vN` to `ncs-v(N+1)`.
- Bump `package.json` and `.native-version.json`.
- Compile with `npm run build` or `npm run prepare-www` and verify with the AST syntax validator.
- Add a Section 7 entry.
- Deliver complete runnable files, never patches.

### 0.3 Bug Fix Contract
Every fix follows the strict six-field schema:

```js
{ d: 'YYYY-MM-DD HH:MM (UTC+6)', v: 'VERSION', w: 'AUTHOR', a: 'SYMPTOM', b: 'CAUSE', c: 'FIX' }
```

Prepend it to **Section 8** of this document **and** to the in-app `BUGS` array.

### 0.4 Bug Reporting and Support Dispatch
- The in-app Bug Reporter (More tab) sends a structured summary to the developer WhatsApp `+8801765420566`: device, role, timestamp and `getLastError()`.
- `diag.js` keeps a rolling 200-event buffer in `localStorage` key `ncs_diag_v1`.

### 0.5 Main Push and Commit Contract (permanent)
At the completion of any task, feature or fix, always provide the full Git commands using the exact changed-file list, commit summary, and `git push origin main`. Do not replace commands with GitHub Desktop steps.

### 0.5.1 Version Bump After Every Change (permanent)
- After **every fix, change, update or upgrade**, bump `APP_VERSION` by one patch version before handoff, including documentation-only changes.
- Keep `package.json`, `package-lock.json`, `.native-version.json` (`versionCode`), the service-worker cache, generated `index.html`, `VERS`, `UPC`, this handover and the active plan consistent as applicable. Build the web bundle and run version consistency and diff checks.
- Every completed-work response must include the exact Git add, commit and push commands for the changed files.

```
git add <all changed files>
git commit -m "<commit summary>"
git push origin main
```

### 0.6 Build and Release Source of Truth (permanent)
- Android APKs, Windows installers, and Android live-update bundles are built and published by GitHub Actions using `.github/workflows/build.yml`.
- Treat the GitHub Actions run and its published GitHub Release artifacts as the authoritative build. Local `dist/` or `android/app/build/outputs/` files may be stale and must not be used to identify the current release.
- Before release, confirm the workflow ran for the intended commit/version, all jobs and required gates passed, and the expected artifacts are attached to the matching `v<version>` release. If no local native build exists, that is expected and is not a blocker.
- Do not claim a platform artifact was built or verified from local files unless a local build was explicitly requested.

---

## 1. Files

| File | Purpose |
|---|---|
| `index.html` | The whole app, compiled from `src/` |
| `sw.js` | Offline cache, network-first. Cache name `ncs-vN` |
| `manifest.webmanifest` | PWA install information |
| `config.js` | Sync config: `SYNC_MODE: 'v2'`, `API_URL`, `API_TOKEN`, `BETA: true` |
| `diag.js` | Diagnostics engine: rolling 200-event buffer (`ncs_diag_v1`) and bug report exporter |
| `sync.js` | Sync engine. Whole-state sync (`stateOut()` / `mergeState()`) since v10.2.0 |
| `SolaimanLipi-*.ttf` | Bengali font |
| `icon-*.png`, `logo-*.png` | Icons and logos |
| Google Apps Script | `Code.gs` Web App inside the owner's Google Sheet. Stores full state in the `State` sheet (40,000-character chunks), readable rows in `Entries`, and daily `Backup <date>` snapshots |
| `src/` | Modular source: `template.html`, `styles/main.css`, `markup/app.html`, and ordered modules in `js/` (including media player and invoice workspace modules) |
| `scripts/build.js` | Zero-dependency compiler with built-in AST validator (`vm.Script`) and watch mode |
| `package.json`, `package-lock.json`, `electron/`, `native/`, `scripts/`, `electron-builder.config.js`, `build/`, `.github/workflows/build.yml`, `SETUP.md` | Native Android and Windows apps (Section 9). Do not edit unless the task concerns the native apps |

---

## 2. Architecture

### 2.1 State and storage
- **State:** one object `S`, saved to `localStorage` key `ncs_accounts_v2` by `save()`.
- **IndexedDB (v10.0):** `NcsDB` adapter (`ncs_idb_v1`) saves asynchronously in the background, removing the 5 MB limit while keeping instant synchronous boots from `localStorage`.
- **Collections:** `entries`, `products`, `bills`, `moves`, `cust`, `ltx`, `atts`. Stamped with `u`, merged by `mergeById`.
- **Other synced keys (v9.24):** `days`, `names`, `parties`, `log`, `users`, `start`, `walletDates`, `counts`. `pending` and `history` merge by id.
- **Local-only keys (v9.22):** `theme`, `dayStart`, `dayEnd`, `lang`, `lockout`, `sync`, `snaps`, `logSent`, `synced`, `posSince`, `motion`, `sound`, `lastBackup`.
- **Storage warning (v9.27):** a 4 MB advisory appears on save failure or when the threshold is exceeded. Dismiss hides it (`style.display='none'`); `window._storageWarnDismissed` is in memory only.
- **Encrypted backups (v10.0):** password-protected AES-GCM-256 export (PBKDF2) in Accounts settings, with decryption on restore behind a confirmation safeguard.

### 2.2 Sync
- **Current engine (v10.2.0):** whole-state sync. `stateOut()` and `mergeState()` move 100% of state as one atomic payload (`entries`, `bills`, `products`, `moves`, `cust`, `ltx`, `atts`, `wManual`, `start`, `days`, `users`, `walletDates`, `counts`, `names`, `parties`, `pending`, `history`, `epoch`, `rebootN`, `drawerBase`). Fields critical to balances (`ld`, `act`, `cat`, `pay`, `w`, `cu`, `adj`, `void`, `vr`, `vb`) travel verbatim in JSON.
- **Backend:** `Code.gs` round trip is about 200 ms.
- **Timing:** active-tab poll is 15 s and sleeps on a hidden tab (v10.2.0). Push debounce is 400 ms with an automatic pull 200 ms after a successful push (v10.1.5). A `visibilitychange` listener pulls when the app regains focus.
- **Echo-storm guard:** `primeLH()` runs after every remote merge (`applyRemote`, `mergeRemoteFrom`). `window.S` is re-bound after each remote update.
- **Auto-sync hook:** `save()` calls `NcsSync.schedulePush()` (Rule 37).
- **Conflict resolution:** last-write-wins by the higher `u`. `nextU()` strictly exceeds all local and server-acknowledged timestamps. Dates normalise to UTC+6 via `toBdDate` and `toBdTime`.
- **Hourly fallback backup** is saved to `_Blob`.
- **Status pill:** single dot with label. Green `Synced`, yellow `Pending`, red `Offline` / `Conflict`, outline `Off`. `sync.js` drives it on push, pull and network failure. Clicking the pill or header refresh forces an immediate sync.
- *Superseded:* the v10.0 to v10.1.x "Model B" delta engine with 12 structured mirror sheets was replaced in v10.2.0 (see Sections 7 and 8).

### 2.3 Diagnostics and bug reporting
- `diag.js` captures uncaught errors, unhandled rejections and network events in the rolling `ncs_diag_v1` buffer.
- **Legacy reporter (More tab):** WhatsApp dispatch and full diagnostic clipboard copy, with a log download fallback.
- **Tab bug reports v12 (v11.1.0):** a floating `#tabBugFab` button on every tab, hidden on the lock screen. It auto-detects the active tab and captures role, staff name, date, time and version. Two fields: *Bugs / Errors* and *Requirements / Solution*. Each report becomes a Markdown file stored in `S.bugReportsV12`. Admins inspect, filter, resolve, copy, delete and bulk-export (`NCS_All_Bug_Reports_v12.md`) from the More tab.

### 2.4 Interface and interaction
- **Theme (v9.20):** three modes, `auto` (OS), `light`, `dark`. `#themeBtn` cycles Auto, Light, Dark. Day/Night is removed. Light and dark use design tokens (v10.4.0): slate `#F8FAFC` / obsidian `#0B0F19` surfaces, emerald brand, forest cash-in, crimson cash-out, amber warnings, and a five-colour chart palette (`--ch1` to `--ch5`).
- **Header (v11.2 to v11.4):** three-column desktop grid with a compact two-row tablet/phone layout. Left, unchanged shop logo artwork shown smaller and without a heavy frame, shop name in a moderate weight, and role pill. Centre, Bismillah, live clock, weekday, Gregorian and Bengali date, plus Dhaka weather. Right, an accessible outline prayer shortcut (hover/focus preview, click opens the schedule dialog), theme, refresh and the sync pill (`#topSync`). Theme-aware translucent surface with a subtle divider; the phone sync label is visually hidden but remains available to screen readers.
- **Navigation (v10.4.2 to v10.4.4):** five tabs, `Overview`, `Ledger`, `Counter`, `Accounts`, `More`, with bilingual labels. Desktop (≥900 px) uses a vertically centred floating dock that expands on hover from 54 px to 190 px. Products and Stock live inside Counter; Management is merged into More.
- **Transitions and motion (v9.20 to v9.22):** `.view.on` fades in (220 ms). `animateCounts()` counts `.cnt` elements from 0 to `data-to` over 400 ms. `saveCheck()` shows a green SVG tick. `button:active` scales to 0.97. POS cart rows use `.slidein` / `.slideout`. Everything is a no-op under `data-rm` (reduced motion, taken from the OS; no manual toggle).
- **Refresh:** the two-arrow SVG spins once on tap.
- **Modals and touch (v9.25):** `.dlg` capped at 88vh with sticky `.oa` actions. `.lnk` min-height 34 px, POS cart `.x` 40 px. POS is two-column on desktop with a sticky cart and search-first on mobile. Ledger header uses a `⋯ More` dropdown.
- **Counter presets (v10.3.0):** `DEFAULT_PRESETS` / `getPresets()` give 1-tap service chips in POS (`.svc-presets`) and Accounts (`#accPresets`). Admin customises them in More. Stored in `S.presets`.
- **Accounts layout (v9.29):** the Transaction Details table, Search and Filter bar and check bars sit directly below the New Transaction section (`#fsec`).
- **Section and card settings (v9.29):** admin-only More button for quick balance shortcuts and per-section visibility toggles for Home and Accounts (`S.cardSettings`, protected in `LOCAL`).
- **More tab (v10.4.2 and later):** Wallets and MFS quick view, Staff and Roles, Reports Hub, Counter presets, Section and card settings, Sound toggle, Theme switcher, Bug reporters, Version History, Change Log, Self-Test and Force Logout. The single EXE Video icon launches the standalone NCS Player; file type determines video or audio presentation; the Overview Invoice shortcut opens the searchable invoice workspace.
- **Download safety (v9.22):** `dlFile` appends the `<a>` to the DOM before clicking and falls back to a `window.open` data URL.
- **System audit (v9.27):** cryptographic `uid()`. `r2()` rounding in `calc()`, `prevFor()`, `lBal()`, `ledRows()`, `wltRun()`. `autocomplete="off"` on PIN fields. `touch-action: manipulation` on buttons. Dynamic theme-button `aria-label`.

### 2.5 Wallets and cash
- **Wallet balances (v9.29):** wallet cards are a pure manual balance sheet. `S.wManual` stores each balance directly, `calcWallets()` reads it, and `adjustSingleWallet` writes only to `S.wManual[key]`. A Reset to Zero button is included.
- **Admin Prime adjustments (v9.29):** `doSaveWalletOpening` never aborts. The adjustment anchors the actual balance everywhere. Resulting deficits are caught by `checkWalletCollisions()`, queued in `S.pending` as `wallet-collision` items, and flagged with a "Deficit Review" badge.
- **Date-anchored openings (v9.20):** `S.walletDates` holds `{d, by, at, reason, bk, ng, rk, bka, gp, robi, cir, prev, discrepancy}`. `S.wallets` is the base opening. A past-date opening requires the Admin PIN and logs a `walletAdjust` entry. Each date may hold only one anchor (v9.29).
- **Cash adjustment (v9.20, history v9.24):** past-date targets require the Admin PIN; adjustment entries carry `pinBy` and `pinAt`. Present-day adjustments roll to `nextOpenDay` without a PIN. `S.counts` keeps permanent history (note denominations, book total, difference, reason) via `cashCountHistory()`.

### 2.6 POS and ledger
- **POS void (v9.20):** a reason matching `/^test$/i` marks the bill and entry `test:1`. These appear in an admin-only "Test" section and are excluded from every total. Admin can "Remove permanently" a voided bill (`b.removed=1`, `e.removed=1`); removed bills are hidden everywhere.
- **Borrower/Lender transactions (v9.20):** identical to Customer. Any In/Out with any method (Cash, MFS, Recharge); no special direction.
- **Sub-accounts (v10.1.0):** optional `parentId` on parties. `lSubAccounts(cId)` and `lCombinedBal(cId)` give combined group balance. The party form has a cycle-safe Parent Account selector, and parent profiles list sub-accounts with a Group Statement toggle (`window._incSubsStatement`).
- **Thermal printing (v10.0):** Web Serial / Web Bluetooth ESC/POS streaming with auto paper cut and drawer kick (`ESC p 0 25 250`), falling back to standard print.
- **Due reminders (v9.23):** `dueNoticeText()` writes a polite Bengali reminder. `lLinks()` swaps SMS/WhatsApp links for "বকেয়া SMS" / "বকেয়া WhatsApp" when the balance is negative.

### 2.7 Sound
- `var Sound` (Web Audio): `tick` (tab/dialog), `chaChing` (sale/entry save), `buzz` (errors), `chime` (background sync), `test` (Settings button).
- `enabled()` requires `S.sound` and no `data-rm`. The AudioContext is created or resumed on the first `pointerdown`, `keydown` or `touchstart`. `play()` waits for `ctx.resume()` before scheduling tones (v9.22.1).
- Default **off**. Toggle in Settings (admin-only) and via `#sndBtn` in More ("Sound effects: ON/OFF"), which plays the test chime when turned on.

### 2.8 Sync restore (v9.28)
GET protocol restored for `getRemote()`, `importPos()` and `importCatalog()`. `badKey()` no longer wipes `S.sync` prematurely.

---

## 3. Data Model

| Structure | Shape |
|---|---|
| `cust` | `{id, name, phone, fb?, img?, note, kind?, addr?, rel?, due?, dueNote?, del?, delReason?, dby?, dts?}`. `kind` is Customer, Investor, Supplier or Borrower/Lender (legacy `Lender` / `Borrower` map to Borrower/Lender at read time). `due` / `dueNote` show as a party reminder |
| `ltx` | `{id, c, dir, btype?, amt, parts?, d, d2, t, m, who, note, by, eb?, void?, vr, vb, fix?, dupDismissed?, flag?, prop?, voidReq?, l9?, lnk?, le?, ok?, okb?, src?}` |
| `ltx.flag` | `{state: pending\|cleared\|rejected, by, at, reason, cb?, ca?, rb?, ra?, rr?}` |
| `ltx.prop` | `{state: pending\|approved\|rejected, by, at, reason, to, rb?, ra?, rr?}` |
| `ltx.voidReq` | `{state: pending\|approved\|rejected, by, at, reason, rb?, ra?, rr?, vb2?}` |
| `atts` | `{id, ref, d, by, at, del?, db?, dt?}`. `ref` is `'e'+entryId` or `'l'+ltxId` |
| `walletDates` | `[{d: 'YYYY-MM-DD', by, at, reason, bk, ng, rk, bka, gp, robi, cir, prev: {...}, discrepancy: {...}, pinBy?, pinAt?}]`. The most recent entry on or before a date is the active opening |
| `counts` | `[{id, d, t, at, by, total, book, diff, reason, den: {1000: N, 500: N, ...}, pinBy?}]` |
| `entries` | Daily accounts, read by `cash()` and `calc()` |
| POS bill flags | `b.test = 1` (reason `test`); `b.removed = 1` (admin permanent removal); the matching entry is flagged too |
| Party balance | Sum of `in` minus `out` over non-void entries |
| Stock override | `adminCheck`, `adminChecked`, `adminRejected`, `target` |

---

## 4. Rules (do not break)

### Release and delivery
1. **Every release** follows Section 0.2: bump `APP_VERSION`, add `VERS` (ascending) and `UPC`, bump `sw.js`, `package.json` and `.native-version.json`, add a Section 7 entry, run `npm run prepare-www`. **Deliver complete files, not patches.**
40. **Every fix, change, update or upgrade is a versioned release**: follow Sections 0.2 and 0.5.1; documentation-only changes also get a patch bump.
10. Run `node --check` before handback.
14. **Parallel merge** is three-way. Expect conflicts in `APP_VERSION`, `VERS`, `UPC` and the `sw.js` cache.
25. Record who built it (`by` / `w`).
28. `VERS.by` backfill is done for v9.0 to v9.4 (v9.17).
36. **`VERS` order is ascending (v9.28.1).** Do not prepend in descending order. `VERS.unshift` from oldest to newest in the same IIFE leaves the latest at `VERS[0]`.
39. **Two-Tree Synchronization and Compilation Contract (v10.4.0).** Develop only in `NCS WORK - STATION/ncs-accounts-main/src/`. Compile and verify every change with `npm run prepare-www`. Then mirror all modified files (`src/`, `index.html`, `www/`, `HANDOVER.md`, `package.json`, `.native-version.json`, `sw.js`) to the local clone `C:\Users\User\OneDrive\Documents\GitHub\ncs-accounts`. Never edit a single file in the GitHub clone in isolation. Bundles, documentation and source move together as one atomic commit.

### Data integrity
2. Synced data goes into `COLS`. Always `save()`.
3. **Never hard-delete money records.** Use `void` with a reason, `removed` for POS permanent removal, `del` for parties.
4. Ledger and cash connect only through `ledReconcile()`.
8. Dates are ISO and shown with `sd()`.
17. `n()` is a formatter, not a parser.
18. Wallet category names are stored values.
19. Wallet limit checks live in `checkWalletLimit`.
22. Ledger-linked entries are read-only in Accounts.
23. Purchases are never saved as Due.
30. **Wallet openings are date-anchored (v9.20).** A past-date opening needs the Admin PIN. Never write directly to `S.wallets` when a dated entry is the right tool. Show the discrepancy in the Management opening-history list.
31. **POS void reasons matching `/^test$/i` go to the Test section (v9.20).** Test bills are excluded from all totals. `removed` is admin-only, needs a reason, and can never be undone from the UI.

### Access and security
5. **Permissions:** ledger is for admin, accountant and cashier. Cashier adds and flags. Accountant proposes (edit or void). Admin approves or rejects. Management is admin. Party edit and archive are admin. **Keeper sees Products and More only (v9.20).**
6. Escape all user text with `esc()`.
9. Secrets never go in files.

### Code and interface
7. CSS clash awareness: `.lt` belongs to POS.
11. Search for existing classes before adding.
12. Dark mode uses tokens only. Never hard-code colours. (v10.4.0 introduced the emerald brand tokens.)
13. **Scope trap:** POS-private `dlg`, `toast` and `stockMap` are not global. `POS.stockMap()` is exposed on the POS return object.
15. Capitalise labels: "Bkash", not "bKash".
16. The shop name comes from `shopN()`.
20. Startup order: `applyLang();start();` at the bottom.
21. No module-level `var` in `save()` / `render()` paths.
24. Sync dot colours are fixed.
26. Measure before optimising.
27. Long lists use paging.
29. Theme has exactly three modes (v9.20).

### Sound and motion
32. **Sound is a local device preference (v9.22).** Stored in `S.sound`, listed in `LOCAL`, never synced. The engine is a no-op when `S.sound` is falsy or `document.documentElement.dataset.rm` is set. Do not call `Sound.*` outside guarded sites; wrap fire-and-forget calls in `try/catch`.
33. **Motion helpers respect `data-rm` (v9.22).** `animateCounts`, `saveCheck`, `slideInLast`, `removeLineAnimated` and the global `button:active` scale all turn off under reduced motion. Keep the `.cnt` / `data-to` convention for new count-ups.
34. **`play()` must await `ctx.resume()` (v9.22.1).** Never schedule tones before the AudioContext is `running`. This fix made sound audible on Android WebView and iOS Safari.
35. **Sound is off by default.** Do not change the default without owner approval. The "▶ Test sound" button is the fastest check.

### Sync and support
37. **Auto-Sync (v10.0.0-beta).** Every `save()` MUST trigger `schedulePush()`. Do not rely on manual refresh buttons.
38. **Bug Reporting and Support Dispatch (v10.1.1).** The More-tab Bug Report modal gives 1-tap WhatsApp dispatch to `+8801765420566` with pre-filled version, timestamp, role, activity, issue description and `getLastError()`. It also offers one-click clipboard copy of the full diagnostic payload and a log download fallback.
40. **Zero-Trust Sync Protocol & Secrets Boundary (v11.16.0 - v11.20.0).**
    - Never commit secrets to git. `config.js` and `Code.gs` are strictly ignored by `.gitignore`. Reference templates `config.example.js` and `Code.example.gs` must be used for public distribution.
    - Client credentials live in device `localStorage` (`ncs_sync_url`, `ncs_sync_key`) and are configured in-app via Settings.
    - Google Apps Script supports dual-key rotation (`VALID_KEYS` array) for zero-downtime key rotation.
    - Authenticated POST protocol with fallback chain and `redirect: 'follow'` ensures reliable communication through GAS redirects.
    - Revisions are server-assigned monotonic integers (`nextRev = cur.rev + 1`) locked via LockService, eliminating client revision spoofing.
    - Pre-recovery automated rollback snapshots (`Snapshot_PreRecovery_<datetime>`) are created before any admin disaster recovery overwrite.
    - Formula injection is neutralized in `Code.gs` via `escFormula_` (single-quote prefixing on `=`, `+`, `-`, `@`) and client-side `csvCell`.
41. **Automated QA Test Gate & Financial Arithmetic Invariants (v11.19.0 - v11.20.0).**
    - All financial calculations (`calc()`, `cashBook()`, `lBal()`, `lCombinedBal()`, `isWalletTransfer()`, `checkWalletLimit()`) and sync conflict guards MUST be covered by unit tests under `tests/`.
    - Run `npm test` (`node --test tests/*.test.js`).
    - `npm run prepare-www` and GitHub Actions CI automatically gate builds on 100% test pass. Never bypass this gate.
42. **Storage Security & Client Trust Boundary (v11.20.0 - SEC-05).**
    - Browser `localStorage` and `IndexedDB` rely on OS-level device access controls (Android screen lock / biometric, Windows user account isolation).
    - On shared or public workstations, use the 1-click **"Clear Credentials"** button in Settings or Diagnostics to purge cached credentials.
    - For long-term backups and data migration, use the built-in AES-GCM-256 password-encrypted backup export (`NCS_Backup_*.json.enc`) using PBKDF2 (100,000 iterations).

---

## 5. Known Quirks

### Accounts and data
- **Start fresh** carries balances forward and queues a reconciliation item.
- Bkash Personal moves `bk`; Bkash Agent moves `bka`.
- Due purchases are impossible for new entries (v9.3); old ones are flagged.
- Wallet-transfer categories are excluded from Sell/Buy totals (v9.6).
- Undo checks wallet balances (v9.6).
- Stock overrides are excluded while pending (v9.6).
- Change Log keeps 500 lines.
- Bills imported from an external POS inbox carry no wallet.
- Sample "Load Riyad notes" was removed (v9.18).
- **Wallet opening anchors (v9.20):** the first anchor may be a migration of `S.wallets`. Later anchors override the running balance at their date. Any discrepancy is logged with a snapshot of the computed value.
- **POS Test / Removed (v9.20):** test bills appear only in the POS Bills dialog filter "Test". Removed bills are hidden everywhere, even from Test.

### Roles and navigation
- Cashier flags, accountant proposes, admin approves (v9.10 to v9.16).
- Admin had 6 bottom tabs and Keeper 2 (v9.20). Navigation was restructured to 5 tabs in v10.4.2; verify role visibility against the current build.

### Sync and storage
- Sync key transport is still in GET URLs (accepted limitation; POST causes a loop).
- Restore (v9.11) is not a full remote rollback.
- Photos live in the synced blob (v9.14); Sheet size tolerance is unknown.
- Sync dot is a single dot with a periodic blink (v9.20).
- Storage quota: `persist()` shows the 4 MB warning; the dismissal resets on page reload (v9.27).

### Sound and motion
- **Sound default (v9.22):** off. The toggle lives in admin-only Settings, so non-admins cannot enable it from Settings (More has `#sndBtn`). The AudioContext is created lazily on the first tap.
- **iOS Safari (v9.22.1):** the AudioContext may need to be created synchronously inside a real gesture. If nothing plays after the resume fix, ask the user to tap "Test sound". If it still fails, the browser is blocking audio.
- **Reduced motion still silences sound (v9.22.1):** `Sound.enabled()` returns false when the OS has "reduce motion" on. The Test button bypasses this by design.
- **Count-up (v9.22):** uses `requestAnimationFrame` and re-runs every time Home is drawn, including period tab changes. The checkmark overlay is `pointer-events:none` and removes itself.
- **More tab (v9.22.2):** four buttons: বাংলা, Sound effects ON/OFF, Settings, Lock. Settings is no longer hidden.

---

## 6. Roadmap

### 6.1 Planned
Version numbers are assigned at release. The numbers v10.4 to v10.7 originally earmarked here were used by shipped work.

| Feature | Description |
|---|---|
| **Today's Estimated Gross Profit card** (Home) | Live profit from (Selling Price − Cost Price) for items sold today |
| **Low-Stock and Out-of-Stock alert chip** (Home) | 1-tap chip for items at or below the minimum threshold |
| **Thermal Due Payment Receipt** (ESC/POS) | 1-tap print slip for ledger due collections |
| **Security and Ledger Sheet** | Sync key rotation with encrypted config, plus a dedicated Ledger sheet in Google Sheets |

### 6.2 Still open
1. Sync key rotation (needs Apps Script).
2. Send only changed records (needs Apps Script; delta sync shipped in v10.0.0-beta and was replaced by whole-state sync in v10.2.0).
3. Effectiveness pass (owner to specify which taps per role).
4. Optional Ledger sheet in Google Sheets (Apps Script).

The five-colour chart palette (formerly Phase 1b) was delivered in v10.4.0.

### 6.3 Shipped

| Version | Delivered |
|---|---|
| **v11.4.0** | Executive header polish, smaller unchanged logo, responsive date/weather/prayer layout |
| **v11.3.0** | Refined header: weather in the centre cluster, 44 px prayer icon, framed shop mark |
| v11.2.0 | Executive 3-column header, prayer widget, unclipped shop icon |
| v11.1.0 | Contextual in-tab Bug and Requirement reporting (v12) |
| v10.4.4 | Vertically centred floating tab dock |
| v10.4.3 | Counter top-cart layout, collapsible icon rail, minimalist More tab |
| v10.4.2 | 5-tab architecture, unified Counter and More hubs |
| v10.4.1 | Dead settings and hidden-field cleanup |
| v10.4.0 | Enterprise design system (light and dark), five-colour chart palette, Rule 39 |
| v10.3.0 | Counter speed presets (1-tap service chips, admin customiser) |
| v10.2.0 | Whole-state sync restoration, balance integrity, 200 ms backend |
| v10.1.5 | Instant sync timing (400 ms debounce, post-push pull) |
| v10.1.4 | Sync schema v3 and cache busting |
| v10.1.3 | Multi-device realtime sync and UTC+6 normalisation |
| v10.1.2 | Mobile realtime sync, bidirectional schema, auto-push fix |
| v10.1.1 | 1-tap WhatsApp bug reporter and formalised rules contract |
| v10.1.0 | Sub-accounts, IndexedDB, AES-GCM-256 backups, ESC/POS printing, modular build engine |
| v10.0.0-beta | Delta sync engine, 12 structured sheets, diagnostics logger, bug exporter, live sync indicator |
| v9.29 | Admin Prime MFS and Recharge adjustments, Accounts repositioning, Section and card settings |
| v9.28.1 | Version history cleanup |
| v9.28 | Sync GET restore and reconnect fix |
| v9.27 | System audit hardening |
| v9.26 | Mobile Home Cash Balance bug fixed |
| v9.25 | Comprehensive UI and ergonomics overhaul |
| v9.24 | MFS and Recharge balance quick adjustment |
| v9.23 | WhatsApp and SMS due reminders in Ledger |
| v9.22.2 | Sound toggle visible in More, Settings unhidden |
| v9.22.1 | Sound resume race fixed, Test button, louder gains |
| v9.22 | Sound engine, count-up, save checkmark, tap feedback, POS cart animation, download fallback |
| v9.21 | Clock, phone top-bar tidy, Accounts Void data section with Admin restore |
| v9.20 | POS search, Test/Remove, refresh fix, keeper tabs, party kinds, date-anchored wallet openings, past-date PIN |
| v9.19 | Storage notice, single sync dot, three-mode theme, transitions, refresh |
| v9.18 | Home dashboard |
| v9.17 | Admin PIN change, self-test, `by` backfill |
| v9.16 | Review queue complete |
| v9.15 | Docs cleanup |
| v9.14 | Receipt photos |
| v9.13 | Reduced motion |
| v9.12 | Dashboard clock |
| v9.11 | Restore |
| v9.10 | Ledger search, flags, statement, due dates |
| v9.9 | Bill-first POS |
| v9.8 | Nav, refresh, visual |
| v9.7 | Discount percent and speed |
| v9.6 | Audit hardening |
| v9.5 | Party carry-forward |
| v9.3 | No due purchases |
| v9.0 | Ledger-cash link |
| v8.9 | Wallets |

### 6.4 Verification still missing
- Real multi-device sync against the production Apps Script (the current Beta test).
- Canvas image compression, camera, statement image, and Bengali text in a real browser.
- Apps Script / Sheet blob tolerance with `atts`.
- iOS Safari layout, animation and reduced motion.
- **v9.22 sound and motion on a real phone** (Android WebView and iOS Safari): AudioContext resume timing and the `button:active` scale on the bottom tab bar.

**Known limits (v8.7):** imo and Facebook links from a phone are unavailable. Some strings are English-only. Currency goes through `tk()`.

---

## 7. Session Log
*Newest first. Each entry is a version, a timestamp (UTC+6) and an author.*
### v11.30.90 · 2027-01-02 · Codex
- Force the inactive light or dark header logo variant hidden so Android WebView shows only the active theme mark.
- Cache ncs-v185.

### v11.30.89 · 2027-01-02 · Codex
- Make the 512px light and dark logo masters transparent outside, including the enclosed monitor stand gap, and centre artwork at 94% width; recolour only the dark monitor frame and stand to #F1F5F9.
- Regenerate web, Android and Windows icons at the requested transparent, circle, rounded-square and maskable scales; Android foreground artwork is scaled to 52.6% so the raster artwork stays inside the 66dp safe circle.
- Set the generated Android launcher background to white, register the maskable web icon, use it for Apple touch and remove the header logo scale transform.
- Cache ncs-v184.

### v11.30.88 · 2027-01-02 · Codex
- Make Change Me panels, mobile navigation, empty states and past-week panels follow the active NCS Accounts theme, including with video backgrounds.
- Cache ncs-v183.

### v11.30.87 · 2027-01-02 · Codex
- Keep the Windows app in the notification area when the main window closes, with Open and Exit tray actions.
- Add Windows sign-in startup and hidden-in-tray preferences in Display & Language settings.
- Cache ncs-v182.

### v11.30.86 · 2027-01-02 · Codex
- Restore the supplied NCS Accounts icon across web, Windows, Android and branded icon formats.
- Cache ncs-v181.

### v11.30.85 · 2026-12-31 · Codex
- Add a compact five-prayer tracker to the Change Me dashboard using the header’s existing prayer timing cache.
- Record each prayer as missed, completed with Jamaat or completed without Jamaat; keep these records in Change Me and merge them by id.
- Show Waqt-aware progress in a theme-aware red / amber / green bar.
- Cache ncs-v180.
### v11.30.84 · 2026-12-31 · Codex
- Score scheduled unlogged habits as pending today and zero after the day ends; apply task priority weights and support owner-controlled sensitive habit scoring.
- Show weekly coverage, mark the first operating week partial and include the review component only after Friday ends.
- Add Change Me acceptance tests for score behavior, privacy guard, Bengali labels, deposit preservation and two-device merge behavior.
- Cache ncs-v179.
### v11.30.83 · 2026-12-31 · Codex
- Stamp Change Me records with stable ids and updatedAt, merge records by id, and retain per-record deletion markers so stale device data cannot restore deleted records.
- Show the last encrypted Change Me backup download date in Settings; retain encrypted backup and restore.
- Cache ncs-v178.

### v11.30.82 · 2026-12-31 · Codex
- Add a read-only current-month business income and expense summary from NCS Accounts Sale and Purchase entries in Change Me Finance.
- Keep the summary separate from personal Change Me finance records.
- Cache ncs-v177.
### v11.30.81 · 2026-12-31 · Codex
- Keep a 7:30 AM wake / 11:00 PM bedtime plan from 31 January until edited; add optional Fajr-linked wake time with an editable offset.
- Attribute an after-midnight bedtime to the prior day in both evening check-in and sleep habit logging.
- Cache ncs-v176.

### v11.30.80 · 2026-12-31 · Codex
- Add editable suggested milestones for faith, family, development, health, finance and business. Suggestions stay inactive until explicitly accepted with a target.
- Allow progress updates for accepted milestones and include them in yearly goal scoring.
- Cache ncs-v175.

### v11.30.79 · 2026-12-31 · Codex
- Add a one-screen evening check-in with one-tap results for active habits, automatic task/money summary and four reflection prompts.
- Add an editable optional reminder that appears while the app is running.
- Cache ncs-v174.

### v11.30.78 · 2026-12-31 · Codex
- Default to five active habits: Salah, wake target, record money, meaningful child time and plan tomorrow; pause the other seeded habits.
- Allow the owner to choose a different five while preserving existing logs.
- Cache ncs-v173.

### v11.30.77 · 2026-12-31 · Codex
- Highlight the current savings week and put earlier weeks in a collapsed Past weeks section.
- Show actual deposits against the ৳137,800 target and the total actually deposited this month.
- Allow planned amounts to swap between two different unpaid weeks. Deposited weeks are excluded; the overall target and actual deposits remain unchanged.
- Cache ncs-v172.

### v11.30.76 · 2026-12-31 · Codex
- Put Change Me tasks, habits, this Friday’s savings deposit and scores in that dashboard order.
- Add Today, Tasks, Habits, Money and More mobile destinations, with weekly/monthly tasks, reviews, reports and settings under More.
- Add stronger blurred panels over video and a Change Me video-off preference; translate rendered labels and common status values in Bengali mode.
- Cache ncs-v171.

### v11.30.75 · 2026-12-31 · Codex
- Remove daily task-template entries for money recording, focused child time, wife conversation, parent check-ins and planning tomorrow; the corresponding habits remain.
- Preserve saved task instances and habit logs. The one-time cleanup runs after the Admin unlocks Change Me.
- Cache ncs-v170.

### v11.30.74 · 2026-12-31 · Codex
- Restrict Change Me and its readable records to the Admin session; encrypt local persistence, NCS whole-state sync and Change Me backups with the Admin PIN.
- Add a one-time previous-PIN unlock path after an Admin PIN reset, plus an Apps Script rejection for plaintext Change Me state.
- Existing unencrypted Change Me records must be opened once by Admin to migrate them; sync and main backups stay blocked until that migration is complete.
- Deploy the updated `Code.gs` to Apps Script for the server-side plaintext rejection to take effect.
- Cache ncs-v169.

### v11.30.73 · 2026-12-31 · Codex
- Capture actual amount and date with an in-app form when a savings deposit is marked deposited.
- Allow users to enter or edit actual details on already-deposited rows.
- Cache ncs-v168.

### v11.30.72 · 2026-12-31 · Codex
- Make Change Me follow the main app Bengali / English setting across its interface, starter content, prompts and reports.
- Replace Finance prompt dialogs with validated app forms for income, expenses and debts.
- Cache ncs-v167.

### v11.30.71 · 2026-12-31 · Codex
- Replace the calendar-shaped Accounts tab icon with a clipboard and calculator accounting symbol inspired by the supplied reference.
- Cache ncs-v166.

### v11.30.70 · 2026-12-31 · Codex
- Give Change Me task and habit rows the same frosted glass surface treatment as other standalone app cards.
- Cache ncs-v165.

### v11.30.69 · 2026-12-31 · Codex
- Remove the supplied logo’s outer white canvas while preserving white artwork details; provide light and dark transparent variants.
- Use the matching logo in the app header and replace PWA, Windows and Android icons and splash artwork.
- Cache ncs-v164.

### v11.30.65 · 2026-12-26 · Codex
- Make the card editor modal and editing panels use an opaque theme surface.
- Ignore close events from a replaced dialog so the active editor stays open during refresh.
- Cache ncs-v160.

### v11.30.64 · 2026-12-26 · Claude
- Visiting card: front/back gallery, click to open editor dialog.
- Cache ncs-v159.

### v11.30.63 · 2026-12-26 · Codex
**Visiting Card Studio UI/UX integration.**
- Arrange the preview beside Design, Details and Style tabs, with the editor controls grouped in the side panel.
- Add eight NCS recolored presets and frame, geometric, top-band and wave decorations.
- Add optional two-sided A4 sheets with ten cards per side; keep editable design-file export as the primary action.
- Bump to 11.30.63 (versionCode 113063), cache ncs-v158.

### v11.30.62 · 2026-12-26 · Claude
**Additional card presets and print layout.**
- Add eight card designs, four decoration types and A4 sheet printing.

### v11.30.61 · 2026-12-26 · Claude
**Visiting Card Studio UI/UX.**
- Keep the live card preview beside focused Design, Details and Style panels.

### v11.30.60 · 2026-12-26 · Codex
**Visiting Card Studio v4 update.**
- Expand the presets from eight to sixteen, using the NCS navy and teal palette.
- Add layout, decoration, corner radius and typeface controls, plus draggable custom text lines on the front or back.
- Keep app-data saving and editable `.ncs-card.json` import/export.
- Bump to 11.30.60 (versionCode 113060), cache ncs-v157.

### v11.30.58 · 2026-12-26 · Codex
**Cash purchase rules.**
- Restrict new purchases to Cash in the Accounts form, POS checkout and custom purchase invoices so each new purchase decreases cash.
- Preserve existing transaction and invoice payment records; editing an older purchase does not rewrite its payment method.
- Separate wallet-transfer rows from ordinary sales and purchases in Accounts.
- Bump to 11.30.58 (versionCode 113058), cache ncs-v155.

### v11.30.54 · 2026-12-25 · Codex
**Right-aligned invoice header.**
- Reserve a right-side contact column for proprietor, mobile and email details in the A4 invoice layout.
- Place the proprietor line at the right margin in generated A4 PDF invoices.
- Bump to 11.30.54 (versionCode 113054), cache ncs-v151.

### v11.30.53 · 2026-12-25 · Codex
**High definition background audio.**
- Remove the unrelated local Media Player card from More.
- Keep background video in the page and render its audio through a native DirectShow helper, using the selected video file and existing volume control.
- Mute the helper while other apps are playing audio; exclude the helper's own session from the external audio monitor.
- Package the helper with the Windows app and build it in the Windows workflow.
- Bump to 11.30.53 (versionCode 113053), cache ncs-v150.

### v11.30.52 · 2026-12-25 · Codex
**Restore embedded media playback.**
- Restore the local video and audio section in More and remove the separate NCS Player header shortcut.
- Accept MKV containers in the audio queue, including AC3 files, and serve audio-mode MKV files as Matroska audio.
- Bump to 11.30.52 (versionCode 113052), cache ncs-v149.

### v11.30.51 · 2026-12-22 · Codex
**PDF challan ZIP export.**
- Export each selected challan as an A4 PDF instead of HTML. Long bills span multiple pages.
- Render pages locally with Bengali font support. PDFs contain rendered pages and their text is not selectable.
- Show generation progress and retain automatic ZIP downloads.
- Bumped to 11.30.51 (versionCode 113051), cache ncs-v148.

### v11.30.50 · 2026-12-18 · Codex
**Repair challan view and ZIP downloads.**
- Use the public POS receipt and invoice renderer, and return to the workspace after closing View.
- Save ZIPs automatically to Downloads on Windows and Android. Android requires a new APK for the native download integration.
- Export matching challans when none are selected.
- Bumped to 11.30.50 (versionCode 113050), cache ncs-v147.

### v11.30.49 · 2026-12-18 · Codex
**Challan deletion review.**
- Added deletion requests with required reasons to the invoice workspace.
- Admins approve or reject requests in the Review Queue. Approval removes the challan from view and voids the linked accounts entry.
- Bumped version to `11.30.49` (`versionCode 113049`) and cache to `ncs-v146`.

### v11.30.48 · 2026-12-17 · Codex
**Separate NCS Player source and build from NCS Accounts.**
- Moved the standalone WPF player project to `C:\Users\User\Desktop\04 - SOFTWARE & INSTALLERS\NCS Player`.
- Accounts no longer builds or packages the player. It looks for `NCSPlayer.exe` in a sibling `NCS Player` folder next to the installed Accounts executable; developers can override this with `NCS_PLAYER_EXE`.
- The player project must publish its executable into the separate project's `publish` directory for local development. Its independent installer/distribution is the next phase.
- Bumped Accounts to `11.30.48` (`versionCode 113048`) and PWA cache `ncs-v145`.

### v11.30.45 · 2026-12-17 · Codex
**Move media playback into the standalone NCS Player app.**
- Replaced the separate Accounts video/audio icons with one Video icon that launches a native Windows NCS Player process.
- Added one file picker and drag/drop flow; DirectShow detects whether the selected file has a video stream and renders either video or audio playback without mode tabs.
- The native player uses installed DirectShow filters such as compatible K-Lite/LAV filters and is included in the Windows installer with a Start menu shortcut.
- Bumped app version to `11.30.45` (`versionCode 113045`) and PWA cache to `ncs-v145`.

### v11.30.44 · 2026-12-17 · Codex
**Refine player glass styling, window handling and audio imports.**
- Increased translucency and blur for player surfaces, enabled Windows Acrylic material, and made the frameless header draggable with explicit resize frame support.
- Added standalone Matroska, AC-3, E-AC-3, DTS and TrueHD audio extensions to the Audio Player picker and approved media protocol.
- Codec decoding remains dependent on Electron/Chromium or Windows codec support. K-Lite's DirectShow filters are not automatically used by Electron's built-in Chromium media element.
- Bumped app version to `11.30.44` (`versionCode 113044`) and PWA cache to `ncs-v141`.

### v11.30.43 · 2026-12-17 · Codex
**Separate video and audio playback windows.**
- Added independent Video Player and Audio Player header icons and windows, each locked to its media type with its own controls and playlist.
- Kept external-audio monitoring scoped to muting the home background video; it does not mute or change the volume in either player.
- Bumped app version to `11.30.43` (`versionCode 113043`) and PWA cache to `ncs-v140`.

### v11.30.42 · 2026-12-17 · Codex
**Move media playback into a Glass desktop player window.**
- Replaced the More-tab media card with a header icon that opens a dedicated borderless Windows player window using the existing Electron media playback engine.
- Added NCS Glass Dark/Light themes, a follow-app-theme mode, drag/drop file import, playlist reordering, seek/playback/volume/speed/repeat/shuffle controls, keyboard shortcuts, and explicit window controls.
- Playback controls fade away after 3.2 seconds of inactivity while playing; pointer movement restores them. F/F11 toggles fullscreen and Escape exits it.
- Added a bundled Windows Core Audio session monitor. The main app background video mutes while another process or the player window has active playback and restores the user's setting when playback ends.
- Bumped app version to `11.30.42` (`versionCode 113042`) and PWA cache to `ncs-v139`.

### v11.30.41 · 2026-12-17 · Codex
**Create an invoice workspace for searching, editing and batch export.**
- Renamed the quick action from “New invoice” to “Invoice”; it opens one workspace for creating invoices and finding saved invoices by date, customer, invoice number or phone.
- Added saved invoice viewing and editing, linked party updates, inventory movement deltas for edited item quantities, and per-invoice edit history.
- Earlier-date edits leave the linked cash/due entry unchanged by default. An explicit cash-flow adjustment option can update the linked entry; closed days must be reopened before applying it.
- Added selection-based ZIP export of printable HTML invoice files, with date and customer filters and paged history.
- Bumped app version to `11.30.41` (`versionCode 113041`) and PWA cache to `ncs-v138`.

### v11.30.40 · 2026-12-16 · Codex
**Add a Windows EXE local media player.**
- Added a dedicated, unblurred Media Player card in More; it is rendered only in Electron on Windows.
- Added separate video and audio queues with native playback/seek controls and queue persistence on this device.
- Added picker-approved audio streaming alongside local video; the player volume slider changes only its video/audio element, never system volume or background-video audio.
- Bumped app version to `11.30.40` (`versionCode 113040`) and PWA cache to `ncs-v137`.

### v11.30.39 · 2026-12-16 · Codex
**Repair challan preview, DOCX, and Excel layouts.**
- Reset the preview to the top on every open and constrain the invoice table and cells to the page width.
- Rebuilt DOCX with a fixed six-column A4 table, readable type sizes, a styled repeating heading, and clearer totals.
- Rebuilt XLSX with useful column widths, branded headings, styled totals, frozen headings, print setup, and editable formulas.
- Bumped app version to `11.30.39` (`versionCode 113039`) and PWA cache to `ncs-v136`.

### v11.30.38 · 2026-12-16 · Codex
**Save Windows challan PDFs directly to Downloads.**
- Added a guarded Electron PDF export that renders the A4 invoice and writes it directly to the user's Downloads folder.
- Existing files are preserved; duplicate names receive an incrementing suffix. The separate Print A4 action still opens printer settings.
- Bumped app version to `11.30.38` (`versionCode 113038`) and PWA cache to `ncs-v135`.

### v11.30.37 · 2026-12-16 · Codex
**Add a dedicated A4 preview before printing.**
- Added an in-app print preview with the actual invoice page and Back / Print actions before opening the Windows printer dialog.
- Routed PDF export through the same preview; the print dialog can then send to a printer or Save as PDF.
- Bumped app version to `11.30.37` (`versionCode 113037`) and PWA cache to `ncs-v134`.

### v11.30.36 · 2026-12-16 · Codex
**Polish challan exports and keep numeric entry focused.**
- Constrained A4 invoice columns to the page, refined preview scroll behavior, and established a Bengali-first print type hierarchy using bundled SolaimanLipi.
- Added PDF export via print dialog, editable DOCX, and formula-enabled XLSX from both challan creation and receipt viewing.
- Replaced the challan editor's full rerender-on-input with targeted line/total updates so quantity, unit price, discount, and cash-received entries retain focus while typing.
- Bumped app version to `11.30.36` (`versionCode 113036`) and PWA cache to `ncs-v133`.

### v11.30.35 · 2026-12-16 · Codex
**Polish challan preview and add PDF/DOCX/Excel exports.**
- Constrained A4 invoice columns to the page, improved preview scroll behavior, and set a stronger Bengali-first print type hierarchy using bundled SolaimanLipi.
- Added PDF export via the print dialog, a structured editable DOCX, and an editable XLSX with formulas for line amounts and totals.
- Added export actions during challan creation and in the saved receipt viewer.
- Bumped app version to `11.30.35` (`versionCode 113035`) and PWA cache to `ncs-v132`.

### v11.30.34 · 2026-12-16 · Codex
**Add device-local display settings and Windows font controls.**
- Replaced the direct language toggle with a More-tab Display & Language panel for language, font size, and theme.
- Removed the theme picker from the header and placed it in the combined panel.
- Windows EXE lists installed fonts from the Windows font registry and supports local custom font uploads up to 2 MB; this section is hidden outside Electron.
- Display preferences are saved in device-local storage and excluded from cloud sync.
- Bumped app version to `11.30.34` (`versionCode 113034`) and PWA cache to `ncs-v131`.

### v11.30.33 · 2026-12-16 · Codex
**Record creator social-display and AI tool preferences.**
- Updated the local brand kit: social handles remain reference metadata, while public social links show platform names only.
- Set Codex as the primary AI assistant and Antigravity as a frequently used tool in the kit, app, and README.
- Updated the About panel privacy description to reflect local storage and optional configured Google Sheets sync.
- Bumped app version to `11.30.33` (`versionCode 113033`) and PWA cache to `ncs-v130`.

### v11.30.32 · 2026-12-16 · Codex
**Align creator branding with the supplied NasirPintu brand kit.**
- Updated the About panel bio, tagline, accessible portrait description, and confirmed Instagram/Facebook profile links.
- Updated README creator links and removed fixed AI credits and unsupported blanket privacy/serverless claims.
- Preserved the accounting product's existing shop identity and emerald accounting palette.
- Bumped app version to `11.30.32` (`versionCode 113032`) and PWA cache to `ncs-v129`.

### v11.30.31 · 2026-12-15 · Codex
**Hide the desktop background sound control on Android.**
- Made the hidden-state CSS rule global so mobile `.top .ic` display styling cannot override the button's hidden attribute.
- Platform logic continues to enable the control only for an active Electron desktop background video.
- Bumped app version to `11.30.31` (`versionCode 113031`) and PWA cache to `ncs-v128`.
- Build and version consistency checks completed; tests and Android visual acceptance remain pending.

### v11.30.30 · 2026-12-15 · Codex
**Match navigation tabs to the glass cards.**
- Glass Dark and Glass Light navigation tabs now share the card and section surface tokens for background, blur, border, and shadow.
- Removed the separate hard-coded and transparent tab surface overrides.
- Bumped app version to `11.30.30` (`versionCode 113030`) and PWA cache to `ncs-v127`.
- Source build and version consistency checks completed; automated tests and visual acceptance remain pending.

### v11.30.29 · 2026-12-15 · Codex
**Fix Android update recovery, desktop updater feedback and platform sound control.**
- The background-video speaker control now requires Electron desktop and is suppressed on Android.
- Android live-bundle download failures offer the matching full APK as a fallback; Android still requires the user to approve the APK installation.
- Version History shows a clear error if the desktop updater bridge is missing or does not respond, with a link to the latest release.
- Bumped app version to `11.30.29` (`versionCode 113029`) and PWA cache to `ncs-v126`.

### v11.30.28 · 2026-12-15 · Codex
**Adjust background video volume with the mouse wheel.**
- Scrolling over the speaker control changes the background video element volume by 5% per wheel step and prevents the page from scrolling while adjusting.
- The icon and accessible label reflect muted, low and high volume states; this never changes system volume or the app sound-effects preference.
- Bumped app version to `11.30.28` (`versionCode 113028`) and PWA cache to `ncs-v125`.

### v11.30.27 · 2026-12-15 · Codex
**Harden the Version History update flow.**
- Added platform-specific update status and a retry button to the Version History dialog; clicking its More card starts a forced check.
- Android checks and downloads the latest live bundle, Windows uses the Electron installer updater, and browser/PWA installs check the service worker; each keeps the platform's user-controlled apply/restart step.
- Repeated Android checks can show the restart action again when an update is already downloaded.
- Bumped app version to `11.30.27` (`versionCode 113027`) and PWA cache to `ncs-v124`.

### v11.30.26 · 2026-12-15 · Codex
**Make Version History trigger an update check.**
- Clicking the Version History card now opens the history and immediately forces a platform update check.
- Android downloads the latest live bundle and asks before restarting; Windows checks and downloads via Electron's updater and prompts before install; browser/PWA installs check for a waiting service-worker build and offer refresh.
- Added update status and a retry button to the version history dialog.
- Bumped app version to `11.30.26` (`versionCode 113026`) and PWA cache to `ncs-v123`.

### v11.30.25 · 2026-12-15 · Codex
**Add an audio toggle for desktop background videos.**
- Background video audio is muted on startup and can be enabled or muted from a speaker button in the header.
- The control appears only while an Electron desktop background video is active; it does not change the separate app sound-effects preference.
- Audio remains enabled only for the current playback session and resets when the video background is turned off.
- Bumped app version to `11.30.25` (`versionCode 113025`) and PWA cache to `ncs-v122`.
- Audio output depends on the selected video's audio track and the codecs supported by the installed media stack.

### v11.30.24 · 2026-12-15 · Codex
**Require version bumps and Git commands after every change.**
- Added a permanent handover rule requiring a patch version bump after every fix, change, update or upgrade, including documentation-only work.
- Required every completed-work response to give the exact Git add, commit and push commands.
- Bumped app version to `11.30.24` (`versionCode 113024`) and PWA cache to `ncs-v121`.

### v11.30.30 · 2026-12-15 · Codex
- **Symptom:** The navigation tab surface looked more opaque and visually different from the glass cards and sections.
- **Cause:** Glass themes gave `.tabs` a separate hard-coded background, blur, border, and shadow, while another generated bundle override cleared its surface entirely.
- **Fix:** Apply the shared `--gcard`, `--gblu`, `--gbrd`, and `--sh` tokens to tabs in both glass themes and remove the conflicting tab-only surface rules.

### v11.30.23 · 2026-12-15 · Codex
- **Symptom:** The navigation tab surface looked more opaque and visually different from the glass cards and sections.
- **Cause:** Glass themes gave `.tabs` a separate hard-coded background, blur, border, and shadow, while another generated bundle override cleared its surface entirely.
- **Fix:** Apply the shared `--gcard`, `--gblu`, `--gbrd`, and `--sh` tokens to tabs in both glass themes and remove the conflicting tab-only surface rules.

### v11.30.23 · 2026-12-15 · Codex
**Match Overview date-filter icons to the navigation line icons.**
- Replaced the emoji period icons with consistent outline SVGs using the same stroke weight and rounded line style as the navigation tabs.
- Kept the existing period labels, filter behavior and responsive layout.
- Bumped app version to `11.30.23` (`versionCode 113023`) and PWA cache to `ncs-v120`.
- Build, version consistency and whitespace checks completed; tests, visual acceptance and GitHub Actions release verification remain pending.

### v11.30.22 · 2026-12-15 · Codex
**Keep header menus above page cards and polish the navigation rail.**
- Raised the header layer above page content, including the video-background theme, while preserving higher layers for dialogs and the lock screen. This fixes both the role selector and prayer schedule card being obscured by dashboard cards.
- Desktop tab navigation stays compact on hover and keyboard focus rather than expanding over dashboard cards. Native hover titles, accessible names, visible focus and selected-page styling remain.
- Added frosted translucent surfaces to the tabs in Glass Dark and Glass Light.
- Bumped app version to `11.30.22` (`versionCode 113022`) and PWA cache to `ncs-v119`.
- Build, version consistency and whitespace checks completed; tests, visual acceptance and GitHub Actions release verification remain pending.

### v11.30.21 · 2026-12-15 · Codex
**Repair mobile header overflow, desktop keyboard navigation and POS phone flow.**
- Dashboard period filters wrap into a four-column grid on narrow screens; touch devices open the full prayer schedule dialog without retaining the hover preview over dashboard controls.
- Desktop navigation labels expand on keyboard focus. Tabs expose accessible names, current-page state and a visible focus ring.
- Mobile POS starts with a compact cart summary. Staff can open or hide cart lines through an explicit review control; the existing single Charge action remains available.
- Bumped app version to `11.30.21` (`versionCode 113021`) and PWA cache to `ncs-v118`.
- Build and version consistency checks completed; tests, runtime acceptance and GitHub Actions release verification remain pending.

### v11.30.20 · 2026-12-15 · Codex
**Restore recovery, Admin stock overrides and Accounts scope labels.**
- Restore validates known collections, previews incoming/current counts, preserves this device’s staff accounts and local session/preferences, and writes a verified pre-restore snapshot before changing state. Restore awaits persistence and leaves the recovery copy downloadable from Settings.
- POS rechecks tracked product stock before checkout and immediately before saving. Admin may approve a shortage with a required reason; approval details are stored on the bill and in the audit log.
- Accounts labels the selected-day headline figures separately from the visible table date scope and row count; accounting calculations are unchanged.
- Bumped app version to `11.30.20` (`versionCode 113020`) and PWA cache to `ncs-v117`.
- `npm run build`, `npm run check:versions`, and `git diff --check` completed. No test suite or local native build run. Runtime acceptance and GitHub Actions release verification remain pending.

### v11.30.19 · 2026-12-14 · Codex
**Require PIN for header account switching.**
- Header role choices now require the PIN of an active account in the selected role; successful switches replace the active identity and record an audit entry.
- Failed PIN attempts use the existing lockout. The invalid Manager-to-Admin mapping was removed and the actual Stock manager role is available in the menu.
- Bumped app version to `11.30.19` (`versionCode 113019`) and PWA cache to `ncs-v116`.
- GitHub Actions is the authoritative Android/Windows build and release source; no local native build is claimed. Tests not run in this workspace.

### v11.30.18 · 2026-12-14 · Codex
**Make Android live-update failures diagnosable.**
- GitHub update metadata requests now explicitly request text, set timeouts, parse the response safely, and report HTTP errors.
- The Android update result distinguishes release-metadata, updater-state, and bundle-download failures and shows the sanitized error detail.
- Confirmed the public latest release is `v11.30.17` and its `update.json` endpoint responds successfully from the build environment; this does not confirm connectivity from the user's device.
- Bumped app version to `11.30.18` (`versionCode 113018`) and PWA cache to `ncs-v115`.
- Build output regenerated; tests not run.

### v11.30.17 · 2026-12-14 · Codex
**Fix Windows Google sign-in without bundling the Desktop client secret.**
- The Windows app now sends its one-time authorization code, PKCE verifier, loopback redirect, and Desktop client ID to Apps Script.
- Apps Script exchanges the code using `GOOGLE_DESKTOP_CLIENT_SECRET` in Script Properties, then validates the returned ID token using the existing allowed-client and allowed-email checks.
- Android continues using its native Google ID-token path.
- Add Script Properties `GOOGLE_DESKTOP_CLIENT_ID` and `GOOGLE_DESKTOP_CLIENT_SECRET`, update the Apps Script code from `Code.example.gs`, and deploy a new Web App version before testing the Windows release.
- Bumped app version to `11.30.17` (`versionCode 113017`) and service worker cache to `ncs-v114`.
- Build output regenerated; tests not run.

### v11.30.16 · 2026-12-14 · Codex
**Branded staff ID and PIN sign-in experience.**
- Replaced the plain lock dialog with a responsive branded login and first-run admin setup screen inspired by the supplied reference.
- Added persistent `STAFF-###` IDs, shows each ID and role at sign-in, and displays the generated ID when an admin adds staff.
- Added PIN visibility and a visible recovery-code route; staff account creation stays admin controlled.
- Kept Google sync sign-in on the login screen with clear copy that staff access still requires a PIN. Apple sign-in remains disabled; no Apple button is shown.
- Hid the Sheets Web App URL from Settings, and surfaced Google token exchange error details for diagnosis.
- Bumped app version to `11.30.16` (`versionCode 113016`) and PWA cache to `ncs-v113`.
- Generated web and native assets; tests not run.

### v11.30.15 · 2026-12-14 · Codex
**Replace the bundled shared sync key with Google sign-in sessions.**
- Added Google Credential Manager sign-in for Android and system-browser PKCE sign-in for Windows Electron.
- Added Apps Script template support for verified Google ID tokens and expiring sessions; app sync requests now send sessions.
- Removed the client API key controls and stopped bundling sync keys. OAuth credentials are IDs only; Apps Script URL remains a setup value.
- Deployment is pending: update the bound Apps Script project and deploy its new version before releasing this app build.
- Build output regenerated; tests not run.

### v11.30.13 · 2026-12-14 · Codex
**Rebuild the Android APK with the sync authentication fix.**
- Bumped the Android version so devices can install a fresh APK containing the v11.30.12 Google Sheets token fix.
- Bumped the service worker cache to `ncs-v110` and regenerated native web assets.
- Build output regenerated; tests not run.

### v11.30.0 · 2026-12-10 · Codex
**Staff password onboarding and device PIN sign-in.**
- Added first sign-in with email/password or Google, mandatory temporary-password replacement, and a 4–6 digit per-device PIN for later unlocks.
- Added More → Staff & Roles account creation for cashier, stock manager, and accountant accounts. The Edge Function creates Auth and profile records using its server-side service key and returns a one-time temporary password.
- Added encrypted native session storage using Windows protected storage and Android Keystore; web/PWA uses browser storage.
- Build output regenerated; tests not run.

### v11.30.1 · 2026-12-10 · Codex
**Make first-time device PIN setup clear.**
- If a saved account has no PIN on this device, the lock screen now says so and offers an explicit setup action.
- Setting the PIN requires a password or Google sign-in first. PINs remain per-device; admins do not set a user's device PIN remotely.
- Build output regenerated; tests not run.

### v11.30.2 · 2026-12-10 · Codex
**Allow existing accounts to set a device PIN before the schema migration.**
- The profile request retries without `needs_password_change` when PostgREST returns HTTP 400, allowing existing accounts to sign in while the optional login migration is pending.
- New staff creation and forced temporary-password changes still require the one-time login migration and function deployment.
- Build output regenerated; tests not run.

### v11.30.3 · 2026-12-10 · Codex
**Verify device PIN saves and detect disabled Google login.**
- PIN save now confirms that native protected storage or browser storage returns the saved value; the screen shows progress and the actual storage error if it fails.
- Build output regenerated; tests not run.

### v11.30.11 · 2026-12-13 · Codex
**Add Android update controls.**
- Added **Check for Updates** in More for Android builds; it checks/downloads live bundles and reports whether the app is current, an update is downloaded, or the check failed.
- Added **Download Android APK** to open the latest GitHub release for full APK installation. APK replacement is handled by Android, while live bundles retain the existing **Restart now** prompt.
- Bumped Android package version to 11.30.11 (`versionCode 113011`) and service worker cache to `ncs-v108`.

### v11.30.10 · 2026-12-13 · Codex
**Restore local user and PIN login.**
- Set `AUTH_MODE` to `legacy` so startup uses the existing local staff account selector and PIN flow.
- Legacy Apps Script sync remains configured through `API_URL` and `API_TOKEN`.
- Bumped the service worker cache to `ncs-v107` so web clients receive the login change.
- Windows x64 installer built successfully as `NCS-Accounts-Setup-11.30.10.exe`.

### v11.30.9 · 2026-12-11 · Codex
**Use a dedicated ICO for the running Windows app icon.**
- The executable already carried the NCS icon, but BrowserWindow used a PNG. Windows guidance recommends ICO resources for the live window/taskbar icon.
- Added the ICO to prepared app resources and configured the window, executable, installer and uninstaller to use it.
- Build output regenerated; verified Windows executable and resource icon.

### v11.30.8 · 2026-12-11 · Codex
**Embed the NCS icon in Windows executables.**
- Windows executable resource editing had been disabled in the build command, which skipped writing the app icon and metadata into `NCS Accounts.exe`.
- Set `signExecutable: false` in the Windows builder config. Resource editing stays enabled, so the NCS icon is applied while code signing remains skipped.
- Build output regenerated; verified the executable icon resource.

### v11.30.7 · 2026-12-11 · Codex
- Removed device PIN creation from Settings and the auth API. Accounts that already have a device PIN can still unlock with it; accounts without one use their account password.
- Build output regenerated; tests not run.

### v11.30.6 · 2026-12-11 · Codex
**Make it obvious that PIN setup can be skipped after login.**
- The post-login screen now states "You are signed in" and marks the device PIN as optional. Its primary action is **Continue without PIN**; PIN setup remains available immediately or later in Settings.
- Build output regenerated; tests not run.

### v11.30.5 · 2026-12-10 · Codex
**Map the admin login shortcut to the configured admin email.**
- Added the email to the local ignored `config.js`; the value is not committed.
- Build output regenerated; tests not run.

### v11.30.4 · 2026-12-10 · Codex
**Make PIN setup complete cleanly and add PIN changes in Settings.**
- After successful login, staff can choose **Set PIN now** or continue without one and set it later in More → System Settings.
- A PIN that was saved successfully now gets a dedicated confirmation screen if the main app throws while opening; the screen offers Continue and reports the app-opening error.
- Added a signed-in System Settings action to set or change the current device PIN. The PIN remains device-specific and is stored as a salted verifier.
- Build output regenerated; tests not run.

### v11.27.4 · 2026-12-09 · Codex
**POST-only sync credentials and hardened Electron file access.**
- Removed GET credential fallbacks and moved the legacy delta pull credentials into the POST body.
- App resource serving now checks resolved real paths and rejects traversal and symlink escapes.
- Local video streaming and folder refresh are restricted to persisted native-picker grants.
- Bumped app/package version to 11.27.4 and service-worker cache to ncs-v93. Build output regenerated; tests not run.

### A-06/A-07 follow-up · 2026-12-09 · Codex
**Production-backed sync merge tests and current documentation.**
- Extracted the production state merge into `src/js/00-sync-merge.js`; browser sync and Node regression tests now call the same implementation.
- Added regression coverage for day reopening, dated wallet revisions, manual wallet revisions, and independent concurrent entries.
- Updated setup QA instructions and marked the v10.0 application guide as historical. Legacy server conflict decision tests remain reference-model tests, not Apps Script integration tests.
- `npm test`: 110 passed, 0 failed. No app version bump; this is test and documentation maintenance after v11.27.4.

### v11.27.3 · 2026-12-09 · Codex
**Fail-closed local save acknowledgement and conflict-safe day/wallet merges.**
- Save acknowledgement now depends on either a successful localStorage write or a completed IndexedDB fallback transaction. If neither store confirms the write, the app shows a persistent warning that changes are only in memory.
- Modified day rows, dated wallet openings, and individual manual wallet balances receive monotonic revisions. Equal-epoch sync chooses the latest revision and uses a stable tie-break for equal revisions.
- Reopening a day stores `closed: null`, so a stale closed marker cannot override the versioned reopen on another device.
- Bumped app/package version to 11.27.3 and service-worker cache to ncs-v92. Build output was regenerated; tests were not run.

### v11.21.0 · 2026-11-20 20:55 · Antigravity
**Unified Vector Header App Icon Across All Platforms & Green Removal.**
- **Vector Header Monitor Icon:** Generated high-resolution icons using the exact vector geometry of the header monitor logo (`top-brand-svg`), featuring the crisp dark slate monitor outline (`#0F172A`), soft mint interior (`#EEF8F5`), white ID card (`#FFFFFF`), avatar silhouette, and dual analytics bars (`#0F766E` and `#10B981`).
- **Eliminated Legacy #2F5D3A Forest Green:** Replaced all solid green icon backgrounds and splash screens with clean, modern `#FFFFFF` backgrounds.
- **Full Platform Coverage:**
  - Web PWA: `icon-192.png`, `icon-512.png`, and `manifest.webmanifest` (`background_color: #FFFFFF`, `theme_color: #0F766E`).
  - Windows: `build/icon.png` (512x512).
  - Android: `ic_launcher.png`, `ic_launcher_round.png`, and `ic_launcher_foreground.png` across all 5 screen densities (`mipmap-mdpi` through `mipmap-xxxhdpi`).
  - Android Splash: 11 portrait and landscape `splash.png` files across all drawable folders.
  - Native scripts & bridge: `scripts/android-setup.js` and `native/bridge.js` purged of `#2F5D3A`.
- Added `scripts/generate-icons.ps1` for reproducible vector icon generation.
- Bumped version to 11.21.0 (`versionCode 112100`), cache `ncs-v89`. Verified compilation via `npm run prepare-www` (97/97 tests pass); mirrored per Rule 39.

### v11.20.0 · 2026-11-20 20:45 · Antigravity
**Phase 4 Documentation Alignment, Zero-Trust Architecture & Storage Security (SEC-05, DOC-01).**
- **1-Tap Credential Wipe:** Added `[🗑 Clear Credentials]` button to both System Settings (`03-accounts.js`) and Diagnostics modal (`05-shell.js`), enabling users on shared PCs to immediately purge cached `ncs_sync_url` and `ncs_sync_key` from `localStorage` and reset memory sync state to `off`.
- **Storage Security Boundary Documented (SEC-05):** Formally documented client trust boundary in `SETUP.md` and `HANDOVER.md` Rule 42. `localStorage` and `IndexedDB` rely on OS-level isolation (Android screen locks, Windows user account sandboxes); sensitive backups utilize AES-GCM-256 with PBKDF2 (100k rounds).
- **SETUP.md Complete Overhaul:** Replaced misleading statements about automated repo encryption with full zero-trust documentation, in-app sync setup, zero-downtime dual-key rotation steps, and CI build pipeline instructions.
- **HANDOVER.md Reconciliation:** Added Rules 40 (Zero-Trust Sync Protocol & Secrets Boundary), 41 (Automated QA Test Gate & Financial Arithmetic Invariants), and 42 (Storage Security & Client Trust Boundary).
- Bumped version to 11.20.0 (`versionCode 112000`), cache `ncs-v88`. Verified compilation via `npm run prepare-www` (97 unit tests passing) and AST syntax validator; mirrored per Rule 39.

### v11.19.0 · 2026-11-20 18:35 · Antigravity
**Phase 3 QA: Automated Financial & Sync Test Suite (QA-01).**
- **Automated Test Suite (97 tests):** Created comprehensive test suite under `tests/` using Node's native test runner (`node --test tests/*.test.js`):
  - `tests/accounting.test.js`: 27 tests covering `calc()`, `cashBook()`, `cash()` across all transaction types (Sale, Purchase, Adjustment, Void, Ledger, Mobile Banking, Due), rounding (`r2`), sort order, and cash difference (`df`).
  - `tests/wallet.test.js`: 26 tests verifying MFS vs Recharge SIM isolation, `WLTC` category-to-wallet mapping integrity, and `isWalletTransfer()` classification.
  - `tests/ledger.test.js`: 26 tests verifying customer net balance (`lBal()`), void transaction exclusion, sub-account resolution (`lSubAccounts()`), and parent-group aggregate balance (`lCombinedBal()`).
  - `tests/sync-conflict.test.js`: 18 tests verifying server `isConflict()` guard, monotonic `nextRev` progression, client `pullDecision()` action routing, conflict retry budget, and `applyRemote` local key preservation.
- **Build Gating:** Updated `package.json` `prepare-www` script to run tests before compilation; updated `.github/workflows/build.yml` to enforce `npm test` before any build artifact is generated.
- Bumped version to 11.19.0 (`versionCode 111900`), cache `ncs-v87`. Verified 97/97 tests pass; mirrored per Rule 39.

### v11.18.0 · 2026-11-20 17:15 · Antigravity
**Sync Reliability Hotfix: Multi-Content-Type POST & Graceful GET Fallback.**
- **Robust Fetch Protocol:** All sync requests (`getRemote`, `push`, `importPos`, `importCatalog`, and test connection ping) updated to try `Content-Type: application/json` with `redirect: 'follow'` first, followed by `text/plain`, and falling back to GET where payload size allows.
- **GAS Redirect Resolution:** Added `redirect: 'follow'` to resolve silent 302 redirect failures in Google Apps Script published web apps.
- **Secret Extraction from Git:** Added `Code.gs` to `.gitignore`, created safe template `Code.example.gs`, and untracked live backend file from the repository.
- Bumped version to 11.18.0 (`versionCode 111800`), cache `ncs-v86`. Verified compilation via `npm run prepare-www`; mirrored per Rule 39.

### v11.17.0 · 2026-11-20 17:00 · Antigravity
**Phase 2 Build Toolchain, Electron & CI/CD Defense (Manus.im Audit Remediation).**
- **Electron Upgrade & Vulnerability Elimination:** Upgraded `electron` from 44.9.0 to 44.11.5, remediating high-severity advisory GHSA-jr5w-w6x2-84p9. Full `npm audit fix` executed, clearing locked vulnerabilities across `fast-uri`, `glob`, `rimraf`, and `uuid`. Production dependencies audit confirmed 0 vulnerabilities.
- **Blocking APK Signature Verification Gate:** Removed `continue-on-error: true` from the `Check APK signature` (`apksigner`) step in `.github/workflows/build.yml`. Cryptographic signing validation is now a mandatory blocking release gate, preventing unsigned or corrupt APK releases.
- **Least-Privilege CI Security:** Scoped default workflow permissions to `permissions: contents: read`, restricting `contents: write` exclusively to the final `release` publishing job.
- Bumped version to 11.17.0 (`versionCode 111700`), cache `ncs-v85`. Verified compilation via `npm run prepare-www` and AST syntax validator; mirrored per Rule 39.

### v11.16.0 · 2026-11-20 13:00 · Antigravity
**Phase 1 Security & Sync Hardening (Manus.im Audit Remediation).**
- **Zero-Trust Sync Credentials:** Priority given to device-local credentials (`localStorage.getItem('ncs_sync_url')` and `'ncs_sync_key'`), decoupling live sync secrets from repository code. Added `config.example.js` template and added `config.js` to `.gitignore`.
- **In-App Cloud Backend Settings & 1-Tap Test:** Enhanced Settings modal with direct prefilling of active sync URL and key, plus a 1-tap `[⚡ Test Connection]` button that executes an active ping check against Google Apps Script returning server revision and auth status.
- **Dual-Key Backend Architecture:** Updated `Code.gs` with `VALID_KEYS` array, enabling seamless zero-downtime key rotation without stranding active mobile/PC clients.
- **Server Monotonic Revisions:** `Code.gs` assigns `cur.rev + 1` atomically under `LockService`, eliminating client-side revision spoofing.
- **Anti-Clobbering Protection:** Ordinary sync writes fail safe on revision conflict; removed routine `force` clobbering. Disaster recovery requires explicit Admin PIN confirmation and triggers an automatic immutable rollback snapshot sheet (`Snapshot_PreRecovery_<datetime>`) before replacing state.
- **Formula Injection Sanitization:** Implemented `escFormula_` in `Code.gs`, escaping leading `=`, `+`, `-`, `@`, `\t`, `\r` on human-readable cells before writing to `Entries` and `Log` sheets.
- **Full POST Protocol:** Converted `getRemote()` (pull), `importPos()` (inbox), and `importCatalog()` to HTTP POST with request body, eliminating secret tokens from GET URL query strings.
- Bumped version to 11.16.0 (`versionCode 111600`), cache `ncs-v84`. Verified compilation via `npm run prepare-www` and AST syntax validator; mirrored per Rule 39.

### v11.15.0 · 2026-11-05 16:35 · Codex
**Clean date labels, lighter header details and a simpler theme icon.**
- Removed the weekday and weather pill surfaces; English dates now use ordinal full-month format.
- The date card shows Gregorian, Bengali and Hijri values without calendar-name labels and adds breathing room below the larger clock.
- Spaced Bismillah from the greeting, softened prayer-status weight, and made the theme icon consistent and simple across modes.
- Bumped the service worker cache to ncs-v83.
- Verification: `npm run prepare-www` completed; `node --check` passed for both modified JavaScript modules; `git diff --check` passed with Windows CRLF notices only.

### v11.14.0 · 2026-11-05 16:20 · Codex
**Centered mobile header content and balanced desktop date card.**
- Centered the Bismillah, clock, weekday, date and weather under the unchanged shop title on mobile; prayer, theme, refresh and sync controls remain in place.
- Desktop date card now shows a larger clock above the three calendar dates in aligned columns.
- Bumped the service worker cache to ncs-v82.
- Verification: `npm run prepare-www` completed; `node --check` passed for both modified JavaScript modules; `git diff --check` passed with Windows CRLF notices only.

### v11.13.0 · 2026-11-05 15:55 · Codex
**Landscape desktop date card with side-by-side calendar and daily activity.**
- Desktop and browser PWA show the clock and calendar dates in a compact horizontal strip, with the month on the left and selected-day activity on the right.
- Mobile PWA and Android keep the existing vertical date card layout.
- Bumped the service worker cache to ncs-v81.
- Verification: `npm run prepare-www` completed with the built-in syntax validator; `node --check` passed for both modified JavaScript modules; `git diff --check` passed with only Windows CRLF notices.

### v11.12.0 · 2026-11-05 15:40 · Codex
**One header date, on-screen mobile theme picker and Bangladesh 2026 holidays.**
- Header now shows one locale-appropriate date with its weekday (Gregorian in English, Bengali calendar in Bangla); the date card groups Gregorian, Bengali and Hijri dates with a digital clock.
- Fixed the shop title wrapping and tablet header collision; kept the role directly below the title.
- Moved the mobile theme picker to the page viewport so the blurred header cannot clip it in PWA or native apps.
- Calendar marks every Friday and each date/range in the supplied 2026 holiday list red. Explicit workdays are green unless the date is a listed holiday.
- Bumped the service worker cache to ncs-v80.
- Verification: `npm run prepare-www` completed with the built-in syntax validator; `node --check` passed for the modified JavaScript modules; `git diff --check` passed with only Windows CRLF notices.

### v11.11.0 · 2026-11-05 · Codex
**Unified date card, monthly calendar, persistent location, and two-line shop title.**
- Added a clickable date card with live clock and Gregorian, Bengali and Hijri dates; monthly calendar supports day summaries and opening a date in Accounts.
- Added explicit Workday and Government holiday markers to saved daily status.
- Saved prayer/weather location in app state and retained the prior local key as a fallback.
- Set shop title to two lines with role below it.
- Bumped the service worker cache to ncs-v79.
- Verification: build and syntax checks pending.

### v11.10.0 · 2026-11-05 · Codex
**Mobile header overlap and weather icon fixes.**
- Reorganized mobile header controls and date/weather details into compact rows; lowered theme picker below sticky header.
- Added distinct consistent weather SVGs for fog, drizzle, rain, snow and thunderstorms.
- Bumped service worker cache to ncs-v78.
- Verification: build and syntax checks pending.

### v11.9.0 · 2026-11-05 · Codex
**User-controlled update prompts for the PWA and Android live bundle.**
- PWA service worker waits until the user chooses Refresh before activating a downloaded version.
- Android live bundle update now offers Restart now after download without pre-activating it.
- Windows Electron continues to download updates automatically and prompts when installation is ready.
- Verification: build output and syntax validation pending.

### v11.8.0 · 2026-11-05 · Codex
**Acrylic glass refresh: softer ambient orbs, clearer surfaces and sharper contrast.**
- Refined Glass Light and Glass Dark with turquoise and periwinkle ambient fields inspired by the supplied acrylic reference.
- Tuned card, navigation, dialog and control surfaces for clearer separation and stronger text contrast while preserving workflows and layout.
- Bumped the app to v11.8.0 and the service worker cache to ncs-v77.
- Verification: build output and visual browser QA pending.

### v11.7.0 · 2026-11-05 · Claude Sonnet 4.6
**Glass theme system + header theme picker panel.**
- `themeBtn` now opens a 5-option dropdown panel (`#tppPanel` inside `.tpp-wrap`): Light, Dark, Glass Dark, Glass Light, Auto. Old 3-way cycle removed. Closes on pick, Escape, or outside click. `S.theme` stores value (LOCAL, never synced).
- Glass Dark / Glass Light: full-app frosted glass via CSS token overrides on `:root[data-theme]`. Single enterprise-grade backdrop blob (2 radial gradients, static). Glass surfaces: header, tabs/nav, cards, modals, prayer popover, role dropdown, sync pill, toast, picker panel. Solid always: inputs, buttons, transaction table rows.
- `applyTheme()` extended for 5 themes; `_THEMES` guard; `themeBtn[data-mode]` drives SVG icon for all 5 states.
- Files changed: `src/markup/app.html`, `src/js/03-accounts.js`, `src/styles/main.css`, `sw.js` (ncs-v75), `package.json` (v11.7.0).
- Remaining tasks: compact mobile header height, prayer popover z-index escape on mobile, roadmap features.

### v11.6.0 · 2026-11-02 00:30 · Antigravity
**Figma header redesign, authentic solid Mosque icon, role switcher and AM/PM typography split.**
- Replaced previous prayer icon with authentic solid silhouette Mosque vector SVG (viewBox 0 0 800 800) matching user reference, with dynamic theme coloring (`fill="currentColor"`).
- Clock typographic hierarchy overhaul: Split hours/minutes/seconds digits from AM/PM into separate `<span>` elements (`hw-time-val` at 44 px Lora, `hw-ampm` at 58% proportional font size) with smooth CSS second tick pulse.
- Added interactive Role Switcher dropdown panel in header branding: 1-click switching between Admin, Manager, Cashier, and Accountant modes with instant tab bar and permission rebuild.
- Enhanced Role pill (`tsub-pill`) with active glowing emerald pulse dot and chevron indicator; click opens role switcher.
- Vectorized Shop Logo SVG replacing legacy PNGs: features monitor casing, glass reflection, ledger document with user profile avatar and business analytics bar charts, fully reactive to light and dark themes.
- Added 1-click Hijri calendar toggle (`hwHijri`) supporting seamless switching between Bengali and English Hijri dates, saved in `localStorage`.
- Added 1-tap Gregorian date copy to clipboard with toast notification.
- Added subtle cultural time-based greeting whisper under Bismillah (`hdrGreeting`: শুভ সকাল / শুভ দুপুর / শুভ বিকাল / শুভ রাত্রি).
- Expanded header container radius to 24 px (`border-radius: 24px`) on desktop and 20 px on mobile.
- Version 11.6.0 (`versionCode 110600`), cache `ncs-v72`. Compiled with `npm run prepare-www`; mirrored per Rule 39.

### v11.5.0 · 2026-10-31 17:25 · Antigravity
**Executive header redesign, minimal weather, Air Quality (AQI) and Mosque prayer times.**
- Rebuilt `.top` header as a centered rounded island card (`border-radius: 20px`, `1fr auto 1fr` symmetric grid, `max-width: 1360px`, `margin: 10px auto 14px`).
- Scaled live clock to 44 px in Lora font (`Lora.woff2`, `font-feature-settings: 'tnum' 1`) and store brand to 36 px / 34 px in SolaimanLipi (`SolaimanLipi.ttf`, genuine Unicode build) with single-line ellipsis guard.
- Replaced emoji weather icons with minimal stroke-based outline SVGs. Added detailed Weather & Air Quality card modal displaying US AQI, PM2.5, PM10, humidity, wind, and rain probability.
- Linked 8-division 64-district searchable location picker across both Prayer and Weather modals with GPS auto-detection and custom coordinates; state shared in `S.location` and cached in `localStorage`.
- Replaced steeple silhouette with authentic minimal Mosque SVG. Integrated active prayer highlighting ("Active / চলমান") until subsequent prayer time and live countdown hover popover.
- More Tab Bug Batch: Removed duplicate `#sync` button from header and placed into More tab preferences grid as standard `more-item`; enforced single-flight in-flight guard `isManualSyncing`; enlarged day pill badge (`.hw-day`) to 13.5 px.
- Version 11.5.0 (`versionCode 110500`), cache `ncs-v71`. Compiled and AST-validated with `npm run prepare-www`; mirrored per Rule 39.

### v11.4.0 · 2026-10-31 12:28 · Manus
**Executive header polish and responsive layout.**
- Adapted the supplied executive-header reference to the existing app, preserving the original logo assets and the clock, bilingual dates, Dhaka weather, prayer preview/modal, theme, refresh and sync behavior.
- Reduced the logo’s rendered size and removed the prominent frame; softened shop-name size and weight while keeping its original artwork and brand identity intact.
- Added a two-row tablet/mobile arrangement that keeps weather, date and prayer access visible; uses theme tokens and a restrained translucent sticky header.
- Updated the outline prayer icon and made the compact phone sync status visually minimal while retaining its screen-reader text.
- Version 11.4.0 (`versionCode 110400`), cache `ncs-v70`. Compiled with `npm run prepare-www` and verified source syntax.

### v11.3.0 · 2026-10-30 20:00 · Manus
**Refined Overview header redesign.**
- Moved Dhaka weather into the centred Bismillah, live clock, weekday, Gregorian and Bengali date group. Shop identity stays as the left anchor; theme, refresh and the sync pill stay on the right.
- Simplified the prayer UI to a 44 px icon-only button with a descriptive accessible label, keyboard-focus and desktop-hover preview, and the existing click-to-open schedule modal.
- Replaced the solid desktop header surface with a theme-token border and restrained elevation. Added a theme-aware framed shop mark and accent-coloured shop name, keeping the source logo unclipped.
- Mobile breakpoint behaviour and legacy diagnostic / WhatsApp bug reporting unchanged.
- Version 11.3.0 (`versionCode 110300`), cache `ncs-v69`. Compiled and AST-validated with `npm run prepare-www`; mirrored to the GitHub clone per Rule 39.

### v11.2.0 · 2026-10-30 19:10 · Antigravity
**Executive header redesign, prayer integration and corner-clipping fix.**
- Removed `border-radius: 10px` on `.top-brand img`, which clipped the monitor graphic; added crisp containment and a soft shadow.
- Rebuilt `#top` as a 3-column grid: Brand and role pill, centred Bismillah / live clock / calendar, and Weather / prayer pill / tools / live sync.
- Scaled the shop name and clock to a balanced 24 px bold weight.
- Moved the prayer schedule from Overview into the header widget `#hdrPrayerWrap` (active or next prayer with countdown, 6-prayer hover preview, full schedule dialog with alarm test). Removed the static 6-box card from `#vHome`.
- Added `#topSync` at the far right for 1-click sync checks on every tab.
- Version 11.2.0 (`versionCode 110200`), cache `ncs-v68`, compiled and mirrored per Rule 39.

### v11.1.0 · 2026-10-30 11:35 · Antigravity
**Bug Report System v12: contextual in-tab reporting.**
- Floating `[ 🪲 Bug ]` pill (`#tabBugFab`) on all tabs, hidden on the lock screen (`#lk`).
- Dialog auto-detects the active tab and captures role, staff name, date, time and version. Two fields: *Bugs / Errors* and *Requirements / Solution*.
- Each report generates a Markdown file in `S.bugReportsV12`, saved to local storage and IndexedDB, pushed to cloud sync, with a 1-tap `.md` download.
- Admin hub in More: tab filters, Open/Resolved toggle, per-report download and clipboard copy, delete, and bulk `📦 Download All (.md)`.
- Legacy WhatsApp / diagnostic reporter unchanged.
- Version 11.1.0 (`versionCode 110100`), cache `ncs-v67`, built with `npm run prepare-www`.

### v10.4.4 · 2026-10-29 21:15 · Antigravity
**Vertically centred floating tab dock and minimal card design.**
- Replaced the full-height sidebar with a floating dock (`top: 50%; transform: translateY(-50%)`) on displays ≥900 px.
- 54 px pill dock, 18 px radius, shadow `0 4px 20px rgba(0,0,0,.08)`, border `1px solid var(--line)`. Hover expands to 190 px with bilingual labels.
- Desktop body `padding-left: 84px` keeps the header and views aligned.
- Version 10.4.4 (`versionCode 100404`), cache `ncs-v66`, mirrored per Rule 39.

### v10.4.3 · 2026-10-29 21:05 · Antigravity
**Counter top-cart layout, collapsible icon sidebar, minimalist UI.**
- Counter cart (`#posCartTop`) sits above search, presets and catalog, so the workflow fits without zooming to 74%.
- Desktop rail shrank to 68 px icons and expands to 220 px on hover.
- Counter header rebuilt (`.counter-title-group` / `.counter-actions-group`) to stop jumping between views; emojis removed from the toggle.
- More tab: removed MFS and Recharge cards; minimal cards with SVG icons, subtext and chevrons. Unified 1.8 px stroke icon set.
- Version 10.4.3 (`versionCode 100403`), cache `ncs-v65`, mirrored per Rule 39.

### v10.4.2 · 2026-10-29 20:20 · Antigravity
**5-tab architecture and unified More hub (owner's layout blueprint).**
- Bottom navigation reduced from 7 to 5 tabs: `Overview` (`home`), `Ledger` (`led`), `Counter` (`pos`), `Accounts` (`acc`), `More` (`more`), with bilingual labels (ওভারভিউ, খতিয়ান, কাউন্টার, হিসাব, আরও). Tab width rose from about 14% to 20%.
- Counter (`#vPos`) merges POS and Stock with a `[ 🛒 Billing | 📦 Stock ]` header toggle, sticky cart, presets (`#posPresets`), barcode scan, search and charge.
- More (`#vMore`) absorbs the Management tab: Wallets and MFS (`#wltWrapM`), Staff and Roles (`staffUI`), Reports Hub (`#rpb`), presets customiser (`openPresetSettings`), Section and card settings, Sound, Theme, Bug report, Version History, Change Log, Self-Test, Force Logout.
- Retired `#vMgmt` and `#vProd`, giving a 1-to-1 mapping between view IDs and tabs.
- Version 10.4.2 (`versionCode 100402`), cache `ncs-v64`, mirrored per Rule 39.

### v10.4.1 · 2026-10-29 19:15 · Antigravity
**Phase 1 safe cleanup.**
- Removed dead `#s2` / `#s3` (Day/Night) inputs from Settings.
- Removed the permanently hidden `#fx` inline actual-cash input and `#cnt` from the Accounts form; cash counting stays in the "Count and adjust cash" modal.
- Removed redundant `#stf` and `#logb` from the Accounts footer and the dead `#stf{display:none!important}` rule; added `showChangeLog()`; Staff and Change Log stay in Management.
- Removed static `bcard('upc')` and duplicate `bcard('bug')` cards from `vMgmt`.
- Version 10.4.1 (`versionCode 100401`), cache `ncs-v63`, mirrored per Rule 39.

### v10.4.0 · 2026-10-29 17:35 · Antigravity
**Enterprise design system, five-colour chart palette, Rule 39.**
- Light: `#F8FAFC` background, white cards, `#E2E8F0` borders, shadow `0 1px 3px rgba(15,23,42,0.08)`. Dark: obsidian `#0B0F19`, cards `#131B2E`, borders `#1E293B`.
- Tokens: emerald brand (`#0F766E` light, `#10B981` dark), Cash In (`#15803D` / `#34D399`), Cash Out and Due (`#DC2626` / `#F87171`), warnings (`#D97706` / `#FBBF24`).
- Chart tokens `--ch1` to `--ch5` unify the donut, category bar and 7-day Sell and Buy charts.
- Tinted financial pills with `color-mix()` borders; `font-variant-numeric: tabular-nums` on tables, headers and money; 12 px card radii.
- Added Rule 39. Version 10.4.0 (`versionCode 100400`), cache `ncs-v62`, compiled with `npm run prepare-www`.

### v10.3.0 · 2026-10-29 14:25 · Antigravity
**Counter speed presets (1-tap services for POS and Accounts).**
- `DEFAULT_PRESETS` and `getPresets()` in `src/js/01-core.js`: Photocopy ৳5, Computer Print ৳10, Color Print ৳20, Photo Print ৳30, Lamination ৳30, Online Application ৳50, Document Scan ৳10. Customisations persist across devices in `S.presets`.
- POS: `.svc-presets` chip bar above the catalog. Accounts: `#accPresets` in `#fsec` pre-fills Description, Category, Amount, Payment (Cash) and Type (Sale), then focuses Amount.
- Admin customiser "⚡ Counter service presets" in More: edit, add, delete, reset to defaults.
- Version 10.3.0 (`versionCode 100300`), `VERS` / `UPC` updated, cache `ncs-v61`, asset tags `?v=10.3.0`.

### v10.2.0 · 2026-10-29 13:55 · Antigravity and Claude Sonnet
**Whole-state sync restoration and absolute balance integrity.**
- Replaced the Model B delta mirror with whole-state sync (`stateOut()` / `mergeState()`); all state travels as one atomic payload.
- Removed the lossy column-mapping layer so balance-critical fields travel verbatim in JSON.
- Echo-storm fix: `primeLH()` after every remote merge; removed the `if (!r.u || r.v === 1 || r.removed === 1) r.u = now;` loop from `save()`.
- `Code.gs` stores state in the `State` sheet in 40,000-character chunks (about 200 ms), with human-readable rows in `Entries` and daily `Backup <date>` sheets.
- `window.S = S` bound on remote update and IndexedDB resolve; active-tab poll 15 s, sleeping on a hidden tab.
- Version 10.2.0 (`versionCode 100200`), cache `ncs-v60`.

### v10.1.5 · 2026-10-29 12:45 · Antigravity
**Instant sync acceleration.** Push debounce 1500 ms to 400 ms; background poll 10 s to 3 s (later set to 15 s in v10.2.0); automatic `pull()` 200 ms after a successful push. Version 10.1.5 (`versionCode 100105`), cache `ncs-v59`, asset tags `?v=10.1.5`.

### v10.1.4 · 2026-10-29 12:15 · Antigravity
**Sync schema v3, monotonic `nextU` hardening, PWA cache busting.** Existing clients reset `lastPullU=0` on boot for a full re-pull with UTC+6 normalisation. `nextU()` strictly exceeds local and server-acknowledged timestamps (`res.serverU`). `stampChanged()` and `save()` use `nextU()`. Added `?v=10.1.4` to `diag.js` and `sync.js`, a `_t` timestamp on pull GETs, and a sync-completion toast. Version 10.1.4 (`versionCode 100104`), cache `ncs-v58`.

### v10.1.3 · 2026-10-29 02:20 · Antigravity
**Multi-device realtime sync and UTC+6 fix.** Added `toBdDate` / `toBdTime`; repaired all 184 historical server entries (dates, times, payment cash fields); `pull()` falls back to `since=0` on empty local stores or manual refresh (`pull(true)`); universal redraw (`homeUI`, `render`, POS, Ledger) with `animateCounts` on pull. Version 10.1.3 (`versionCode 100103`), cache `ncs-v57`.

### v10.1.2 · 2026-10-29 01:55 · Antigravity
**Mobile realtime sync, bidirectional schema, auto-push fix.** `save()` in `src/js/01-core.js` calls `window.NcsSync.schedulePush()` directly. `formatRowForServer` and `normalizeRemoteRow` bridge sheet headers (`date`, `wallet`, `cash`) and app fields (`d`, `t`, `pay`, `cat`). Added `visibilitychange` wake-up and immediate redraw via `window.redrawActiveView()`, `calc()` and `animateCounts()`. Version 10.1.2 (`versionCode 100102`), cache `ncs-v56`.

### v10.1.1 · 2026-10-29 01:15 · Antigravity
**1-tap WhatsApp bug reporter and formalised rules.** Upgraded the More-tab reporter (`src/js/05-shell.js`) to dispatch to `+8801765420566` with version, local timestamp, role, activity, description and last error. Added `getLastError()` to `diag.js`, clipboard copy with textarea fallback, and log download. Formalised the `VERS`, `BUGS` and `UPC` contracts in Sections 0 and 4. Version 10.1.1 (`versionCode 100101`), cache `ncs-v55`.

### v10.1.0 · 2026-10-29 00:45 · Antigravity
**Sub-accounts, combined group ledger and modernisation.**
- `parentId` on party records; `lSubAccounts(cId)` and `lCombinedBal(cId)`.
- Parent Account selector in `ledCust()` with cycle prevention; parent profiles show sub-account dues, quick navigation, combined balance and a Group Statement toggle (`window._incSubsStatement`); sub-accounts link back to the parent; Ledger cards show `↳ Parent: [Name]` and child-count pills.
- Verified `npm run build` and `npm run prepare-www`. Version 10.1.0 (`versionCode 100100`), cache `ncs-v54`.

### v10.0.0-beta · 2026-10-29 00:15 · Antigravity
**Storage hardening, encrypted backups and direct ESC/POS printing (Phases 3 to 5).** `NcsDB` IndexedDB adapter (`ncs_idb_v1`) with an IndexedDB `selfTest()` check; AES-GCM-256 / PBKDF2 backups with decrypt-on-restore; Web Serial and Web Bluetooth ESC/POS with paper cut and drawer kick (`ESC p 0 25 250`).

### v10.0.0-beta · 2026-10-28 23:35 · Antigravity
**Architecture modernisation (Phases 0 and 1).** Baseline snapshot in `_backup_v10_baseline/`. Split the 332 KB `index.html` into `src/` (`template.html`, `styles/main.css`, `markup/app.html`, 11 modules). Built `scripts/build.js` (compiles in about 11 ms, AST validator, `npm run watch`). `npm run prepare-www` now builds from `src/`, keeping Electron and Capacitor workflows compatible.

### v10.0.0-beta · 2026-10-28 01:30 · Antigravity
**Handover update and beta verification.** Added the Immediate Action block, Rule 37 and corrected roadmap versions (v9.23 to v10.1.0, v9.24 to v10.2.0).

### v10.0.0-beta · 2026-10-28 00:30 · Antigravity
**Model B delta sync and structured Sheets mirror (superseded in v10.2.0).** Delta sync against `Code.gs` with monotonic `u` timestamps; 12 mirror sheets (`_Meta`, `_Blob`, `Entries`, `Bills`, `Products`, `Moves`, `Parties`, `Ledger`, `Wallets`, `Counts`, `Pending`, `Days`, `History`, `Atts`); `diag.js` logger and "🐞 Report a Bug (Beta)"; `setSt()` driven by `sync.js`; fixed the corrupted backtick on line 830 in `staffUI`; `prepare-www.js` bundles `diag.js` and `sync.js` and supports semver 10.0.0; cache `ncs-v53`.

### v9.29 · 2026-10-24 00:20 · Claude Sonnet and Gemini
**Admin Prime wallet adjustments, Accounts streamlining and card adjustment settings.** Prime MFS and Recharge adjustments (`doSaveWalletOpening` never rejects; `checkWalletCollisions()` queues `wallet-collision` items with a "Deficit Review" badge). Transaction Details, Search and Filter and check bars moved below `#fsec`. Admin-only Section and card settings (`S.cardSettings`, protected in `LOCAL`). Cache `ncs-v52`. Tests: `node --check` and simulated execution.

---

## 8. Bug Fix History
{ d: '2027-01-02 12:30 (UTC+6)', v: '11.30.90', w: 'Codex', a: 'Android displayed two shop logo icons beside Nur Computer & Stationery in the header', b: 'Android WebView did not consistently apply the default CSS visibility rule for the paired light and dark logo images', c: 'Force the inactive logo variant hidden and show only the image selected by the app theme or system dark theme' }
{ d: '2027-01-02 12:00 (UTC+6)', v: '11.30.89', w: 'Codex', a: 'NCS Accounts logo masters had opaque white exterior padding, Android and Windows icon artwork did not use the requested mask sizes, and the header logo was enlarged beyond its layout size', b: 'The icon generator reused the full opaque source canvas for every platform and the header applied an extra scale transform', c: 'Normalize transparent logo masters and generate each platform asset at its specified scale and background, then remove the header scale transform' }
{ d: '2027-01-02 11:45 (UTC+6)', v: '11.30.88', w: 'Codex', a: 'Change Me panels appeared opaque and failed to match the selected NCS Accounts glass theme over video backgrounds', b: 'Higher-specificity video-background rules forced nearly solid dark or light surfaces and overrode the shared theme tokens; mobile and empty-state panels were missing from the shared glass surface rules', c: 'Remove the conflicting opaque overrides and include Change Me mobile navigation, empty states and past-week panels in the shared glass surface styling' }
{ d: '2026-12-31 23:59 (UTC+6)', v: '11.30.85', w: 'Codex', a: 'Change Me did not offer a prayer-by-prayer daily Salat log with a live Waqt progress summary', b: 'Salat was only available as a general habit and was not connected to the header timing cache', c: 'Add a compact five-prayer card, three prayer outcomes, Jamaat detail, time-aware progress colours and syncable Change Me records' }
{ d: '2026-12-31 23:59 (UTC+6)', v: '11.30.84', w: 'Codex', a: 'Acceptance review found completed tasks could appear final while scheduled habits were still unlogged', b: 'Only logged habits were included in the score denominator and weekly coverage was not presented', c: 'Include scheduled habits from day start, make today provisional, score past unlogged habits zero, show coverage and add acceptance tests' }
{ d: '2026-12-31 23:59 (UTC+6)', v: '11.30.83', w: 'Codex', a: 'Change Me lacked durable deletion markers and did not show the last encrypted backup download date', b: 'Physical deletion let stale device records return after sync, and encrypted backup downloads were not timestamped', c: 'Add stable record ids and update timestamps, merge by id with retained tombstones, and timestamp/show the last encrypted backup download' }
{ d: '2026-12-31 23:59 (UTC+6)', v: '11.30.82', w: 'Codex', a: 'Change Me Finance did not summarize sales and purchases already recorded in NCS Accounts', b: 'Its Finance view only showed separate personal Change Me records', c: 'Add a read-only monthly summary of active Accounts Sale and Purchase entries without creating Change Me finance records' }
{ d: '2026-12-31 23:59 (UTC+6)', v: '11.30.81', w: 'Codex', a: 'The sleep plan stopped on 30 January, had no Fajr-linked target and could attribute after-midnight bedtime to the wrong day', b: 'The seeded plan had no steady end period or linked wake setting and sleep logs used the current date only', c: 'Add an editable 7:30 AM / 11:00 PM steady period from 31 January, calculate an optional Fajr-relative wake time and move after-midnight sleep logs to the previous date' }
{ d: '2026-12-31 23:58 (UTC+6)', v: '11.30.80', w: 'Codex', a: 'Yearly goals had no measurable milestones and the app offered no safe way to accept or track suggested measures', b: 'Seed goals contained no milestone suggestions and yearly scoring only saw goal-level targets', c: 'Add editable suggested milestones for six goal areas, require an explicit acceptance and target, provide progress editing and include accepted measures in yearly scoring' }
{ d: '2026-12-31 23:57 (UTC+6)', v: '11.30.79', w: 'Codex', a: 'Daily review required a long series of prompts and did not auto-fill saved task or money activity', b: 'The daily review used a generic question list and habit logging depended on separate browser prompts', c: 'Create a single check-in screen with selectable habit results, task/money summary, four reflection fields and a configurable reminder' }
{ d: '2026-12-31 23:56 (UTC+6)', v: '11.30.78', w: 'Codex', a: 'Every seeded Change Me habit started active, making the daily routine too large', b: 'The seed set assigned active status to every starter habit', c: 'Run a one-time migration to activate the planned five and pause the other seeded habits without deleting logs, and add an owner control to select a different five' }
{ d: '2026-12-31 23:59 (UTC+6)', v: '11.30.77', w: 'Codex', a: 'The savings challenge table did not emphasize the current week, summarize progress or monthly deposits, or offer a safe way to move planned amounts', b: 'The table showed every week equally and had no swap action for unpaid planned amounts', c: 'Highlight the current week, collapse earlier weeks, show deposited progress and current-month total, and atomically swap planned amounts only between two unpaid weeks' }
{ d: '2026-12-31 23:59 (UTC+6)', v: '11.30.76', w: 'Codex', a: 'Change Me dashboard and navigation did not follow the planned daily-use order or mobile destinations, and video backgrounds reduced text readability', b: 'The dashboard led with score cards, mobile showed the full section strip, and surfaces stayed translucent over video', c: 'Reorder dashboard cards, add five mobile destinations with extra sections under More, apply opaque blurred surfaces over video and add a video-off setting with Bengali text/status translation' }
{ d: '2026-12-31 23:55 (UTC+6)', v: '11.30.75', w: 'Codex', a: 'Daily checklist templates duplicated family commitments, tomorrow planning and money recording already represented by habits', b: 'The daily template seeded the same activities as the dedicated habits, encouraging duplicate logging', c: 'Remove those five items from the daily task templates for new and existing Change Me vaults while preserving saved task records and habit logs' }
{ d: '2026-12-31 23:50 (UTC+6)', v: '11.30.74', w: 'Codex', a: 'Change Me records were readable in shared whole-state sync and backups, and staff roles could open the tab', b: 'Change Me was stored as ordinary S.changeMe data and included in generic persistence, sync and backup serialization', c: 'Restrict the module to Admin, encrypt its vault with the Admin PIN before persistence and export, omit plaintext from state serialization, and reject plaintext at the Apps Script endpoint' }
2026-12-31 22:35 (UTC+6) — 11.30.73 — Codex — Savings challenge rows could say Deposited while actual deposit amount and total remained blank / zero — The amount and date depended on browser prompts, and deposited rows had no correction action — Save actual details through an in-app validated form and add an edit action for deposited rows.
2026-12-31 22:16 (UTC+6) — 11.30.72 — Codex — Finance income, expense and debt buttons did not open usable entry forms — The buttons relied on browser prompt dialogs that are unreliable in the app webview — Replace prompts with validated app forms and save entries under Change Me state.
2026-12-31 22:07 (UTC+6) — 11.30.70 — Codex — Change Me task and habit rows looked transparent and did not follow the main glass theme — The rows were classified as inner panels and omitted from the shared outer-surface rule — Apply the glass card background, blur, border and shadow tokens to standalone Change Me rows.
2026-12-26 13:15 (UTC+6) — 11.30.58 — Codex — Purchase entries could be marked as non-cash, so their cash balance did not decrease; wallet-transfer categories appeared under ordinary Buy amounts — The entry form, POS checkout and invoice editor allowed non-cash purchase methods, while the cash ledger correctly skipped non-cash purchase payments and the table had no transfer column — Restrict new purchases to Cash across entry, POS and invoice flows, preserve existing purchase records and payment values, and display wallet-transfer entries separately.
*Newest first. Canonical single-line format: `YYYY-MM-DD HH:MM (UTC+6) — version — who — what was wrong — cause — fix`. Entries made before this rule are recorded as `--:--`.*
2026-12-25 22:31 (UTC+6) — 11.30.55 — Codex — The supplied visiting-card editor was a generic React mockup with sample branding, JSON-only export and no host-app persistence — The NCS app uses modular browser JavaScript and has no React/TypeScript build for this component — Port the editor to the app's native module pattern, prefill NCS shop data, store edits in app state, and add standard A4 card printing and vCard export.
2026-12-25 12:30 (UTC+6) — 11.30.54 — Codex — The proprietor line in A4 PDF invoices was left aligned, and the invoice contact block had no fixed right column — The PDF canvas placed proprietor text at the shop-name x coordinate, while the HTML contact flex item sized to its content — Draw the proprietor line at the right edge and reserve a fixed right-aligned contact column in the invoice layout.
2026-12-25 12:00 (UTC+6) — 11.30.53 — Codex — The background video played without its high definition audio, while an unrelated local media player card appeared in More — The background audio relied on Chromium codec support, and the previous change restored the local player card instead of changing the background audio engine — Remove the More card and add a native DirectShow audio renderer for the selected background video, driven by the existing toggle and volume control.
2026-12-18 22:35 (UTC+6) — 11.30.50 — Codex — Challan View and ZIP export did not respond — Workspace called private POS functions and toast helper, and covered the receipt dialog — Use the public POS renderer, restore the workspace after closing View, and save ZIPs through the platform Downloads integration.
2026-12-16 10:35 (UTC+6) — 11.30.40 — Codex — No dedicated, unblurred player existed for watching local background videos or playing audio files — Existing video support rendered only as an ambient page background with controls in the appearance picker/header — Added an EXE-only Media Player card in More with separate local video/audio queues, native controls, device-local queue storage and player-element-only volume; extended picker-approved local media streaming to audio formats.
2026-12-16 10:00 (UTC+6) — 11.30.39 — Codex — A4 challan preview opened scrolled down and its table overflowed; DOCX columns collapsed and XLSX opened as a plain cramped grid — Preview scroll state was retained and table intrinsic/fixed cell widths exceeded the page; generated office XML omitted a fixed Word grid and workbook styles — Reset preview scroll, constrain preview table/cells, add a fixed-width styled Word table, and add Excel styles, widths, frozen headings, print setup, and formulas.

### v11.30.31 · 2026-12-15 · Codex
- **Symptom:** The desktop background-video sound icon remained visible on Android.
- **Cause:** Its hidden-state CSS rule was scoped to desktop widths, while the shared mobile header icon rule set `display:grid`, overriding the browser's hidden rendering.
- **Fix:** Apply `#bgAudioToggle[hidden]{display:none!important}` globally so non-desktop and inactive states remain hidden at every viewport width.

### v11.30.30 · 2026-12-15 · Codex
- **Symptom:** The navigation tab surface looked more opaque and visually different from the glass cards and sections.
- **Cause:** Glass themes gave `.tabs` a separate hard-coded background, blur, border, and shadow, while another generated bundle override cleared its surface entirely.
- **Fix:** Apply the shared `--gcard`, `--gblu`, `--gbrd`, and `--sh` tokens to tabs in both glass themes and remove the conflicting tab-only surface rules.

### v11.30.23 · 2026-12-15 · Codex
- **Symptom:** Overview period filters used emoji symbols that looked inconsistent with the restrained navigation icons.
- **Cause:** date-filter metadata stored colorful emoji glyphs and rendered them as text.
- **Fix:** render each period with a compact outline SVG matching the navigation icon stroke and rounded line style; leave filter labels and actions unchanged.

### v11.30.22 · 2026-12-15 · Codex
- **Symptom:** account and prayer menus appeared behind dashboard cards, the desktop tab rail expanded over cards on hover, and glass themes lacked a glass tab surface.
- **Cause:** header-owned overlays were trapped in a lowered header stacking layer; the fixed nav widened over page content; glass-specific tab rules removed the surface and blur.
- **Fix:** keep the header above page cards but below dialogs and lock screens; keep the tab rail compact and retain accessible names/native titles; apply a translucent blurred surface in both glass themes.

### v11.30.21 · 2026-12-15 · Codex
- **Symptom:** dashboard period controls were clipped on phone widths; prayer preview could cover the filters on touch; keyboard focus did not expand desktop navigation labels; the POS cart occupied too much of the initial phone view.
- **Cause:** period controls used a non-wrapping horizontal row; focus-within exposed the hover preview on mobile; nav expansion relied on pointer hover; POS cart lines stayed expanded.
- **Fix:** wrap period controls into a responsive grid and suppress the touch preview while retaining the full prayer dialog; expand navigation on focus and add accessible current-page and label state; collapse cart lines behind a review toggle on phones.

### v11.30.20 · 2026-12-15 · Codex
- **Symptom:** restore could claim success before saving and had no durable pre-restore recovery point; checkout could record a tracked sale below available stock; Accounts filters could show rows from dates that differed from headline totals without identifying the scope.
- **Cause:** restore did not await persistence; POS trusted the cart instead of rechecking inventory; Accounts summaries used the selected day while filtered rows could cover a wider period.
- **Fix:** validate and preview restore, verify a pre-restore snapshot and await persistence; require Admin approval with a reason for shortages and recheck immediately before save; label the selected-day totals and table scope/count without changing calculations.

### v11.30.19 · 2026-12-14 · Codex
- **Symptom:** a signed-in user could change roles from the header without proving the selected account’s identity; the Manager choice directly mapped to Admin.
- **Cause:** the click handler assigned the selected role and a generic name to the active session without checking any PIN.
- **Fix:** require the active account PIN for the selected real role, apply the existing failed-PIN lockout, preserve the authenticated staff identity, record successful switches, and remove the Manager-to-Admin mapping.

### v11.30.1 · 2026-12-10 · Codex
- **Symptom:** a saved account without a device PIN showed only a PIN unlock prompt.
- **Cause:** startup assumed every cached account already had a device PIN.
- **Fix:** identify accounts with no PIN, offer PIN setup, and require password or Google re-authentication before creating it.

### v11.30.2 · 2026-12-10 · Codex
- **Symptom:** a correct account password was followed by `Failed to load user profile (HTTP 400)` and PIN setup could not continue.
- **Cause:** the profile query requested `needs_password_change` before the one-time SQL migration had added that column.
- **Fix:** retry the profile query without the optional column on HTTP 400 and default the flag to false for existing accounts.

### v11.30.3 · 2026-12-10 · Codex
- **Symptom:** users could not tell whether PIN save was working; Google login could hang until timeout when disabled.
- **Cause:** PIN persistence had no progress/read-back confirmation, and OAuth launched without checking provider availability.

### v11.30.4 · 2026-12-10 · Codex
- **Cause:** the PIN success path attempted to open the app immediately, and settings only included the legacy PIN action.
- **Fix:** show a saved confirmation with a Continue action and add an authenticated System Settings control to change this device's PIN.

### v11.27.3 · 2026-12-09 · Codex
- **Symptom:** a storage failure could be reported as a successful save even though the IndexedDB fallback had not committed.
- **Cause:** IndexedDB availability was treated as proof of a durable write, and the put request resolved before transaction completion.
- **Fix:** use the localStorage success or the completed IndexedDB fallback transaction as the save acknowledgement, show a persistent warning if both fail, and wait for transaction completion for IndexedDB writes.
- **Symptom:** sync could re-close a reopened day or overwrite a newer wallet correction.
- **Cause:** day merge used closed-state OR logic; dated openings and manual wallet balances had no per-record conflict revisions.
- **Fix:** version day rows, wallet opening rows, and per-wallet manual values; merge by revision with a deterministic tie-break and retain an explicit null close marker for reopen actions.

### v11.15.0 · 2026-11-05 16:35 · Codex
- **Symptom:** weekday and weather controls appeared as pills, date formats were abbreviated and labeled, the clock sat too close to its dates, Bismillah and greeting touched, prayer status was heavy, and the theme icon changed to a layered mark.
- **Cause:** shared header controls used boxed styling; date rows added calendar labels; the theme icon varied by mode.
- **Fix:** remove weekday/weather boxes and date labels, use ordinal full-month English dates, add clock/date and greeting spacing, reduce prayer-status weight, and show one simple sun icon for all themes.

### v11.14.0 · 2026-11-05 16:20 · Codex
- **Symptom:** the desktop date card clock wrapped awkwardly beside the dates, and the mobile header content below the shop title was not centered.
- **Cause:** the desktop clock shared a narrow row with the three dates, and mobile positioned clock/date and weather in separate grid columns.
- **Fix:** put a larger centered clock above three side-by-side date columns on desktop and center the Bismillah, clock, and weekday/date/weather row on mobile while leaving the shop name and header controls in place.

### v11.13.0 · 2026-11-05 15:55 · Codex
- **Symptom:** the desktop date and monthly calendar dialog was too tall and used a single narrow column.
- **Cause:** the clock, month view and selected-day transaction details were stacked at every viewport size.
- **Fix:** use a compact horizontal date strip above side-by-side month and day panels on desktop; retain the original vertical layout on mobile.

### v11.12.0 · 2026-11-05 15:40 · Codex
- **Symptom:** the shop title and weekday collided in the PWA header, multiple date systems crowded the header, the mobile theme picker opened outside the visible screen, and the calendar did not mark official holidays.
- **Cause:** the header rendered weekday, Gregorian, Bengali and Hijri dates together; the fixed theme panel was inside the blurred header's positioning context; the calendar only read manually saved holiday flags.
- **Fix:** show one locale-appropriate date in the header (Gregorian in English, Bengali calendar in Bangla) and all three calendars with the clock in its date card; constrain the shop title and use a two-row tablet header; portal the mobile picker to `document.body`; mark all Fridays and the supplied 2026 holiday dates/ranges red, with workdays green.

### v11.6.0 · 2026-11-02 00:30 · Antigravity
- **Symptom:** header lacked role switcher; clock AM/PM rendered at full 44 px causing visual imbalance; prayer icon used generic outline rather than authentic architectural silhouette; shop logo PNG lacked theme reactivity.
- **Cause:** (1) outline prayer icon did not reflect authentic local architectural style; (2) clock rendered AM/PM at full size without visual hierarchy; (3) role was static text pill without switcher; (4) header card radius was 20 px; (5) Hijri date lacked English toggle.
- **Fix:** (1) integrated solid silhouette Mosque SVG from user reference; (2) split clock AM/PM into refined 58% proportional badge with subtle tick pulse; (3) built sliding Role Switcher dropdown supporting Admin, Manager, Cashier, Accountant; (4) upgraded to 24 px card radius; (5) added click-to-toggle BN/EN Hijri date, 1-tap date clipboard copy, vector shop logo, and time-based greeting.

### v11.5.0 · 2026-10-31 17:15 · Antigravity
- **Symptom:** header stuck to the right edge; clock and store name were small with a basic font; weather used emoji; duplicate sync button appeared in the header bar; prayer icon resembled a steeple.
- **Cause:** (1) `.top` lacked `max-width` / `margin: auto` centering; (2) fonts were 24 px without Lora; (3) weather rendered emoji characters; (4) `$('topR').append($('sync'))` duplicated the sync control; (5) prayer SVG path drew a vertical spire rather than a dome.
- **Fix:** (1) centered header as rounded card with `border-radius: 20px`, `1fr auto 1fr` grid; (2) scaled clock to 44 px in Lora and store name to 36/34 px in SolaimanLipi; (3) replaced emoji weather with minimal line SVGs and added AQI modal with 64-district picker; (4) removed duplicate `$('topR').append($('sync'))` and moved `#sync` into More tab preferences with in-flight guard; (5) replaced steeple with authentic Mosque dome SVG.

### v11.3.0 · 2026-10-30 20:00 · Manus
- **Symptom:** header weather and date stayed small and separated, prayer details took too much right-zone space, and the header felt heavy.
- **Cause:** weather was a separate right-side chip, prayer name and time were always visible, and the desktop header used a solid card background.
- **Fix:** moved weather into the centred date and time cluster; reduced prayer to a 44 px accessible icon with hover/focus preview and modal; replaced the solid background with a transparent theme-aware surface, divider and elevation; added a framed, accent-coloured shop mark.

### v11.2.0 · 2026-10-30 19:10 · Antigravity
- **Symptom:** shop monitor icon top corners clipped; prayer times dominated the Overview tab; header lacked unified centre alignment.
- **Cause:** `border-radius: 10px` clipped the monitor casing; prayer times were a large static 6-box card in `vHome`; Bismillah sat in a detached top strip.
- **Fix:** removed the radius from `top-brand img`; made prayer times an interactive header widget with hover preview and modal; rebuilt the top header as a 3-column grid with centred Bismillah, clock and date and a rightmost live sync pill.

### v10.4.1 · 2026-10-29 19:15 · Antigravity
- **Symptom:** unused Day/Night inputs in Settings and a permanently hidden actual-cash input in the Accounts form created confusion and dead code.
- **Cause:** legacy `dayStart` / `dayEnd` outlived the v9.20 three-mode theme overhaul; hidden `#fx` was superseded by the cash adjust modal.
- **Fix:** removed `#s2` and `#s3` from Settings, removed hidden `#fx` and `#cnt` from the Accounts form, and decoupled Staff and Change Log from the Accounts footer.

### v10.4.0 · 2026-10-29 17:20 · Antigravity
- **Symptom:** Home cash balance, sales and bills showed 0 for today, and click handlers were duplicated.
- **Cause:** GPT-OSS 120B commit `ed82eee` changed `e.d>=a&&e.d<=b` to strict `e.d>a&&e.d<b` (making single-day ranges impossible), changed role `accountant` to `accountor`, and moved click listeners inside `homeUI()`.
- **Fix:** restored inclusive date inequalities and the `accountant` role, moved listeners outside `homeUI()`, and synchronised the verified build to GitHub.

### v10.2.0 · 2026-10-29 13:55 · Antigravity and Claude Sonnet
- **Symptom:** sync was slow and balances shifted between desktop and mobile.
- **Cause:** (1) Model B delta sync dropped non-array state (`S.wManual`, `S.start`, `S.days`, `S.users`); (2) Sheet columns stripped dynamic properties (`ld`, `act`, `w`, `cu`, `adj`, `void`), flipping cash arithmetic; (3) an empty string from the Sheet broke the `act===null` check; (4) no `primeLH()` on pull caused an echo storm where every save re-pushed all rows; (5) `save()` re-stamped `removed===1` rows forever; (6) 12-sheet reads and writes took 3 to 5 s per GAS execution.
- **Fix:** restored whole-state sync (`stateOut()` / `mergeState()`); `Code.gs` stores full state JSON in the `State` sheet with readable rows in `Entries` (about 200 ms); removed `removed===1` re-stamping; bound `window.S` dynamically; set active-tab poll to 15 s.

### v10.1.5 · 2026-10-29 12:45 · Antigravity
- **Symptom:** entries saved on one device took up to 17 s to appear on another.
- **Cause:** 10 s pull poll, 1.5 s push debounce, and no pull after a successful push (worst case 1.5 s + 3 to 5 s GAS push + 10 s poll).
- **Fix:** poll 10 s to 3 s, debounce 1500 ms to 400 ms, automatic pull 200 ms after every successful push (worst case about 5 s, GAS-limited).

### v10.1.4 · 2026-10-29 12:15 · Antigravity
- **Symptom:** mobile PWA still showed "No entries for this date" and failed to sync new transactions after an update.
- **Cause:** (1) `syncState.lastPullU` was ahead of server timestamps, so pulls skipped entries; (2) `save()` did not stamp edited rows with `nextU()`, so they were filtered from push; (3) the service worker served a stale `sync.js` from the HTTP disk cache; (4) `nextU` ignored server ack timestamps, risking ignored rows under clock drift.
- **Fix:** sync schema v3 forces a one-time full sync (`since=0`) with date re-normalisation; `nextU` strictly exceeds all local and server timestamps; `stampChanged()` and `save()` use `nextU()`; added `?v=10.1.4` cache busting, cache `ncs-v58` and a sync-completion toast.

### v10.1.3 · 2026-10-29 02:20 · Antigravity
- **Symptom:** entries and Cash Balance added on the desktop PWA did not appear on the PC app, mobile PWA or APK.
- **Cause:** (1) server mirror date conversion to a UTC string shifted GMT+6 early-morning entries to the previous day; (2) 182 historical entries had empty dates; (3) delta pull used the server timestamp instead of the entry timestamp; (4) empty local stores on mobile did not trigger a full-history fetch.
- **Fix:** UTC+6 conversion in `toBdDate` / `toBdTime`; repaired all 184 server entries; pull falls back to `since=0` on empty stores and manual refresh; universal redraw across Home, Accounts, POS and Ledger on pull.

### v10.1.2 · 2026-10-29 01:55 · Antigravity
- **Symptom:** mobile did not sync realtime data, new entries, Cash Balance or Cash Flow.
- **Cause:** `save()` in `01-core.js` shadowed `window.save`, so `schedulePush()` never fired; Apps Script mirror headers stripped `d`, `t`, `pay`, `cat`, so `calc()` and `homeUI()` filtered out undated entries.
- **Fix:** `save()` calls `window.NcsSync.schedulePush()` directly; bidirectional schema normalisation in `sync.js` preserves `d`, `t`, `pay`, `cat`; added `visibilitychange` wake-up and active-view re-rendering.

### v10.0.0-beta · 2026-10-28 01:30 · Antigravity and Claude
- **Symptom:** the handover had outdated roadmap versions and no explicit auto-sync verification check.
- **Cause:** the v10 release requires strict verification of the `window.save` wrapper to avoid silent sync failures.
- **Fix:** roadmap updated to v10.x; added Rule 37 and the Immediate Action checklist.

### v10.0.0-beta · 2026-10-28 00:25 · Antigravity and Claude
- **Symptom:** the sync pill stayed on "Pending" (yellow) and manual clicks did nothing.
- **Cause:** `sync.js` never notified `setSt()` of success or failure; `isDirty()` stayed true because `S.synced` was bypassed in v2; sync button and refresh handlers returned early without calling `NcsSync`.
- **Fix:** wired `sync.js` to `setSt()` on push and pull success and failure; updated `isDirty()` for v2; delegated manual sync and refresh clicks to `NcsSync.push(true)` and `pull()`.

### v10.0.0-beta · 2026-10-27 23:50 · Antigravity and Claude
- **Symptom:** `SyntaxError: Invalid or unexpected token` at `index.html:830` during boot.
- **Cause:** a corrupted backtick (clipboard formatting) replaced a single quote after `.join('')+'<div...>` on line 830.
- **Fix:** replaced the stray backtick with a standard single quote before `,async()=>`.

### v9.29 · 2026-10-24 23:28 · Antigravity and Claude
- **Symptom:** adjusting the Bkash Personal balance inflated the Nagad balance.
- **Cause:** anchors stored the already-transaction-processed balance for every wallet at date `d`; `wltRun` applied the anchor as a reset and then added all transactions again, double-counting them.
- **Fix:** wallet cards are now a pure manual balance sheet. `S.wManual` stores each balance, `calcWallets()` reads it, `adjustSingleWallet` writes only to `S.wManual[key]`, and a Reset to Zero button was added. No anchor or transaction computation is involved.

### v9.29 · 2026-10-24 23:15 · Antigravity and Claude
- **Symptom:** adjusting a wallet balance repeatedly stacked previous amounts and persisted a wrong total.
- **Cause:** `doSaveWalletOpening` always appended a new anchor to `S.walletDates` without removing an existing anchor for the same date, so `wltRun` and `balanceAtDate` applied both.
- **Fix:** `doSaveWalletOpening` removes any existing anchor for the same date before inserting the new one, so each date holds exactly one anchor.

---

## 9. Native Apps (Android APK and Windows .exe)
*Added 2026-10-19. The PWA is unchanged and still works. The native apps wrap the same files.*

### Build and release
- **CI:** `.github/workflows/build.yml` runs on every upload to `main`. It builds only if `APP_VERSION` has no release yet (tag `v<major>.<minor>.<patch>`, e.g. 9.28.1 becomes `v9.28.1`). If the version is not raised, nothing is built.
- **Authoritative artifacts:** GitHub Actions builds and publishes the APK, Windows installer, and Android live-update bundle. Verify the Actions run for the intended commit/version and its matching GitHub Release. Local `dist/` or `android/app/build/outputs/` files may be stale; do not use them to determine what users can install. A missing local APK or installer is expected and is not a release blocker.
- **Release contents:** `NCS-Accounts-<v>.apk`, `NCS-Accounts-Setup-<v>.exe`, `latest.yml` and `.blockmap` (Windows updater), `www.zip` and `update.json` (Android live update).
- **No edits to `index.html` for native.** `scripts/prepare-www.js` copies the app to `www/` and injects `native/bridge.js` just before `<script src="config.js"></script>`. **If that tag is removed or changed, the build fails on purpose. Keep it.** The workflow runs `npm run prepare-www` (`node scripts/build.js && node scripts/prepare-www.js`), compiling `/src` into `index.html` and `www/`.

### Platforms
| | Android | Windows |
|---|---|---|
| **Stack** | Capacitor 8 + `@capgo/capacitor-updater` (manual mode) | Electron 44, NSIS per-user installer, `electron-updater` from GitHub Releases |
| **Updates** | On start and on resume (max once per 30 min), `bridge.js` reads `releases/latest/download/update.json`, downloads `www.zip`, calls `next()` and shows a "Restart now" bar. A bundle that never calls `notifyAppReady()` is rolled back by the plugin | From GitHub Releases |
| **Extras** | `bridge.js` supplies `navigator.share`, blob downloads (cache, then share sheet) and `window.print` (custom `NativePrint` plugin using Android PrintManager) | App is served from `app://ncs/`. Unsigned, so SmartScreen warns on first install |

### Operations
- **Service worker:** switched off in both native apps by `bridge.js` (files are bundled). Still bump the `sw.js` cache per Rule 1 for the PWA.
- **Storage:** native apps have their own `localStorage`, separate from the PWA. A new device connects with the shop passphrase and syncs from the Sheet.
- **Manual APK install is needed for:** a new Android permission, a new Capacitor plugin, or a new icon. Web code changes never need it.
- **Signing key:** GitHub secrets `ANDROID_KEYSTORE_B64` and `ANDROID_KEYSTORE_PASSWORD` (alias `ncs`). The owner keeps the backup. If it is lost, the phone app must be uninstalled and reinstalled once.
- **Not yet verified on real devices:** Android build in CI, APK install and live update, camera scan in the APK, print dialog on Android, Windows installer and auto-update. The Windows app was launched and rendered only under a virtual display.
- **Sound (v9.22.2):** uses the standard Web Audio API, which works in the Android WebView and Electron. On Android, sounds triggered by background sync can be blocked if no recent tap occurred; that is an OS limit, not a bug. Audio is disabled entirely under reduced motion by design. If sound still fails in the native Android app, add `android:hardwareAccelerated="true"` to the WebView (already the Capacitor default) and call `webView.getSettings().setMediaPlaybackRequiresUserGesture(false)` in the Android host to remove the gesture requirement for programmatic playback.
