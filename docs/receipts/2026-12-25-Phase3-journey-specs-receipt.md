# Change receipt — Phase 3 journey specs

**Date:** 2026-12-25
**Branch / commit:** `dev`, based on `fecf317`

```text
Feature ID: n/a (docs only; supports F-01, F-02, F-03, F-04, F-05, F-06, F-08, F-16, F-17, F-18, F-19)
Behavior change: none user-visible. Adds five Draft journey specs and the §7.2 rules as docs.
Files changed: docs/ui-spec/journeys/README.md, 01-onboarding-first-activity.md, 02-interview.md, 03-practice-study.md, 04-daily-return.md, 05-interruption-recovery.md; docs/ui-spec/README.md, PROGRESS.md; regenerated docs/ui-spec/04-component-catalogue.md, docs/ui-spec/06-traceability-index.md; this receipt.
Tests added/updated: none (docs only).
Red evidence (test failed before): n/a (docs only).
Green evidence (commands + result):
  - npm run ui:inventory → wrote 04-component-catalogue.md (98 files; FocusOnboardingCard has-spec flipped to yes)
  - npm run ui:traceability → wrote 06-traceability-index.md (15 specs, 157 scenarios)
  - npm run verify:governance → exit 0 (token check, inventory check, traceability check, feature registry 271 mappings, skipped tests, agent docs, 3 vitest files / 15 tests passed)
Coverage delta: none.
Risk / rollback: docs only; revert this commit.
Docs updated: journeys index + five specs, README file map, PROGRESS.
```

## UI addendum (plan §10.2)

- **UI spec IDs and versions:** UI-JOURNEY-01 … UI-JOURNEY-05 (v1, Draft).
- **Component contracts followed:** references `specs/card-system.md`, `specs/composer-activity.md`, `specs/panel-primitives.md`, `03-layout-and-responsive.md`.
- **Viewports / themes / locales run:** none (docs only).
- **Before/after screenshots:** none (no visible change).
- **Baseline review outcome:** no baseline change.
- **Automated and manual a11y results:** none run (docs only).
- **Ratchet deltas:** none.
- **Deviations and approved exceptions:** none.
- **Untested combinations:** n/a.
