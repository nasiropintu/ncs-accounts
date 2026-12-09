# NCS Accounts — Code Audit Report

**Repository:** `nasiropintu/ncs-accounts`  
**Audited checkout:** `main` at `92fd9e7` (`v11.27.2`)  
**Date:** 2026-12-09  
**Scope:** Static review of application source, local persistence, sync merge logic, Google Apps Script template, Electron shell, build/release configuration, and audit documentation.

## Executive summary

The project has a useful modular source layout, role PINs use salted PBKDF2 hashes, encrypted backup support is present, Electron disables renderer Node integration, and the server template serializes writes with a script lock. The review also found defects that can cause financial or operational data loss and a few security/documentation gaps that should be resolved before relying on the app for critical records.

The most urgent fixes are to make persistence report success only after a confirmed durable write, repair conflict merging for day-close state, and remove token-bearing GET fallbacks. The report is based on source inspection; runtime tests, a live Apps Script deployment, packaged-app checks, and device testing were not performed.

## Findings

### A-01 — Save can report success when IndexedDB write fails — fixed in this change

**Severity: Critical — data integrity**  
**Location:** `src/js/01-core.js`, `persist()` around lines 165–180.

If `localStorage.setItem()` throws, the code starts `NcsDB.set(KEY, S)` without awaiting its result, then returns `NcsDB.isSupported()`. That only confirms the browser exposes IndexedDB; it does not confirm the write succeeded. Callers can therefore show a successful save and continue while the only attempted durable write is rejected (quota, transaction failure, or storage denial).

**Change:** Persistence now awaits IndexedDB transaction completion when localStorage rejects the write. It returns failure and displays a persistent warning if neither store confirms the write. POS checkout, cashbook entry, day status, wallet adjustments, sensitive setup, and PIN changes now wait for that result and reverse the affected change when confirmation fails. The IndexedDB mirror also resolves only after transaction completion.

### A-02 — Sync merge can undo a day reopening and overwrite wallet corrections — fixed in this change

**Severity: Critical — financial data integrity**  
**Location:** `src/js/04-sync-handlers.js`, `mergeState()` around lines 3–19.

On equal epochs, the day merge sets `closed` to `a.closed || b.closed`. If one device has an old closed marker and another admin reopens the day, the old marker wins because the reopened state has no tombstone or version. The merged device can close the day again and push that state back. In the same merge, `walletDates` chooses the remote item for a date regardless of update time, and `wManual` unconditionally copies every remote value over local values. Concurrent edits can silently replace a newer wallet correction.

**Change:** Modified day rows, dated wallet openings, and individual manual wallet balances now receive monotonic revisions. Same-epoch merges choose the newer revision and use stable tie-breaking. Reopening stores `closed: null`, so an older closed marker cannot reappear. Conflict-focused tests against the actual merge function remain a follow-up.

### A-03 — Sync credentials still travel in URL query strings

**Severity: High — credential exposure**  
**Location:** `src/js/03-accounts.js`, `getRemote()` around lines 782–800; `importPos()` and `importCatalog()` around lines 830–875.

The preferred request uses POST, but compatibility fallbacks put both `key` and `token` in GET query parameters. Query strings can be retained in proxy, hosting, and diagnostic logs. This contradicts the release notes and setup guidance that describe the protocol as POST-only.

**Fix:** Remove GET fallback for authenticated operations and require the current POST-capable Apps Script deployment. Show a clear upgrade error for older backends. If compatibility is unavoidable, use a narrowly scoped one-time exchange that does not put the long-lived token in the URL.

### A-04 — Electron file serving uses a prefix check instead of path containment

**Severity: High — local file exposure**  
**Location:** `electron/main.js`, `protocol.handle('app')` around line 185.

The handler normalizes a path and checks `file.startsWith(WWW)`. A sibling directory whose name starts with the same `www` prefix can pass this check after path traversal. The path is derived from renderer-controlled URL input. This is not a path-boundary check.

**Fix:** Resolve the requested path with `path.resolve`, compare it to the resolved `WWW` directory using `path.relative`, and reject absolute paths, `..` escapes, and paths outside the directory. Also reject symlinks that resolve outside the app resource tree. Apply equivalent checks to any path-based file handlers.

### A-05 — Selected-video handler can read arbitrary local video paths

**Severity: Medium — local privacy / Electron hardening**  
**Location:** `electron/main.js`, `/localvideo` handling around lines 122–157.

The custom protocol accepts any absolute path supplied as a query parameter if it exists and has a video extension. The picker UI suggests intended use, but the protocol itself does not enforce that the path was selected by the user. A renderer compromise could read and stream other video files available to the Windows account.

**Fix:** Keep an allowlist of paths returned by the native picker (or issue opaque handles for selected files), and permit streaming only for those paths. Validate the resolved path and file type before opening it.

### A-06 — Test suite validates copied logic rather than production implementation

**Severity: Medium — release confidence**  
**Location:** `tests/helpers.js`, `tests/sync-conflict.test.js`, and other tests; `SETUP.md` and `HANDOVER.md` claims.

The test helpers explicitly say their logic is copied from source and must be manually kept in sync. The sync conflict tests reimplement `Code.example.gs` and client decisions instead of importing/executing those production functions. The test count and success claims in docs therefore do not establish that the shipped implementation follows the modeled behavior. In particular, the current day/wallet merge defects are outside those copied tests.

**Fix:** Extract pure business and merge functions into modules imported by both the app and tests. Add integration tests for persistence fallback, two-device same-day close/reopen, simultaneous wallet edits, conflict recovery, and backup restore. Make CI test the same implementation used to build the app.

### A-07 — Handover and setup documentation disagree with the checkout

**Severity: Low — maintenance/release error risk**  
**Location:** `HANDOVER.md` first-page version/cache metadata and multiple stale architecture sections; `NCS_APPLICATION_GUIDE_AND_IMPROVEMENT_PLAN.md`; `SETUP.md`.

The checkout is `v11.27.2` with service-worker cache `ncs-v91`, while `HANDOVER.md` identifies `v11.21.0` / `ncs-v89`. The handover and application guide also describe older delta-sync and 12-sheet mirror designs that conflict with the current whole-state `stateOut()` / `applyRemote()` flow. This can lead operators to follow obsolete setup, recovery, or release procedures.

**Fix:** Update the handover’s current version/cache and architecture sections from the current source. Mark superseded setup instructions clearly or remove them. Add a CI consistency check for app version, package version, service-worker cache, and documented current version.

## Recommended order

1. A-01 and A-02 have been addressed in the current changes; build validation is pending.
2. Remove credential-bearing GET fallbacks (A-03) and harden both Electron path checks (A-04/A-05).
3. Connect tests to production logic and update the documentation (A-06/A-07).

## Positive controls observed

- PIN records use per-record salts and PBKDF2-SHA-256 with 210,000 iterations in the current PIN flow.
- Electron uses `contextIsolation: true`, `nodeIntegration: false`, and a sandboxed renderer.
- The Apps Script template uses `LockService` around pushes and escapes formula-like cell values in the human-readable sheets.
- Password-protected backups use AES-GCM with a random salt/IV and PBKDF2 key derivation.
- Release workflow scopes write permission to the release job, runs the repository test command, and treats APK signature verification as a required step.

## Audit limits

This was a static code audit of the checked-out source. No test suite or build was run, no live Apps Script endpoint or real credentials were available, and no packaged Windows/Android binaries were exercised. Findings about runtime exploitability should be confirmed in a controlled environment before release.
