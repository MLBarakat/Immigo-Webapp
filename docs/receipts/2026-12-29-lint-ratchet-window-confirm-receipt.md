# Receipt — Lint ratchet burn-down: `window.confirm` replaced by inline clear confirmation on collapsed RightPanel

**Date:** 2026-12-29
**Branch:** `dev` (local only; not pushed)
**Plan items:** §18.3 N-09 lint ratchet; §10.2 UI receipt; §19.2 (owner approved option 1 on 2026-12-29)
**Feature ID:** n/a (governance lint ratchet; protects all UI features; `UI-OVERLAY-01`, `UI-A11Y-01` v1 Approved)

```text
Feature ID: n/a (lint ratchet §18.3 N-09; protects all UI features)
Behavior change: owner-approved visible flow. Clicking the Clear trash icon on the collapsed right rail now expands the RightPanel and opens the existing in-panel clear-confirmation group (role="group" with clearConfirmTitle, clearConfirmMessage, confirmClear and cancel copy already translated in all 4 locales) instead of the browser's native window.confirm popup. Confirming calls onClearSession as before; Cancel or Escape closes the group and returns focus to the Clear button; the empty-conversation and request-in-flight disabled states are unchanged. Expanded panel behavior and copy are unchanged; the existing Cancel focus return now runs in an effect after the Clear button re-mounts. No new copy, colors, components, tokens, layout classes or locales.
Files changed:
  - src/components/RightPanel.tsx (collapsed Clear expands panel + shows inline confirmation; focus-restore ref/effect)
  - src/components/__tests__/RightPanel.test.tsx (2 new tests for collapsed clear flow and cancel focus return; restore mocks in afterEach)
  - tests/governance/ui-lint-baseline.json (windowConfirm 1 -> 0)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-29-lint-ratchet-window-confirm-receipt.md (this file)
Tests added/updated: 2 new tests in RightPanel.test.tsx:
  - expands the panel and shows the inline clear confirmation instead of window.confirm (asserts onToggleCollapse called, onClearSession not called, window.confirm not called, confirmation visible after expand, confirm clears);
  - cancels the expanded confirmation and returns focus to Clear (asserts onClearSession not called, group gone, activeElement is Clear button).
Red evidence (test failed before):
  npx vitest run src/components/__tests__/RightPanel.test.tsx -t "collapsed clear confirmation" failed 2 tests (2 failed): the collapsed Clear click did not call onToggleCollapse (it called window.confirm), and after expanding the inline confirmation never appeared (no Cancel button found). Both fail for the missing approved behavior.
Green evidence (commands + result):
  - npx eslint src -> exit 0.
  - node scripts/check-ui-lint-ratchet.mjs -> UI lint ratchet OK (189 files; jsx-a11y rules 0; buttonNoType 0/0; windowConfirm 0/0; windowAlert 0/0; physicalDirectionClass 2/2).
  - npm run typecheck:test -> exit 0.
  - Focused npx vitest run src/components/__tests__/RightPanel.test.tsx src/components/__tests__/PanelHeaders.test.tsx src/components/__tests__/RtlOverlays.test.tsx -> 3 files / 65 tests passed (RightPanel 42, PanelHeaders 19, RtlOverlays 4).
  - npx vitest run src/components -> 66 files / 539 tests passed (234.30s; +2 tests from the new RightPanel cases).
  - npm run verify:governance -> exit 0: design tokens/catalogue/traceability up to date; feature registry 19 features / 271 test mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; UI lint ratchet OK (189 files; windowConfirm 0/0); 10 governance files / 60 tests passed.
  - npm run build -> exit 0 (built in 35.61s).
Coverage delta: +2 tests / +2 assertions groups in RightPanel.test.tsx; no other coverage change.
Risk / rollback: low; reuses the already-approved inline confirmation and 4-locale copy; visible change is the panel expanding instead of a browser popup; rollback is git revert of this commit.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, this receipt.
```

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-OVERLAY-01` v1 (Approved, reviewed 2026-12-27; scenarios `LFT-05`, `A11Y-01`), `UI-A11Y-01` v1 (Approved; scenario `A11Y-01`). The clear confirmation is specified in `overlays.md` as an inline `role="group"` inside the Controls section, not an overlay.
- **Change class:** C1 (conformance) — owner-approved visible flow reusing the approved inline group; no spec/token/component change.
- **Component contracts followed:** `docs/ui-spec/specs/overlays.md` (RightPanel clear-confirmation group, Escape handling, focus behavior), `docs/ui-spec/05-accessibility-contract.md`.
- **Components reused:** `RightPanel` inline confirmation `role="group"` with existing keys `workspace.right.clearConfirmTitle`, `workspace.right.clearConfirmMessage`, `workspace.right.confirmClear`, `workspace.right.cancel`; no component, variant, token or copy added.
- **Scenario IDs:** `UI-OVERLAY-01` (`LFT-05`, `A11Y-01`), `UI-A11Y-01` (`A11Y-01`), exercised by the focused `RightPanel`, `PanelHeaders`, `RtlOverlays` suites and the full component suite; existing scenario behavior extended for the collapsed-rail entry point.
- **Viewports / themes / locales run:** unit/DOM tests run in en-US; dark, RTL and the other 3 locales use the same existing group, existing translated keys and logical layout classes, with `RtlOverlays` passing. No browser/visual run for this item.
- **Before / after screenshots:** none captured. Visible change: collapsed rail Clear now expands the panel to show the existing red confirmation box instead of the browser `window.confirm` popup. The box's markup, size, color classes and copy are unchanged.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** in-page heading/message group with existing `useFocusTrap`, Escape cancel, focus return to Clear (covered by new test); `window.confirm` removed. `windowConfirm` ratchet 1 → 0.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** `windowConfirm` 1 → 0; remaining baseline `physicalDirectionClass` 2 only; jsx-a11y rules 0.
- **Deviations and approved exceptions:** none; the collapsed-rail entry point now expands the panel, as explicitly approved by the owner on 2026-12-29.
- **Untested combinations:** browser/E2E click-through of the collapsed rail; Firefox and WebKit; screen-reader manual pass; visual screenshot review.

## Coverage delta

+2 tests in `RightPanel.test.tsx` (539 total component tests vs 537 before).

## Risk / rollback

Low. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Remaining ratchet baseline

- jsx-a11y 0 across 0 rules.
- `windowConfirm` 0; `windowAlert` 0; `buttonNoType` 0.
- `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`).
