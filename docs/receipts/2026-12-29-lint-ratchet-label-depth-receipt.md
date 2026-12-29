# Receipt — Lint ratchet burn-down: `label-has-associated-control` (depth-3 wrapped labels)

**Date:** 2026-12-29
**Branch:** `dev` (local only; not pushed)
**Plan items:** §18.3 N-09 lint ratchet; §10.2 UI receipt; §19.2 (owner approved option 1 on 2026-12-29)
**Feature ID:** n/a (governance lint ratchet; protects all UI features; `UI-A11Y-01` v1 Approved, `UI-OVERLAY-01` v1 Approved)

```text
Feature ID: n/a (lint ratchet §18.3 N-09; protects all UI features)
Behavior change: none user-visible. Configures jsx-a11y/label-has-associated-control with { depth: 3 } in eslint.config.js and mirrors the same option in eslint.a11y.config.js, then removes the rule from the ratchet baseline. Both flagged labels (Help & Support "Share diagnostics" checkbox at HelpSupportModal.tsx:317 and Right Panel learning-mode radio option cards at RightPanel.tsx:728) already wrap their real input and visible label text; the text sits one wrapper level deeper than the rule's default depth of 2. No component, markup, copy, announcement, focus, layout, theme, locale or RTL change. The rule remains enabled for labels that lack a control or accessible text within 3 levels.
Files changed:
  - eslint.config.js (enable jsx-a11y/label-has-associated-control as error with { depth: 3 })
  - eslint.a11y.config.js (mirror { depth: 3 } for the ratchet scan)
  - tests/governance/ui-lint-baseline.json (remove jsx-a11y/label-has-associated-control: 2)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-29-lint-ratchet-label-depth-receipt.md (this file)
Tests added/updated: none added; existing Help & Support, Right Panel and full component suites exercise both labels unchanged.
Red evidence (test failed before):
  Enabling jsx-a11y/label-has-associated-control at error with the default depth of 2 and running npx eslint src failed with 2 errors:
    src/components/HelpSupportModal.tsx 317:17 error A form label must have accessible text jsx-a11y/label-has-associated-control
    src/components/RightPanel.tsx 728:21 error A form label must have accessible text jsx-a11y/label-has-associated-control
Green evidence (commands + result):
  - npx eslint src -> exit 0 with jsx-a11y/label-has-associated-control enforced at { depth: 3 }.
  - node scripts/check-ui-lint-ratchet.mjs -> UI lint ratchet OK (189 files; jsx-a11y rules 1; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).
  - npm run typecheck:test -> exit 0.
  - npx vitest run src/components -> 66 files / 537 tests passed (198.05s).
  - npm run verify:governance -> exit 0: design tokens/catalogue/traceability up to date; feature registry 19 features / 271 test mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; UI lint ratchet OK (189 files; jsx-a11y rules 1); 10 governance files / 60 tests passed.
  - npm run build -> exit 0 (built in 31.01s).
Coverage delta: none (config-only change; no tests added)
Risk / rollback: low; narrowly scoped lint configuration with the rule still active for missing controls/text within 3 levels; rollback is git revert of this commit.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, this receipt.
```

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-A11Y-01` v1 (Approved, reviewed 2026-12-27; scenarios `A11Y-01`, `A11Y-03`), `UI-OVERLAY-01` v1 (Approved; `MOD-04`–`MOD-08`, `LFT-05`, `RGT-07`).
- **Change class:** C1 (conformance) — owner-approved lint configuration option; no component change.
- **Component contracts followed:** `docs/ui-spec/specs/overlays.md`, `docs/ui-spec/specs/forms-settings.md`, `docs/ui-spec/05-accessibility-contract.md`.
- **Components reused:** `HelpSupportModal` and `RightPanel` unchanged; no component, variant or token added.
- **Scenario IDs:** `UI-OVERLAY-01` (`MOD-04`–`MOD-08`, `LFT-05`, `RGT-07`), `UI-A11Y-01` (`A11Y-01`, `A11Y-03`), exercised through existing suites; no scenario behavior changed.
- **Viewports / themes / locales run:** no browser run needed; zero source/markup changes, so light/dark and all 4 locales are unaffected.
- **Before / after screenshots:** none; no visual change. Geometry proof: no JSX, class, size, spacing or layout change in `src/`.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** `label-has-associated-control` enforced at 0 with depth 3; both labels continue to expose their existing visible text as the accessible name.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** jsx-a11y rules 2 → 1; `label-has-associated-control` 2 → 0 (removed from baseline); remaining `no-static-element-interactions` 2.
- **Deviations and approved exceptions:** depth-3 scan configured to match the two existing wrapped labels; documented in both lint configs.
- **Untested combinations:** Firefox and WebKit; screen-reader manual pass.

## Coverage delta

None.

## Risk / rollback

Low. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Remaining ratchet baseline

- jsx-a11y 2 across 1 rule: `no-static-element-interactions` 2 (`activity/ActivityExitDialog.tsx:48`, `cards/CardStage.tsx:101`).
- `windowConfirm` 1 (`RightPanel.tsx:520`); `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`).
