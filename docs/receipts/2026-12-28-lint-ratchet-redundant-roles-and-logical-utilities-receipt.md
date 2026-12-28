# Receipt — Lint ratchet burn-down: redundant roles and LTR-equivalent logical direction utilities

**Date:** 2026-12-28
**Branch:** `dev` (local only; not pushed)
**Plan items:** §18.3 N-09 (lint ratchet burn-down); §19.1 Q2/Q6/Q14
**Feature ID:** n/a (governance ratchet; protects all UI features)

```text
Feature ID: n/a (governance ratchet N-09; protects F-01/F-06/F-08/F-10/F-11/F-17/F-19 and all UI)
Behavior change: none visible. Removed two redundant role attributes whose implicit roles are unchanged; converted 21 physical direction utilities to logical equivalents only where the direction context resolves them to the same physical sides in every locale. Promoted jsx-a11y/no-redundant-roles into eslint.config.js since its count is now zero.
Files changed:
  - src/components/cards/ReasonChips.tsx (removed redundant role="button" from native <button>)
  - src/components/cards/report/InterviewReportContent.tsx (removed redundant role="region" from <section aria-labelledby>)
  - src/components/cards/__tests__/CardActionConformance.test.tsx (comment only, no assertion change)
  - src/components/AuthPage.tsx (pl-12/pr-4 -> ps-12/pe-4 x3, pl-12/pr-12 -> ps-12/pe-12, mr-2 -> me-2, ml-1 -> ms-1)
  - src/components/CenterPanel.tsx (border-l-4 -> border-s-4 x2, ml-4 -> ms-4 x2)
  - src/components/ConversationHub.tsx (mr-2 -> me-2 x3)
  - src/components/AccountSettingsPage.tsx (isArabic ? 'mr-4' : 'ml-4' -> ms-4)
  - src/components/MobileMenuOverlay.tsx (isArabic ? 'mr-auto' : 'ml-auto' -> ms-auto)
  - eslint.config.js (removed 'jsx-a11y/no-redundant-roles': 'off' so recommended enables it)
  - scripts/check-ui-lint-ratchet.mjs (comment wording only: "The seven rules" -> "The rules")
  - tests/governance/ui-lint-baseline.json (removed jsx-a11y/no-redundant-roles; physicalDirectionClass 23 -> 2)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-28-lint-ratchet-redundant-roles-and-logical-utilities-receipt.md (this file)
Tests added/updated: none beyond the test comment; existing lint ratchet + baselines and component suites protect behavior
Red evidence (test failed before):
  1) With baseline lowered first (no-redundant-roles 2 -> 0, physicalDirectionClass 23 -> 2), before source edits:
     node scripts/check-ui-lint-ratchet.mjs -> exit 1:
       - jsx-a11y/no-redundant-roles: 2 exceeds baseline 0.
       - physicalDirectionClass: 23 exceeds baseline 2.
  2) After source edits, before moving no-redundant-roles out of the ratchet set:
     node scripts/check-ui-lint-ratchet.mjs -> exit 1: jsx-a11y rule set changed ...
     Resolved by removing the key from tests/governance/ui-lint-baseline.json and enabling the rule in eslint.config.js.
Green evidence (commands + result):
  - node scripts/check-ui-lint-ratchet.mjs -> exit 0: UI lint ratchet OK (189 files; jsx-a11y rules 6; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 2/2).
  - npm run lint -> exit 0 (now enforces jsx-a11y/no-redundant-roles).
  - npm run typecheck:test -> exit 0.
  - Focused 9 touched suites -> 9 files / 107 tests passed.
  - npx vitest run src/components -> 66 files / 537 tests passed.
  - npm run verify:governance -> exit 0 (20 specs / 161 scenarios; registry 19 / 271 mappings with 12 pre-existing warnings; 10 governance files / 60 tests).
Coverage delta: none (no logic or test coverage change)
Risk / rollback: low; implicit roles unchanged and logical utilities resolve identically in every locale; rollback is git revert of this commit.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, this receipt.
```

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-A11Y-01` v1 (Approved), `UI-DIR-01` v1 (Approved), `UI-CARD-01` v1 (Approved); ReasonChips stays the D6 native disabled button exemption.
- **Change class:** C1 (conformance) — redundant role removal and logical-utility equivalence.
- **Component contracts followed:** `docs/ui-spec/05-accessibility-contract.md`, `docs/ui-spec/02-direction-contract.md`, `docs/ui-spec/specs/card-system.md`.
- **Components reused:** none new; native `<button>`/`<section>` semantics and existing Tailwind logical utilities only.
- **Scenario IDs:** existing component suites (66 files / 537 tests), including `CardActionConformance`, `ReasonChips`, `InterviewReportCard`, `CardHost`, `AuthPage`, `CenterPanel`, `AccountSettingsPage`, `MobileMenuOverlay`, `ConversationHub`, and the governance tests.
- **Viewports / themes / locales run:** no browser run needed; geometry proof below covers every viewport/theme/locale by CSS direction resolution. Unit suites cover both LTR and component default directions.
- **Before / after screenshots:** none; not a visible change. Geometry proof:
  - LTR-only contexts: `AuthPage` has no `dir` and sits under `<html dir="ltr">` in every locale (UI-DIR-01); `CenterPanel` banner wrappers inherit the same root LTR; `ConversationHub` has no `dir` ancestor. In LTR, `ms-*`/`me-*` = `ml-*`/`mr-*` and `border-s-*` = `border-l-*`, so all 17 matches are pixel-identical in every locale.
  - Conditional wrappers: `AccountSettingsPage` sets `dir={isArabic ? 'rtl' : 'ltr'}` on its root and `MobileMenuOverlay` on its dialog. In RTL, inline-start is the physical right, so `ms-4` = `mr-4` (the old Arabic branch) and `ms-auto` = `mr-auto`; in LTR, inline-start is left, so `ms-4` = `ml-4` and `ms-auto` = `ml-auto` (the old non-Arabic branches). All 4 matches are pixel-identical in both directions.
  - Role removals: native `<button>` already exposes role `button`; `<section aria-labelledby="exam-review-title">` has an accessible name so its implicit role is `region`. Accessibility tree unchanged.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** lint ratchet `no-redundant-roles` 2 -> 0 and the rule is now enforced by `npm run lint`; a11y rule set 7 -> 6; `physicalDirectionClass` 23 -> 2.
- **Manual a11y results:** not applicable; manual checklist remains open.
- **Ratchet deltas:** jsx-a11y total 33 -> 31 (6 rules); `physicalDirectionClass` 23 -> 2; `buttonNoType` 0, `windowConfirm` 1, `windowAlert` 0 unchanged.
- **Deviations and approved exceptions:** none.
- **Untested combinations:** none specific; no browser rendering path changed. The two remaining physical classes would alter RTL rendering if converted and stay gated.

## Coverage delta

None. No production logic or test coverage changed.

## Risk / rollback

Low. Implicit roles and accessibility tree are unchanged; logical utilities resolve to the same physical sides in every supported locale; RTL-sensitive physical utilities were deliberately left untouched. Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Remaining ratchet baseline

- jsx-a11y: 31 across 6 rules (`interactive-supports-focus` 7, `no-noninteractive-tabindex` 1, `click-events-have-key-events` 9, `no-noninteractive-element-interactions` 9, `label-has-associated-control` 2, `no-static-element-interactions` 3).
- `windowConfirm`: 1 (`src/components/RightPanel.tsx:520`).
- `physicalDirectionClass`: 2 (`src/components/ChatInput.tsx:44` `pr-14` on the RTL textarea; `src/components/ui/Button.tsx:64` spinner `border-r-transparent`).
