# NCS Accounts — UI/UX and Risk Fix Development Plan

**Basis:** Whole-app UI/UX audit supplied for v11.30.18, current repository source review, and the two supplied header screenshots.  
**Status:** Phase 1–3 changes are implemented in source candidate v11.30.24; runtime acceptance and GitHub Actions release verification remain pending. Phases 4–5 remain planned.
**Goal:** Resolve confirmed authorization, persistence, and usability risks in small, reviewable releases while preserving accounting behavior and existing shop data.

## 1. Planning decisions

The audit is a static review, not a runtime validation. Its strongest source-backed findings should be addressed first. Items involving accounting policy must not change until the owner chooses the intended behavior. The screenshots add two visible narrow-screen header defects: clipped date-range controls and overlap between the prayer-time panel and period controls.

### Priority definitions

- **P0 — Security:** unauthorized access or privilege escalation is plausible from the current implementation.
- **P1 — Data/action integrity:** a user can commit a consequential action without adequate persistence or a clear policy decision.
- **P2 — Usability/accessibility:** recurring friction, unclear scope, or responsive/keyboard problems.
- **P3 — Consistency:** localization, grouping, or documentation alignment.

The priorities below are adjusted from the report where its evidence or impact did not support the original rating.

## 2. Work plan

### Phase 0 — Establish safe baseline and reproduce

**Purpose:** Ensure fixes can be reviewed and tested without risking shop records.

**Work:**

1. Record the exact app version, commit, Android package/build version, and desktop build being reviewed.
2. Preserve a clean source checkpoint and a verified export from a non-production/test copy before modifying data-sensitive paths.
3. Reproduce the two screenshot issues at the same narrow viewport and record the affected controls.
4. Confirm current role/PIN behavior and decide which roles are allowed to change a session role.
5. Record the intended stock-short sale policy: block, admin override with reason, or permit negative stock with an explicit warning.

**Owner decisions recorded for this project:** switching roles requires PIN verification every time; a tracked item below available stock may be sold only with an Admin override and a reason. For role switching, the implementation should authenticate a real staff account (identity plus its PIN), not just ask for a generic role PIN or relabel the current user.

**Exit gate:** Baseline is reproducible; role and stock policies are written down. No accounting model changes are made in this phase.

### Phase 1 — Close the role escalation path (P0)

**Implementation status:** Header PIN-gating is implemented in source candidate v11.30.19. Runtime acceptance checks and GitHub Actions release verification are still pending; do not mark this phase release-complete until those gates pass.

**Finding:** The shared role selector directly changes the client role state, while administrative UI is gated by that state.

**Implementation approach:**

1. Treat the signed-in staff identity and its authorized role as the source of truth; a presentation control must not grant a role.
2. Make a role choice select an actual active account in that role, then verify that account's PIN before replacing the session identity. Record the successful switch.
3. Check authorization in privileged action handlers as well as hiding privileged navigation. Do not rely on the header menu or tab visibility as the security boundary.
4. Review role restoration from session storage so a stored role cannot elevate a new or lower-privilege session.
5. Preserve a clear way for the owner to recover access, and document the selected role-switch policy.

**Acceptance criteria:**

- Cashier, Accountant, and Stock manager sessions cannot enter Admin through the header without a valid Admin PIN.
- The header exposes only real app roles; no menu option maps a lower role to Admin.
- Incorrect PINs retain the current identity and use the existing failed-PIN lockout.
- Admin-only actions reject unauthorized callers at the action boundary.
- A legitimate account switch has an explicit identity/role indicator and is recorded in the audit log.
- Existing role menus, PIN login, offline use, and staff flows still behave as intended.

**Release gate:** Review the role policy and recovery path; exercise each role and unauthorized action path in a disposable copy; confirm GitHub Actions passes and publishes the intended version before releasing.

### Phase 2 — Make consequential data actions reliable (P1)

**Implementation status:** Phase 2A–2C are implemented in source candidate v11.30.20. Runtime acceptance on a disposable copy and GitHub Actions release verification remain pending.

#### 2A. Restore persistence and recovery

