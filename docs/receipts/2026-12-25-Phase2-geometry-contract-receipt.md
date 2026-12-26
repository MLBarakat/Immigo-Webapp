# Change receipt — Phase 2 geometry contract (§6.4)

**Date:** 2026-12-25
**Branch:** `dev` (local commit only; not pushed)

```text
Feature ID: n/a (UI plan §6.4, Phase 2; supports F-06/F-08/F-10/F-17/F-19)
Behavior change: none user-visible. Adds the Draft geometry contract.
Files changed: docs/ui-spec/03-layout-and-responsive.md (new), docs/ui-spec/04-component-catalogue.md (regenerated), docs/ui-spec/README.md, docs/ui-spec/PROGRESS.md, docs/receipts/2026-12-25-Phase2-geometry-contract-receipt.md
Tests added/updated: none (docs only)
Red evidence (test failed before): n/a (docs only)
Green evidence (commands + result):
  - npm run ui:inventory -> wrote docs/ui-spec/04-component-catalogue.md (98 files)
  - npm run verify:governance -> passed (see below)
Coverage delta: n/a
Risk / rollback: low; docs only. Rollback is this single commit.
Docs updated: 03-layout-and-responsive.md (new), 04-component-catalogue.md (generated), README.md, PROGRESS.md
```

## UI addendum (plan §10.2)

- **Spec ID:** UI-GEO-01 (`03-layout-and-responsive.md`), status **Draft**, awaiting owner review.
- **Contracts:** consolidates shell variants, breakpoints, height buckets and panel defaults, widths, scroll owners, sticky regions, safe areas, card fit and z-layers from code at `da7cae9`.
- **Viewports / themes / locales:** no change. Approved viewports recorded.
- **Before/after screenshots:** not applicable.
- **Ratchet counts:** unchanged.
- **Deviations:** none.
- **Untested combinations:** tablet, short-landscape and 1920 px shell geometry fixtures are listed as an open item (not started).
- **Baseline outcome:** unchanged.
- **A11y results:** no runtime change; records current touch-target gaps and safe-area coverage.

## Notes

- Open questions for the owner: panel width requirement (Q3), height bucket read once per mount, 768 px breakpoint consistency, missing top safe-area handling.
- Next Phase 2 units (docs/scripts only): `App.tsx` ownership mapping (§6.5), optional `uiSpec`/`component` scenario fields and generated spec index (§6.6).
