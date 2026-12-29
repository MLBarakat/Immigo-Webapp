# Receipt — Lint ratchet burn-down: `interactive-supports-focus` (radiogroup/menu focusability)

**Date:** 2026-12-29
**Branch:** `dev` (local only; not pushed)
**Plan items:** §18.3 N-09 lint ratchet; §10.2 UI receipt; §19.2 (owner approved 2026-12-29)
**Feature ID:** n/a (governance lint ratchet; protects all UI features; `UI-A11Y-01` v1 Approved, `UI-FORM-01` v1 Approved)

```text
Feature ID: n/a (lint ratchet §18.3 N-09; protects all UI features)
Behavior change: keyboard-only. Added tabIndex={0} to 7 containers that act as keyboard option groups or menus (role="radiogroup" / role="menu") and previously could not be reached with the Tab key: 4 radiogroups in ApplicationSettingsModal.tsx (theme, font size, microphone mode, barge-in sensitivity), the language menu in LanguageSelector.tsx, the onboarding learning-mode radiogroup in onboarding/LearningModeStep.tsx, and the onboarding profile-question radiogroup in onboarding/ProfileQuestion.tsx. Keyboard users can now Tab to each container and use the existing arrow-key handler to move between options. Mouse/touch interaction, screen-reader roles/labels/announcements, focus styling, layout, colors, theme, locales and RTL are unchanged. Added 7 tab stops to the keyboard tab order.
Files changed:
  - src/components/ApplicationSettingsModal.tsx (4 radiogroups)
  - src/components/LanguageSelector.tsx (menu)
  - src/components/onboarding/LearningModeStep.tsx (radiogroup)
  - src/components/onboarding/ProfileQuestion.tsx (radiogroup)
  - eslint.config.js (enable jsx-a11y/interactive-supports-focus at error)
  - tests/governance/ui-lint-baseline.json (remove jsx-a11y/interactive-supports-focus; jsx-a11y rules 6 -> 5)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-29-lint-ratchet-interactive-supports-focus-receipt.md (this file)
Tests added/updated: none added; existing settings/onboarding/language-selector and governance suites protect the behavior.
Red evidence (test failed before):
  With jsx-a11y/interactive-supports-focus enabled in eslint.config.js and the 7 pre-existing violations still allowed by the baseline, npx eslint src failed on 7 containers:
    ApplicationSettingsModal.tsx:189, :213, :264, :289 — "Elements with the 'radiogroup' interactive role must be focusable"
    LanguageSelector.tsx:136 — "Elements with the 'menu' interactive role must be focusable"
    onboarding/LearningModeStep.tsx:106 — "Elements with the 'radiogroup' interactive role must be focusable"
    onboarding/ProfileQuestion.tsx:65 — "Elements with the 'radiogroup' interactive role must be focusable"
Green evidence (commands + result):
  - npx eslint src -> exit 0 with jsx-a11y/interactive-supports-focus enabled (0 violations).
  - node scripts/check-ui-lint-ratchet.mjs -> UI lint ratchet OK (189 files; jsx-a11y rules 5; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).
  - npm run typecheck:test -> exit 0.
  - npx vitest run src/components -> 66 files / 537 tests passed.
  - npm run verify:governance -> exit 0: design tokens/catalogue/traceability up to date; feature registry 19 features / 271 mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; UI lint ratchet OK; 10 governance files / 60 tests passed.
  - npm run build -> exit 0 (built in 53.91s).
Coverage delta: none (no production logic or test coverage changed)
Risk / rollback: low; adds keyboard focus reachability to containers that already announce their purpose via aria-label; rollback is git revert of this commit.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, this receipt.
```

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-A11Y-01` v1 (Approved, reviewed 2026-12-27), `UI-FORM-01` v1 (Approved, reviewed 2026-12-27; scenarios `AUTH-01`–`AUTH-03`, `MOD-01`–`MOD-03`, `MOD-09`, `RGT-07`, `RGT-10`, `A11Y-03`), `UI-SHELL-01` v1 (Approved; language selector in the header).
- **Change class:** C1 (conformance) — owner-approved §19.2 keyboard focusability fix.
- **Component contracts followed:** `docs/ui-spec/05-accessibility-contract.md`, `docs/ui-spec/specs/forms-settings.md`, `docs/ui-spec/specs/shell.md`.
- **Components reused:** native `<div>` radiogroup/menu containers only; no component, variant or token added.
- **Scenario IDs:** `UI-FORM-01` (`AUTH-01`–`AUTH-03`, `A11Y-03`), `UI-SHELL-01` (language selector `HDR-01`/`HDR-02`, `A11Y-02`), onboarding radiogroups exercised through existing component suites; no scenario behavior changed.
- **Viewports / themes / locales run:** no browser run needed; keyboard focusability is viewport/theme/locale independent and is covered by eslint plus existing jsdom suites. The `handleRadioGroupKeys` handler respects `isRtl`/`isArabic` as before.
- **Before / after screenshots:** none; no visual change. Geometry proof: only a `tabIndex` attribute was added; no class, style or DOM structure changed.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** `jsx-a11y/interactive-supports-focus` now enforced at error and passing (7 → 0).
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** jsx-a11y rules 6 → 5; `interactive-supports-focus` removed from baseline (7 → enforced 0). Other baselines unchanged.
- **Deviations and approved exceptions:** none.
- **Untested combinations:** Firefox and WebKit; screen-reader manual pass.

## Coverage delta

None.

## Risk / rollback

Low. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Remaining ratchet baseline

- jsx-a11y 24 across 5 rules: `no-noninteractive-tabindex` 1, `click-events-have-key-events` 9, `no-noninteractive-element-interactions` 9, `label-has-associated-control` 2, `no-static-element-interactions` 3.
- `windowConfirm` 1 (`RightPanel.tsx:520`); `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`).
