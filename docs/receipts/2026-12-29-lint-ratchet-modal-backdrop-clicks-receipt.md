# Receipt — Lint ratchet burn-down: modal backdrop clicks and Interview report Escape handler

**Date:** 2026-12-29
**Branch:** `dev` (local only; not pushed)
**Plan items:** §18.3 N-09 lint ratchet; §10.2 UI receipt; §19.2 (owner approved 2026-12-29)
**Feature ID:** n/a (governance lint ratchet; protects all UI features; `UI-OVERLAY-01` v1 Approved, `UI-SHELL-01` v1 Approved, `UI-ANALYTICS-01` v1 Approved, `UI-CARD-01` v1 Approved)

```text
Feature ID: n/a (lint ratchet §18.3 N-09; protects all UI features)
Behavior change: none user-visible. Eight modal/panel/backdrop click patterns now close only when the click target is the backdrop itself (event.target === event.currentTarget), removing the inner panels' stopPropagation click handlers (HelpSupportModal, InviteFriendsModal, MobileMenuOverlay, NotificationsPanel, RightPanel unfinished-interview dialog, SubscriptionModal, HelpPopover mobile sheet, ProgressReportViewer). In ProgressReportViewer the role="dialog", aria-modal and aria-labelledby moved from the outer fixed wrapper to the inner section panel and the wrapper became role="presentation". InterviewReportContent keeps the same guarded Escape behavior through a useCallback close and a native keydown listener on the section ref instead of inline JSX onKeyDown. Clicking inside panels still does nothing, clicking the dimmed backdrop still closes, Escape still closes. No visual, layout, copy, focus, announcement, theme, locale or RTL change.
Files changed:
  - src/components/HelpSupportModal.tsx
  - src/components/InviteFriendsModal.tsx
  - src/components/MobileMenuOverlay.tsx
  - src/components/NotificationsPanel.tsx
  - src/components/RightPanel.tsx
  - src/components/SubscriptionModal.tsx
  - src/components/help/HelpPopover.tsx
  - src/components/reports/ProgressReportViewer.tsx
  - src/components/cards/report/InterviewReportContent.tsx
  - eslint.config.js (remove click-events-have-key-events and no-noninteractive-element-interactions ratchet overrides so the recommended configs enforce them)
  - tests/governance/ui-lint-baseline.json (remove those two rules; no-static-element-interactions 3 -> 2)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-29-lint-ratchet-modal-backdrop-clicks-receipt.md (this file)
Tests added/updated: none added; existing modal, RTL overlay, help popover, progress report viewer and interview report card suites protect click/Escape behavior.
Red evidence (test failed before):
  Before the edits, the eslint.a11y.config.js scan reported click-events-have-key-events: 9, no-noninteractive-element-interactions: 9, no-static-element-interactions: 3 at:
    HelpSupportModal.tsx:157, InviteFriendsModal.tsx:194, MobileMenuOverlay.tsx:57, NotificationsPanel.tsx:95,
    RightPanel.tsx:1088, SubscriptionModal.tsx:29, help/HelpPopover.tsx:263, reports/ProgressReportViewer.tsx:82 and :90,
    cards/report/InterviewReportContent.tsx:209.
Green evidence (commands + result):
  - npx eslint src -> exit 0 with click-events-have-key-events and no-noninteractive-element-interactions enforced.
  - node scripts/check-ui-lint-ratchet.mjs -> UI lint ratchet OK (189 files; jsx-a11y rules 2; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).
  - npm run typecheck:test -> exit 0.
  - Focused 11 test files (HelpSupportModal, MobileMenuOverlay, RightPanel, RtlOverlays, HelpPopover, HelpPopoverBehavior, HelpPopoverDesktop, HelpPopoverMobile, ProgressReportViewer, InterviewReportCard, ReportDetails) -> 11 files / 105 tests passed.
  - npx vitest run src/components -> 66 files / 537 tests passed (171.69s).
  - npm run verify:governance -> exit 0: design tokens/catalogue/traceability up to date; feature registry 19 features / 271 mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; UI lint ratchet OK (189 files; jsx-a11y rules 2); 10 governance files / 60 tests passed.
  - npm run build -> exit 0 (built in 38.99s).
Coverage delta: none (no new tests; existing suites pass)
Risk / rollback: low; behavior-preserving click/Escape wiring and role relocation covered by existing suites; rollback is git revert of this commit.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, this receipt.
```

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-OVERLAY-01` v1 (Approved, reviewed 2026-12-27; scenarios `MOD-04`–`MOD-08`, `HDR-01`–`HDR-04`, `LFT-05`, `A11Y-01`, `CRD-42`), `UI-SHELL-01` v1 (Approved; `HDR-01`–`HDR-04`, `A11Y-02`), `UI-ANALYTICS-01` v1 (Approved; `RGT-05`, `LFT-01`–`LFT-05`), `UI-CARD-01` v1 (Approved; `CRD-33`, `CRD-34`, `CRD-42`).
- **Change class:** C1 (conformance) — owner-approved behavior-preserving handler refactor.
- **Component contracts followed:** `docs/ui-spec/specs/overlays.md`, `docs/ui-spec/specs/shell.md`, `docs/ui-spec/specs/analytics-reports.md`, `docs/ui-spec/specs/card-system.md`, `docs/ui-spec/05-accessibility-contract.md`.
- **Components reused:** `HelpSupportModal`, `InviteFriendsModal`, `MobileMenuOverlay`, `NotificationsPanel`, `RightPanel`, `SubscriptionModal`, `HelpPopover`, `ProgressReportViewer`, `InterviewReportContent`; no component, variant or token added.
- **Scenario IDs:** `UI-OVERLAY-01` (`MOD-04`–`MOD-08`, `HDR-01`–`HDR-04`, `LFT-05`, `A11Y-01`, `CRD-42`), `UI-SHELL-01` (`HDR-01`–`HDR-04`, `A11Y-02`), `UI-ANALYTICS-01` (`LFT-01`–`LFT-05`, `RGT-05`), `UI-CARD-01` (`CRD-33`, `CRD-34`, `CRD-42`), exercised through the focused suites and full components run; no scenario behavior changed.
- **Viewports / themes / locales run:** no browser run needed; markup structure and classes are unchanged except ProgressReportViewer role attributes on wrapper vs panel; light/dark/RTL unaffected (RtlOverlays suite passed).
- **Before / after screenshots:** none; no visual change. Geometry proof: no class, size, spacing or layout change; ProgressReportViewer wrapper/panel classes unchanged, only role/aria attributes moved from wrapper div to inner section; HelpSupportModal/InviteFriendsModal/NotificationsPanel/etc. outer class strings unchanged.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** `click-events-have-key-events` and `no-noninteractive-element-interactions` enforced at 0; `no-static-element-interactions` lowered 3 → 2; ProgressReportViewer keeps the same dialog role/name (moved to the panel); InterviewReportContent keeps the same Escape behavior and section region semantics.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** jsx-a11y rules 4 → 2; `click-events-have-key-events` 9 → 0 (removed); `no-noninteractive-element-interactions` 9 → 0 (removed); `no-static-element-interactions` 3 → 2.
- **Deviations and approved exceptions:** none.
- **Untested combinations:** Firefox and WebKit; screen-reader manual pass.

## Coverage delta

None.

## Risk / rollback

Low. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Remaining ratchet baseline

- jsx-a11y 4 across 2 rules: `label-has-associated-control` 2 (`HelpSupportModal.tsx:317`, `RightPanel.tsx:728`), `no-static-element-interactions` 2 (`activity/ActivityExitDialog.tsx:48`, `cards/CardStage.tsx:101`).
- `windowConfirm` 1 (`RightPanel.tsx:520`); `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`).
