# Receipt — Lint ratchet burn-down: `no-noninteractive-tabindex` (Footer disclaimer exception)

**Date:** 2026-12-29
**Branch:** `dev` (local only; not pushed)
**Plan items:** §18.3 N-09 lint ratchet; §10.2 UI receipt; §19.2 (owner approved option 1 on 2026-12-29)
**Feature ID:** n/a (governance lint ratchet; protects all UI features; `UI-SHELL-01` v1 Approved, `UI-A11Y-01` v1 Approved)

```text
Feature ID: n/a (lint ratchet §18.3 N-09; protects all UI features)
Behavior change: none. The Footer disclaimer <p tabIndex={0}> stays keyboard-focusable and its focus/hover marquee stays intact, as required by the approved UI-SHELL-01 spec and protected by Footer.test.tsx. Instead of changing markup, keyboard behavior or semantics, enabled jsx-a11y/no-noninteractive-tabindex with a documented <p>-only exception (tags: ['p'], roles: ['tabpanel'], allowExpressionValues: true) in eslint.config.js and mirrored it in eslint.a11y.config.js. Any other non-interactive element with a positive tabindex still fails the rule. No visual, layout, copy, announcement, theme, locale or RTL change.
Files changed:
  - eslint.config.js (enable jsx-a11y/no-noninteractive-tabindex at error with <p> exception and rationale comment)
  - eslint.a11y.config.js (mirror the same exception for the ratchet scan)
  - tests/governance/ui-lint-baseline.json (remove jsx-a11y/no-noninteractive-tabindex; jsx-a11y rules 5 -> 4)
  - docs/ui-spec/PROGRESS.md (unit entry + corrected item-1 baseline arithmetic 31 -> 24 across 5 rules)
  - docs/receipts/2026-12-29-lint-ratchet-interactive-supports-focus-receipt.md (corrected remaining-baseline arithmetic 31 -> 24)
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-29-lint-ratchet-footer-disclaimer-tabindex-receipt.md (this file)
Tests added/updated: none added; existing Footer.test.tsx (8 tests) and governance ratchet protect the behavior.
Red evidence (test failed before):
  With jsx-a11y/no-noninteractive-tabindex enabled at error with default options, npx eslint src failed:
    src/components/Footer.tsx
      66:11  error  `tabIndex` should only be declared on interactive elements  jsx-a11y/no-noninteractive-tabindex
  Adding the documented tags: ['p'] option and removing the rule from the baseline -> green.
Green evidence (commands + result):
  - npx eslint src -> exit 0 (rule enabled with <p> exception).
  - node scripts/check-ui-lint-ratchet.mjs -> UI lint ratchet OK (189 files; jsx-a11y rules 4; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).
  - npm run typecheck:test -> exit 0.
  - npx vitest run src/components/__tests__/Footer.test.tsx -> 1 file / 8 tests passed.
  - npx vitest run src/components -> 66 files / 537 tests passed (150.51s).
  - npm run verify:governance -> exit 0: design tokens/catalogue/traceability up to date; feature registry 19 features / 271 mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; UI lint ratchet OK (189 files; jsx-a11y rules 4); 10 governance files / 60 tests passed.
  - npm run build -> exit 0 (built in 36.05s).
Coverage delta: none (no production code or test coverage change)
Risk / rollback: low; exception is narrowly scoped to <p> elements and documented in both lint configs; rollback is git revert of this commit.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, item-1 receipt arithmetic correction, this receipt.
```

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-SHELL-01` v1 (Approved, reviewed 2026-12-27; scenarios `LGL-01`, `A11Y-02`), `UI-A11Y-01` v1 (Approved, reviewed 2026-12-27).
- **Change class:** C1 (conformance) — owner-approved option 1 (documented lint exception for the focusable footer disclaimer).
- **Component contracts followed:** `docs/ui-spec/specs/shell.md` (Footer disclaimer focusable per line 66), `docs/ui-spec/05-accessibility-contract.md` (Footer disclaimer row / reduced-motion notes).
- **Components reused:** `Footer` unchanged; no component, variant or token added.
- **Scenario IDs:** `UI-SHELL-01` `LGL-01` (legal footer disclaimer/links) and `A11Y-02` (reduced-motion/focus behavior), exercised through existing `Footer.test.tsx`; no scenario behavior changed.
- **Viewports / themes / locales run:** no browser run needed; markup, classes, theme, locales and RTL are unchanged.
- **Before / after screenshots:** none; no visual change. Geometry proof: zero diff in `src/` component files; only lint config, baseline and docs changed.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** `jsx-a11y/no-noninteractive-tabindex` enforced with a `<p>`-only exception; Footer remains a focusable disclaimer with the same focus marquee.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** jsx-a11y rules 5 → 4; `no-noninteractive-tabindex` removed from baseline (1 → enforced 0, with documented `<p>` exception). Other baselines unchanged.
- **Deviations and approved exceptions:** the `<p>` tag exception is the owner-approved documented exception (rule docs recognize focusable content containers; alternative was an inline `eslint-disable`, which the repository forbids).
- **Untested combinations:** Firefox and WebKit; screen-reader manual pass.

## Coverage delta

None.

## Risk / rollback

Low. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, `docs/receipts/2026-12-29-lint-ratchet-interactive-supports-focus-receipt.md` (baseline arithmetic correction), this receipt.

## Remaining ratchet baseline

- jsx-a11y 23 across 4 rules: `click-events-have-key-events` 9, `no-noninteractive-element-interactions` 9, `label-has-associated-control` 2, `no-static-element-interactions` 3.
- `windowConfirm` 1 (`RightPanel.tsx:520`); `physicalDirectionClass` 2 (`ChatInput.tsx:44`, `Button.tsx:64`).