**Finding:** Restore announces success after calling `save()` without waiting for its result; the pre-restore recovery point is not clearly durable.

**Implementation approach:** validate the backup, show its date/version and the important collections it replaces, preserve a verified pre-restore copy, await persistence, and redraw only after confirmed success. On failure, retain the current state and give a recovery message. The recovery copy is downloadable from Settings.

**Acceptance criteria:** malformed backups cannot replace live state; preview describes the replacement; failed save never produces a success message; successful restore survives a fresh launch and the prior data can be recovered.

#### 2B. Apply the approved stock-short policy

**Finding:** The cart marks oversold tracked products, but checkout records the sale without a final availability check.

**Implementation approach:** recheck stock at checkout and immediately before writing the bill to account for stale cart state. Per the Phase 0 owner decision, Admin can proceed only after recording a required reason. Save shortage quantities and approval details with the bill and audit log.

**Acceptance criteria:** no tracked sale bypasses the approved policy; warning and final decision show accurate quantities; repeated/stale checkout cannot evade the check; stock movement and invoice totals remain consistent.

#### 2C. Clarify Accounts date scope (P1/P2)

**Finding:** Date-filtered rows may be shown while headline totals continue to describe the selected day.

**Implementation approach:** keep selected-day cashbook figures explicitly labeled as daily. When a range filter is active, display the active range and row count; add filtered-period totals only if their accounting meaning is defined and reconciled.

**Acceptance criteria:** a user can tell which date scope applies to each total and to the visible rows; clearing filters restores the expected day view; calculations are unchanged.

### Phase 3 — Repair narrow-screen header and navigation (P2)

**Implementation status:** Phase 3A–3C are implemented in source candidate v11.30.23. Visual acceptance at 320–380 px, landscape, desktop keyboard-only review, glass-theme review, and GitHub Actions release verification remain pending.

#### 3A. Header screenshots

**Observed:** At narrow width, date-range pills are clipped. In the screenshots, the account selector and prayer card can appear behind dashboard cards.

**Implementation approach:** keep the role/shop control and essential header actions reachable; wrap dashboard date controls into a responsive grid on narrow screens. On touch devices, open the full prayer schedule dialog from the prayer control and suppress the smaller hover preview that covered the period filters.

**Acceptance criteria:** at 320–380 px, no essential header/date option is clipped; prayer content and period controls do not cover each other; opening/dismissing the role and prayer menus does not trap or obscure page interaction; verify portrait and landscape plus desktop layout.

#### 3B. Desktop navigation keyboard access

**Finding:** Desktop navigation expands labels on pointer hover, with no matching focus-triggered expansion in the reviewed CSS.

**Implementation approach:** keep the desktop navigation rail compact on hover and keyboard focus so it does not expand over dashboard cards. Retain native tab titles, accessible names, visible focus, a selected-page marker independent of color, and add glass surfaces for both glass themes.

**Acceptance criteria:** keyboard-only users can activate every destination and identify it through its accessible name; focus and selected states remain visible in all supported themes without opening a wide panel over page content.

#### 3C. POS mobile task order

**Finding:** The cart precedes search and product browsing in document order, which may require repeated scrolling on a phone.

**Implementation approach:** collapse POS cart lines by default on phone widths, retaining the item count, total and single Charge action. Add a Review cart / Hide cart control so staff can inspect and edit the full cart before charging. Keep this change within presentation behavior.

**Acceptance criteria:** users can search, add items, review the full cart, and charge without hidden controls or ambiguous duplicate Charge actions.

### Phase 4 — Clarify financial workflows only after policy review (P1/P2)

These changes need owner decisions and reconciled examples before implementation.

1. **Cash adjustment:** the generic “Adjustment (±)” entry may need explicit short/extra direction and before/after preview. The separate cash-count workflow already labels “Cash short” and “Extra cash”; do not redesign that workflow as if it lacked direction.
2. **Borrow/Lend:** existing labels already explain “we owe” and “they owe.” Validate mixed histories and reminder eligibility; only change calculations or labels if concrete scenarios demonstrate confusion or incorrect balances.
3. **Wallet bulk edit:** show each wallet’s current value, proposed value, and delta before saving. Keep reason capture and audit logging.

