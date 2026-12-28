# Receipt — Lint ratchet burn-down: explicit `type="button"` on untyped buttons

**Date:** 2026-12-28
**Branch:** `dev` (local only; not pushed)
**Plan items:** §18.3 N-09 (lint ratchet burn-down); §19.1 Q2/Q14
**Feature ID:** n/a (governance ratchet; protects all UI features)

```text
Feature ID: n/a (governance ratchet N-09; protects F-10 / F-19 and all UI)
Behavior change: none user-visible. Added explicit type="button" to 49 <button> elements across 16 files and corrected one JSDoc mention in PanelDisclosure.tsx. Every changed button is outside any <form> (only AccountSettingsPage, AuthPage and HelpSupportModal contain forms, and none of their untyped buttons are inside a form), so no submit behavior changes; src/index.css has no [type] selector, so no visual or geometry change. buttonNoType baseline lowered 50 -> 0.
Files changed:
  - src/components/AccountSettingsPage.tsx (5)
  - src/components/ApplicationSettingsModal.tsx (2)
  - src/components/AuthPage.tsx (1)
  - src/components/CenterPanel.tsx (3)
  - src/components/ChatInput.tsx (1)
  - src/components/ConversationHub.tsx (4)
  - src/components/Header.tsx (8)
  - src/components/LeftPanel.tsx (2)
  - src/components/MicConsentModal.tsx (3)
  - src/components/MobileMenuOverlay.tsx (7)
  - src/components/PrivacyModal.tsx (2)
  - src/components/RightPanel.tsx (6)
  - src/components/SubscriptionModal.tsx (1)
  - src/components/TermsModal.tsx (2)
  - src/components/VoiceHub.tsx (1)
  - src/ErrorBoundary.tsx (1)
  - src/components/panels/PanelDisclosure.tsx (JSDoc comment only)
  - tests/governance/ui-lint-baseline.json (buttonNoType 50 -> 0)
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-28-lint-ratchet-button-type-receipt.md (this file)
Tests added/updated: none (existing lint ratchet; baseline lowered only)
Red evidence (test failed before):
  Temporarily reverted src/ErrorBoundary.tsx to <button ...> with baseline buttonNoType = 0:
  node scripts/check-ui-lint-ratchet.mjs -> exit 1:
    UI lint ratchet check failed:
    - buttonNoType: 1 exceeds baseline 0. Add type="button" or record an approved C3 note.
  Restored the button -> ratchet green.
Green evidence (commands + result):
  - node scripts/check-ui-lint-ratchet.mjs -> exit 0: UI lint ratchet OK (189 files; jsx-a11y rules 7; buttonNoType 0/0; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 23/23).
  - npm run lint -> exit 0.
  - npm run typecheck:test -> exit 0.
  - npx vitest run src/components -> 66 files / 537 tests passed.
  - npm run verify:governance -> exit 0: tokens/catalogue/traceability up to date (20 specs, 161 scenarios); feature registry 19 / 271 mappings with 12 pre-existing uiSpecs warnings; skipped tests and agent docs OK; lint ratchet OK; 10 governance files / 60 tests passed.
Coverage delta: none (no logic or test coverage change)
Risk / rollback: low; behavior-preserving attribute addition on non-form buttons; rollback is git revert of this commit.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, this receipt.
```

## UI change receipt additions (plan §10.2)

- **UI spec IDs and versions:** `UI-A11Y-01` v1 (Approved, reviewed 2026-12-27); `UI-CARD-01` v1 (Approved, reviewed 2026-12-27).
- **Change class:** C1 (conformance) — explicit button type, behavior-preserving.
- **Component contracts followed:** `docs/ui-spec/specs/primitives.md` (`UI-PRIM-01`, Draft; native button semantics), `docs/ui-spec/05-accessibility-contract.md` (`UI-A11Y-01`).
- **Components reused:** native `<button>` elements only; no component, variant or token added.
- **Scenario IDs:** existing component suites (66 files / 537 tests) and governance tests; no scenario behavior changed.
- **Viewports / themes / locales run:** none needed; attribute-only change with no CSS selector keyed on `type` and no DOM structure change. Unit suites cover all touched components.
- **Before / after screenshots:** none; not a visible change. Geometry proof: `type` attribute only; no `button[type]` / `[type]` selector in `src/index.css`; default button styling in the app is class-based and unchanged. All changed buttons remain outside `<form>`, so default `type` (submit only inside forms) never applied.
- **Baseline review outcome:** no screenshot baseline changed or re-baselined.
- **Automated a11y results:** lint ratchet confirms `buttonNoType` 50 -> 0; no roles, labels, focus order, or keyboard behavior changed; buttons outside forms had no submit behavior before or after.
- **Manual a11y results:** not applicable to an attribute-only conformance fix; existing manual checklist remains open.
- **Ratchet deltas:** `buttonNoType` 50 -> 0 (baseline lowered to 0); jsx-a11y 33 (7 rules), `windowConfirm` 1, `windowAlert` 0, `physicalDirectionClass` 23 unchanged.
- **Deviations and approved exceptions:** none.
- **Untested combinations:** none specific to this change; no browser rendering path affected.

## Coverage delta

None. No production logic or test coverage changed.

## Risk / rollback

Low. If a changed button were inside a form, `type="button"` would stop implicit submit; every changed element was checked to be outside a `form` (or not a form control). Roll back with `git revert` of this commit.

## Docs updated

`docs/ui-spec/PROGRESS.md`, `docs/ui-spec/decisions/ui-decision-log.md`, this receipt.

## Remaining ratchet baseline

- jsx-a11y: 33 violations across 7 rules (`interactive-supports-focus` 7, `no-noninteractive-tabindex` 1, `click-events-have-key-events` 9, `no-noninteractive-element-interactions` 9, `label-has-associated-control` 2, `no-static-element-interactions` 3, `no-redundant-roles` 2).
- `windowConfirm`: 1 (`src/components/RightPanel.tsx:520`).
- `physicalDirectionClass`: 23 (including `src/components/ui/Button.tsx` spinner `border-r-transparent`).
- Visible or behavior/a11y-tree/RTL-affecting fixes remain gated by §19.2.
