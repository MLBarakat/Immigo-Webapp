# Receipt — Lint ratchet burn-down: `physicalDirectionClass` (logical direction classes)

**Date:** 2026-12-29
**Branch:** `dev` (local only; not pushed)
**Plan items:** §18.3 N-09 lint ratchet; §8.3 direction contract; §10.2 UI receipt; §19.2 (owner approved option 1 on 2026-12-29)
**Feature ID:** n/a (governance lint ratchet; protects all UI features; `UI-DIR-01`, `UI-COMPOSER-01`, `UI-PRIM-01` Draft, `UI-A11Y-01`)

```text
Feature ID: n/a (lint ratchet §18.3 N-09; protects all UI features)
Behavior change: owner-approved RTL conformance fix, pixel-identical in LTR.
  - ChatInput (gallery-only) textarea padding `pr-14` -> `pe-14`; paired send button `right-3` -> `end-3` so text padding and send button mirror together in RTL.
  - Button busy spinner `border-r-transparent` -> `border-e-transparent` so the reduced-motion ring gap mirrors in RTL.
  No change to copy, tokens, colors, sizes, motion, behavior or LTR layout. No component added.
Files changed:
  - src/components/ChatInput.tsx (logical `pe-14` / `end-3`)
  - src/components/ui/Button.tsx (logical spinner `border-e-transparent`)
  - src/components/ui/__tests__/Button.test.tsx (assert spinner has `border-e-transparent` and not `border-r-transparent`)
  - tests/governance/ui-lint-baseline.json (physicalDirectionClass 2 -> 0)
  - docs/ui-spec/specs/primitives.md (Draft busy-spinner recipe updated)
  - docs/ui-spec/specs/composer-activity.md (Geometry and Direction notes updated)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-29-lint-ratchet-physical-direction-receipt.md (this file)
Tests added/updated: 1 assertion pair added to the existing busy-spinner test in Button.test.tsx (logical class present, physical class absent).
Red evidence (test failed before):
  - With tests/governance/ui-lint-baseline.json lowered to physicalDirectionClass: 0 before any source edit, `node scripts/check-ui-lint-ratchet.mjs` exited 1:
    `- physicalDirectionClass: 2 exceeds baseline 0. Use logical properties (ms/me/ps/pe/start/end/text-start/text-end/border-s/border-e) or record an approved C3 note.`
  - The new spinner assertions in Button.test.tsx would also fail on the old `border-r-transparent` class.
Green evidence (commands + result):
  - npx eslint src -> exit 0.
  - node scripts/check-ui-lint-ratchet.mjs -> UI lint ratchet OK (189 files; jsx-a11y rules 0; buttonNoType 0/0; windowConfirm 0/0; windowAlert 0/0; physicalDirectionClass 0/0).
  - npm run typecheck:test -> exit 0.
  - Focused npx vitest run src/components/ui/__tests__/Button.test.tsx tests/governance/ui-direction-contract.test.ts tests/governance/ui-gallery.test.ts -> 3 files / 22 tests passed (Button 12, direction contract 3, gallery 7); Button suite re-run after the assertion edit -> 12 passed.
  - npm run verify:governance -> exit 0: design tokens/catalogue/traceability up to date; feature registry 19 features / 271 test mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; UI lint ratchet OK (189 files; physicalDirectionClass 0/0); 10 governance files / 60 tests passed.
  - npx vitest run src/components -> 66 files / 539 tests passed (180.82s).
  - npm run build -> exit 0 (built in 1m 40s).
Coverage delta: +2 assertions in Button.test.tsx; no test count change (66 files / 539 tests remain).
Risk / rollback: low; logical Tailwind utilities resolve identically in LTR; RTL mirroring now conforms to UI-DIR-01. Roll back with git revert of this commit.
Docs updated: docs/ui-spec/specs/primitives.md, docs/ui-spec/specs/composer-activity.md, docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, this receipt.
```

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-DIR-01` v1 (Approved, direction contract), `UI-COMPOSER-01` v1 (Approved, composer/activity, `ChatInput` gallery-only), `UI-PRIM-01` v1 (Draft, Button primitive), `UI-A11Y-01` v1 (Approved, reduced-motion spinner).
- **Change class:** C1 (conformance) — owner-approved visible-in-RTL-only correction to logical direction utilities; no new token, variant or component.
- **Component contracts followed:** `docs/ui-spec/02-direction-contract.md` (logical properties, no physical `ml/mr/pl/pr/left/right` / `border-l/r`), `docs/ui-spec/specs/primitives.md` (Button busy spinner recipe), `docs/ui-spec/specs/composer-activity.md` (composer geometry and Direction).
- **Components reused:** `ChatInput` (gallery-only) and `Button`; no component, copy, token or color added.
- **Scenario IDs:** `UI-DIR-01` (`I18N-02`, `I18N-03`, `I18N-04`), `UI-COMPOSER-01` (`CTR-01`), `UI-A11Y-01` (`A11Y-01`), `CRD-42`; exercised through the direction-contract, gallery and Button unit/DOM suites.
- **Viewports / themes / locales run:** unit/DOM tests in en-US; RTL behavior covered by class-level logical utilities plus `ui-direction-contract` and `ui-gallery` governance tests; dark mode unaffected (no semantic token change). No browser/E2E run for this item.
- **Before / after screenshots:** none captured. LTR is pixel-identical (`pe`/`end` resolve to right, `border-e` to right border). RTL change: gallery composer send button and padding mirror to the trailing (left) edge; reduced-motion busy spinner gap mirrors.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** direction contract test passes; Button spinner remains `aria-hidden`, reduced-motion-safe and paired with `aria-busy`/visible label. No a11y regression.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** `physicalDirectionClass` 2 → 0; all tracked ratchet counts are now 0 (`jsx-a11y` 0 rules, `buttonNoType` 0, `windowConfirm` 0, `windowAlert` 0).
- **Deviations and approved exceptions:** none; paired `right-3` -> `end-3` in `ChatInput` was explicitly included in the approved option 1.
- **Untested combinations:** browser visual/E2E click-through of the gallery composer and Button spinner in ar-SA RTL; Firefox and WebKit; screen-reader manual pass.

## Coverage delta

+2 assertions in `Button.test.tsx`; test count unchanged (66 files / 539 tests).

## Risk / rollback

Low. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/specs/primitives.md`, `docs/ui-spec/specs/composer-activity.md`, `docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Remaining ratchet baseline

- jsx-a11y 0 across 0 rules.
- `buttonNoType` 0; `windowConfirm` 0; `windowAlert` 0; `physicalDirectionClass` 0.
- No ratcheted violations remain.