**Acceptance criteria:** documented example cases reconcile with current ledger/cash rules; UI wording maps to the approved model; no balance calculation changes are bundled into a visual-only release.

### Phase 5 — Routine UX, consistency, and accessibility (P2/P3)

Deliver as individually reviewable improvements after the risk fixes:

- Product entry: field-level validation, deliberate zero-price handling, normalized duplicate-barcode feedback, and disambiguation when a search has multiple matches.
- Mobile transaction tables: prioritize key fields in a compact row/card while retaining complete details and desktop/print output.
- Home dashboard: label selected-period, today, last-seven-days, and current-balance scopes; localize primary labels and empty states.
- Date-filter icons: use the same minimal outline SVG style as the navigation tabs. Implemented for Overview period filters in v11.30.23.
- More section: group tools by user goal and identify role-restricted actions.
- Diagnostics and force logout: disclose impact and what data will be copied/shared before the action.
- Themes: confirm the supported theme set, then align UI and handover documentation.

**Acceptance criteria:** English/Bengali labels are consistent; key controls work at phone and desktop widths; keyboard focus and status feedback are perceivable; no data, sync, or calculation semantics change unintentionally.

## 3. Release strategy

Keep future phases in separate changesets where practical. The current v11.30.24 candidate carries forward the prepared Phase 1 and Phase 2 changes together with Phase 3; validate all three phases before releasing this cumulative candidate.

1. **Security release:** Phase 1 only.
2. **Data-action release:** Phase 2A–2C under the approved Admin-with-reason stock policy; keep Accounts calculations unchanged.
3. **Responsive UI release:** Phase 3, including screenshot header issues.
4. **Financial clarity release:** Phase 4 after owner decisions and reconciled examples.
5. **UX/accessibility release:** Phase 5 in small screens of work.

For each release, update the app version/changelog, preserve backward compatibility with existing shop data, and publish only after the relevant acceptance checks pass. GitHub Actions (`.github/workflows/build.yml`) is the authoritative builder: verify its run against the intended commit/version, all relevant gates, and the attached artifacts on the matching GitHub Release. Local native build outputs may be stale or absent and are not used as the release baseline. Keep sync and OAuth changes out of scope unless a specific finding requires them.

## 4. Verification checklist

Before a release containing a change, verify the relevant path in a disposable copy with representative data:

- Role behavior across Admin, Stock manager, Cashier, and Accountant, including direct action attempts and session restoration.
- Restore with valid, malformed, and persistence-failure cases; confirm recovery and reload behavior.
- Stock-short checkout for tracked and untracked products under the approved policy.
- Accounts selected-day totals with no filter, one-day filter, and multi-day filter.
- Header at narrow portrait/landscape widths, prayer panel open, role menu open, and keyboard focus.
- POS long cart and product search at touch widths.
- Cash, Borrow/Lend, and wallet examples against agreed expected balances before changing financial copy or behavior.
- Offline launch, normal local save, and existing Google Sheets sync after affected releases.

The checks above are planned gates; this plan does not claim they have been run.

## 5. Out of scope until separately approved

- Changing cash, ledger, debt, stock valuation, or wallet calculation rules.
- Removing existing records or changing backup compatibility.
- Changing Google OAuth, Apps Script, sync protocol, or release credentials.
- Broad redesign or migration of the app architecture.

## 6. Source references

- Supplied audit: `NCS Daily Accounts v11.30.18 — Whole-app UI_UX audit and proposal...md`.
- Role switch: `src/js/09-mgmt.js` and `src/markup/app.html`.
- POS stock/cart: `src/js/07-pos-products.js`.
- Accounts filters and restore: `src/js/03-accounts.js`.
- Header and responsive styling: `src/markup/app.html` and `src/styles/main.css`.
- Existing project constraints and release notes: `HANDOVER.md`, `IMPLEMENTATION_PLAN.md`, and `AUDIT_REPORT.md`.
