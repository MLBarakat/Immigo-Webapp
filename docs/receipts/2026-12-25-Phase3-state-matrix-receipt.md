# Change receipt — Phase 3 state matrix (§7.4)

**Date:** 2026-12-25
**Branch / commit:** `dev`, based on `54361c6`

```text
Feature ID: n/a (governance test + generated doc; supports F-04, F-06, F-19)
Behavior change: none user-visible. Adds the generated state/composer/card matrix.
Files changed: tests/governance/ui-state-matrix.test.ts (new), docs/ui-spec/journeys/06-state-matrix.md (generated), docs/ui-spec/06-traceability-index.md (regenerated, 16 specs), docs/ui-spec/README.md, docs/ui-spec/PROGRESS.md, package.json (verify:governance runs the new test), this receipt.
Tests added/updated: tests/governance/ui-state-matrix.test.ts — 4 tests (named contexts, exhaustive gate grid, composer mapping, generated-doc drift).
Red evidence (test failed before): n/a (new test and doc generated together; the drift assertion failed until the doc was generated).
Green evidence (commands + result):
  - UPDATE_UI_STATE_MATRIX=1 npx vitest run tests/governance/ui-state-matrix.test.ts → 4 passed
  - npm run ui:traceability → wrote 06-traceability-index.md (16 specs, 157 scenarios)
  - npm run verify:governance → exit 0 (19 tests passed across 4 governance files)
Coverage delta: n/a (test-only file).
Risk / rollback: governance gate addition; revert this commit.
Docs updated: README file map, PROGRESS, generated state matrix and traceability index.
```

## UI addendum (plan §10.2)

- **UI spec IDs and versions:** UI-MATRIX-01 (v1, Draft).
- **Component contracts followed:** `specs/card-system.md`, `03-layout-and-responsive.md`.
- **Viewports / themes / locales run:** none (governance test only).
- **Before/after screenshots:** none (no visible change).
- **Baseline review outcome:** no baseline change.
- **Automated and manual a11y results:** none run.
- **Ratchet deltas:** none.
- **Deviations and approved exceptions:** the generated doc notes the `CARD_ORDER` constant vs `resolveCards` order disagreement as an open question for the owner; no code change made.
- **Untested combinations:** composer mapping is asserted as a static table against ADR 0011 and the `endedSituation` mapping; it is not rendered.
