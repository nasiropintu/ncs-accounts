# Phase 0 — Baseline and Reproduction Record

**Captured:** 2026-12-14 (Asia/Dhaka)  
**Purpose:** Establish the source/build baseline and owner decisions before making risk-related application changes.

## Source baseline

- Repository branch: `main`, tracking `origin/main`.
- Baseline commit: `0f83067af7701771ec811079593bebd52173dad9` (`Improve Android update diagnostics`, 2026-12-14).
- Source/package version: `11.30.18`.
- Android metadata: version `11.30.18`, versionCode `113018`.
- Service worker cache: `ncs-v115`.
- Initial Git status: no tracked modifications; the previously prepared `UI_UX_FIX_DEVELOPMENT_PLAN.md` was untracked. No app source files were modified for this baseline.
- Version metadata check: `npm run check:versions` passed (`11.30.18`, `ncs-v115`). This is a metadata consistency check, not a test-suite run.

## Phase 1 implementation after baseline capture

- Security fix is prepared as candidate `11.30.19` (`versionCode 113019`, cache `ncs-v116`). It requires the selected active account's PIN on header role/account changes and removes the Manager-to-Admin mapping.
- `npm run build` compiled the current source into `index.html`; `npm run check:versions` passed for `11.30.19` / `ncs-v116`.
- The code has not been exercised in a disposable app instance, no test suite has been run, and no GitHub Actions run has occurred. Treat this as an unverified release candidate until CI and the role acceptance cases pass.

## Build and release source of truth

- The project builds Android APKs, Windows installers, and Android live-update bundles through GitHub Actions (`.github/workflows/build.yml`).
- Local `dist/` and `android/app/build/outputs/` files are not the release baseline; they may be stale or absent. This baseline does not require or claim a local native build.
- For a future release, verify the GitHub Actions run for the intended commit/version, its test/build/signature gates, and the artifacts published on the matching GitHub Release.

## Authorization-flow observation

The app already has staff-ID/role plus PIN login. In the reviewed header click handler, selecting a role changes `U.role` directly without PIN verification. The `Manager` header option is mapped to `admin`, and the handler rewrites the active name to the selected role label. This is stronger evidence than a generic role-menu concern: the header can change authorization state and discard the signed-in staff identity in client state.

**Owner decision:** every role/account switch requires PIN verification. Authenticate the selected staff identity and its PIN; do not use a shared role-only PIN or turn the current user into a different role by changing labels.

## Stock policy

**Owner decision:** tracked items below available stock may be sold only through an Admin override, with a required reason. Checkout must recheck stock immediately before save. The reason and override must be recorded in the audit trail. Untracked/custom items are outside this stock check.

## Header reproduction evidence

The two supplied screenshots are retained as the initial reproduction evidence:

1. At narrow width, the date-range pills extend beyond the visible right edge while the role menu is open.
2. The prayer-times panel is open while Home period controls overlap its lower content.

These establish visible layout defects. Their precise CSS/layout root cause and behavior at other sizes remain unverified. The screenshots alone do not show whether the same overlap occurs with keyboard navigation or other themes.

## Safety and outstanding baseline items

- No live shop database or local app data was opened, exported, restored, or modified.
- No disposable non-production app instance or verified backup was available in this workspace. A real data export must be taken from a designated test copy before exercising restore, POS, or financial flows; do not use live shop data for destructive checks.
- No runtime/device test or test suite was run. No GitHub Actions workflow run or release artifact was checked as part of this Phase 0 source baseline.
- Keep the source checkpoint at the recorded commit. The untracked planning/baseline Markdown files should be reviewed and committed together only when the owner wants them versioned; do not mix them into a product release without review.

## Phase 0 exit status

| Item | Status |
|---|---|
| Record source, package, native, and cache versions | Complete |
| Check version metadata consistency | Complete |
| Inspect current role/PIN code path | Complete; privilege-changing header path confirmed |
| Record role-switch policy | Complete; PIN required every switch |
| Record tracked stock-short policy | Complete; Admin override plus required reason |
| Record screenshot layout defects | Complete from supplied screenshots; runtime reproduction pending |
| Verify non-production data export/recovery copy | Pending availability of a designated test copy |
| Runtime role/POS/restore reproduction | Pending a disposable test instance/device |

**Next:** Validate the v11.30.19 role-switch candidate through GitHub Actions and role/PIN acceptance cases in a disposable copy. Before exercising stock or restore paths in later phases, verify the backup/recovery path without touching live shop records.
