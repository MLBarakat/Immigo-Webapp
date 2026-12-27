# Change receipt — Owner approval of authored UI specs

**Date:** 2026-12-27
**Branch / commits:** `dev`, docs/tests commit (local only; not pushed)

```text
Feature ID: UI authority docs covering F-01, F-02, F-04, F-05, F-06, F-08, F-09, F-10, F-11, F-12, F-15, F-16, F-17, F-19 (no runtime behavior change).
Behavior change: none user-visible. Records the owner's 2026-12-27 approval of the authored UI specs by moving front matter from `status: Draft` to `status: Approved` and `reviewed: 2026-12-27` in:
  - docs/ui-spec/specs/{analytics-reports,card-system,composer-activity,forms-settings,overlays,panel-primitives,shell}.md
  - docs/ui-spec/journeys/{01-onboarding-first-activity,02-interview,03-practice-study,04-daily-return,05-interruption-recovery}.md
  - docs/ui-spec/{02-direction-contract,03-layout-and-responsive,05-accessibility-contract}.md
  Syncs docs/ui-spec/README.md, docs/ui-spec/specs/README.md, docs/ui-spec/journeys/README.md and docs/ui-spec/decisions/ui-decision-log.md; regenerates docs/ui-spec/06-traceability-index.md; updates the two governance tests that asserted Draft. Open questions inside the specs remain open and are not resolved by approval. Generated docs keep their generated `status: Draft` and are not separately approved.
Files changed:
  - docs/ui-spec/02-direction-contract.md, 03-layout-and-responsive.md, 05-accessibility-contract.md
  - docs/ui-spec/specs/*.md (7 contracts + README.md)
  - docs/ui-spec/journeys/01–05*.md + README.md
  - docs/ui-spec/README.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/ui-spec/06-traceability-index.md (regenerated)
  - tests/governance/ui-direction-contract.test.ts
  - tests/governance/ui-accessibility-contract.test.ts
  - docs/ui-spec/PROGRESS.md and this receipt
Tests added/updated:
  - tests/governance/ui-direction-contract.test.ts: test title and expected status changed Draft -> Approved.
  - tests/governance/ui-accessibility-contract.test.ts: test title and expected status changed Draft -> Approved.
  - docs/ui-spec/06-traceability-index.md regenerated with `npm run ui:traceability` so spec statuses show Approved.
Red evidence (test failed before):
  - No runtime/product behavior change; this is an owner-approved status sync. The status assertions were updated in the same change as the owner approval rather than against a missing feature; no assertion was weakened or removed.
Green evidence (commands + result):
  - `npm run ui:traceability` -> wrote docs/ui-spec/06-traceability-index.md (18 specs, 161 scenarios).
  - `npm run verify:governance` -> exit 0: design tokens current, component catalogue current, traceability index current (18 specs, 161 scenarios), feature registry OK (19 features, 16 protected, 3 active, 271 mappings; 12 pre-existing uiSpecs warnings), skipped-test check OK, agent-doc check OK; 8 governance test files / 43 tests passed.
Coverage delta: none (docs/tests-only change; full `npm run verify` not rerun for this docs-only unit).
Risk / rollback: docs-only, no runtime change; rollback is this commit. No schema/auth/API/RLS/registry change.
Docs updated: the UI spec files listed above, READMEs, decision log, generated traceability index, PROGRESS.md.
```

## UI addendum (plan §10.2)

- **Spec IDs / versions:** `UI-ANALYTICS-01`, `UI-CARD-01`, `UI-COMPOSER-01`, `UI-FORM-01`, `UI-OVERLAY-01`, `UI-PANEL-01`, `UI-SHELL-01`, `UI-JOURNEY-01`…`UI-JOURNEY-05`, `UI-GEO-01`, `UI-DIR-01`, `UI-A11Y-01` moved Draft → Approved (owner, 2026-12-27).
- **Component contracts followed:** this unit records approval only; no code implements these contracts yet beyond earlier receipts.
- **Viewports/themes/locales run:** not applicable (docs/tests only).
- **Before/after screenshots:** none; `playwright-report/` untouched.
- **Baseline review outcome:** no visual baseline changes.
- **Automated / manual a11y results:** automated governance tests passed. Manual accessibility passes (human keyboard-only journey, NVDA/VoiceOver, 200% zoom, forced-colors, reduced-motion human pass, touch-target spot check) were not run and remain open.
- **Ratchet deltas:** none.
- **Open items:** manual checklist not run; gated copy fixes in `docs/GLOSSARY.md` remain findings only; Footer marquee pause control (N-12) and 10 px disclaimer review remain open; remaining compact controls outside N-05 remain in the spot check; stacked-overlay Escape behavior remains unverified; direction E2E scenarios remain missing for listed surfaces; open questions in each approved spec remain open; `docs/features.json` `uiSpecs` linkage is pending explicit approval (protected registry).
