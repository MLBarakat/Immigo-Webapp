# Receipt — Lint ratchet burn-down: `no-static-element-interactions` (backdrop role and CardStage Escape listener)

**Date:** 2026-12-29
**Branch:** `dev` (local only; not pushed)
**Plan items:** §18.3 N-09 lint ratchet; §10.2 UI receipt; §19.2 (owner approved option 1 on 2026-12-29)
**Feature ID:** n/a (governance lint ratchet; protects all UI features; `UI-OVERLAY-01`, `UI-COMPOSER-01`, `UI-CARD-01`, `UI-A11Y-01` v1 Approved)

```text
Feature ID: n/a (lint ratchet §18.3 N-09; protects all UI features)
Behavior change: none user-visible. Adds role="presentation" to the ActivityExitDialog dimmed backdrop while keeping the same onMouseDown target check and busy guard. Moves CardStage's same guarded Escape handler from JSX onKeyDown to a native keydown listener attached to the same stage <section> ref via useEffect (only Escape, only while open, only when onDismiss exists; same preventDefault + stopPropagation + onDismiss). Removes the no-static-element-interactions override from eslint.config.js so the recommended rule enforces, and removes the rule from the ratchet baseline (jsx-a11y baseline now empty). No visual, layout, copy, focus, announcement, theme, locale or RTL change.
Files changed:
  - src/components/activity/ActivityExitDialog.tsx
  - src/components/cards/CardStage.tsx
  - eslint.config.js (remove jsx-a11y/no-static-element-interactions override so recommended rule enforces)
  - tests/governance/ui-lint-baseline.json (remove no-static-element-interactions: 2; jsxA11y now empty)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-29-lint-ratchet-static-interactions-receipt.md (this file)
Tests added/updated: none added; existing ActivitySurfaces and CardStage suites protect backdrop cancellation, busy lock, and Escape dismissal behavior.
Red evidence (test failed before):
  With no-static-element-interactions enforced and still counted in the baseline, npx eslint src failed with 2 errors:
    src/components/activity/ActivityExitDialog.tsx 48:5 error Avoid non-native interactive elements. If using native HTML is not possible, add an appropriate role and support for tabbing, mouse, keyboard, and touch inputs to an interactive content element jsx-a11y/no-static-element-interactions
    src/components/cards/CardStage.tsx 101:7 error Avoid non-native interactive elements. If using native HTML is not possible, add an appropriate role and support for tabbing, mouse, keyboard, and touch inputs to an interactive content element jsx-a11y/no-static-element-interactions
Green evidence (commands + result):
  - npx eslint src -> exit 0 with jsx-a11y/no-static-element-interactions enforced (0 violations).
  - node scripts/check-ui-lint-ratchet.mjs -> UI lint ratchet OK (189 files; jsx-a11y rules 0; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).
  - npm run typecheck:test -> exit 0.
  - Focused npx vitest run src/components/activity/__tests__/ActivitySurfaces.test.tsx src/components/cards/__tests__/CardStage.test.tsx -> 2 files / 19 tests passed (ActivitySurfaces 10, CardStage 9).
  - npx vitest run src/components -> 66 files / 537 tests passed (132.77s).
  - npm run verify:governance -> exit 0: design tokens/catalogue/traceability up to date; feature registry 19 features / 271 test mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; UI lint ratchet OK (189 files; jsx-a11y rules 0); 10 governance files / 60 tests passed.
  - npm run build -> exit 0 (built in 35.66s).
Coverage delta: none (no new tests; existing ActivitySurfaces and CardStage suites pass)
Risk / rollback: low; behavior-preserving role/listener move covered by existing tests; rollback is git revert of this commit.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, this receipt.
```

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-OVERLAY-01` v1 (Approved, reviewed 2026-12-27; `MOD-08`, `A11Y-01`, `CRD-42`), `UI-COMPOSER-01` v1 (Approved; `CTR-11`, `CTR-12`, `MOD-08`, `CRD-42`), `UI-CARD-01` v1 (Approved; `CRD-42`), `UI-A11Y-01` v1 (Approved; `A11Y-01`).
- **Change class:** C1 (conformance) — owner-approved behavior-preserving refactor.
- **Component contracts followed:** `docs/ui-spec/specs/overlays.md`, `docs/ui-spec/specs/composer-activity.md`, `docs/ui-spec/specs/card-system.md`, `docs/ui-spec/05-accessibility-contract.md`.
- **Components reused:** `ActivityExitDialog`, `CardStage`; no component, variant or token added.
- **Scenario IDs:** `UI-OVERLAY-01` (`MOD-08`, `A11Y-01`, `CRD-42`), `UI-COMPOSER-01` (`CTR-11`, `CTR-12`, `MOD-08`, `CRD-42`), `UI-CARD-01` (`CRD-42`), `UI-A11Y-01` (`A11Y-01`), exercised through `ActivitySurfaces` (10 tests) and `CardStage` (9 tests) and the full components suite; no scenario behavior changed.
- **Viewports / themes / locales run:** no browser run needed; zero visual/markup class changes; dark/light and all 4 locales unaffected.
- **Before / after screenshots:** none; no visual change. Geometry proof: no class, size, spacing or layout change in either component; only `role="presentation"` on the existing backdrop div and `onKeyDown` moved from JSX to an equivalent native listener on the same section node.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** `no-static-element-interactions` enforced at 0; all jsx-a11y ratcheted rules now at 0 (jsx-a11y rules 0). Backdrop retains its existing click-cancel behavior; CardStage Escape retains same scope and guards.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** jsx-a11y rules 1 → 0; jsx-a11y violations 2 → 0 (`no-static-element-interactions` removed from baseline).
- **Deviations and approved exceptions:** none.
- **Untested combinations:** Firefox and WebKit; screen-reader manual pass.

## Coverage delta

None.

## Risk / rollback

Low. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Remaining ratchet baseline

- jsx-a11y 0 across 0 rules (all jsx-a11y ratcheted rules now enforced at error).
- `windowConfirm` 1 (`RightPanel.tsx:520`); `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`).
