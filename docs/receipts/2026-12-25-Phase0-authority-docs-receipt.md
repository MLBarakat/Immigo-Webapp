# Change receipt — Phase 0 UI authority docs

Date: 2026-12-25
Branch: `dev`
Plan: UI Specification and Design System Implementation Plan v1 §4 (Phase 0) and §19.1 (owner approvals Q1, Q2, Q4, Q13, Q14)

## AGENTS.md change receipt

```text
Feature ID: n/a (docs only; supports UI governance for all features, F-19 included)
Behavior change: No runtime behavior. Adds the UI authority map, UI constitution, document freshness table, and seeded decision log.
Files changed:
  docs/ui-spec/README.md (new)
  docs/ui-spec/00-ui-constitution.md (new)
  docs/ui-spec/FRESHNESS.md (new)
  docs/ui-spec/decisions/ui-decision-log.md (new)
  docs/ui-spec/PROGRESS.md (updated running log)
  specs/README.md (pointer to docs/ui-spec/README.md)
  docs/receipts/2026-12-25-Phase0-authority-docs-receipt.md (this file)
Tests added/updated: none (docs only; governance check covers registry/docs integrity)
Red evidence (test failed before): n/a (not a behavior change)
Green evidence (commands + result):
  npm run verify:governance -> Feature registry OK: 19 features (16 protected, 3 active), 272 test mappings; Skipped/focused test check OK; Agent-document and workflow check OK.
Coverage delta: none
Risk / rollback: Documentation only; revert the commit to undo.
Docs updated: the files listed above.
```

## UI addendum (plan §10.2)

- **UI spec IDs / versions:** `docs/ui-spec/README.md` v1.0.0; `docs/ui-spec/00-ui-constitution.md` v1.0.0; `FRESHNESS.md`; `decisions/ui-decision-log.md`. No component spec yet (Phase 2).
- **Component contracts followed:** none yet (contracts begin in Phase 2; card action-row contract is in progress under Phase 0A).
- **Viewports / themes / locales tested:** none; no rendered change.
- **Before / after screenshots:** none; docs only.
- **Baseline review outcome:** no screenshot baselines touched.
- **Automated / manual a11y results:** none; docs only.
- **Ratchet deltas:** none in this commit.
- **Deviations / approved exceptions:** plan §4.1 item 6 (AGENTS.md and adapter line) and §4.2 (`uiSpecs` field in `features.json` + `check-feature-coverage.mjs`) are approved (Q2) but deliberately not in this unit; they are separate small units (one governance change at a time, warning-only first). `docs/ui-spec/00-ui-constitution.md` cites the plan §19.2 stop gate rather than duplicating every number.
- **Untested combinations:** none applicable.

## Verification notes

- `npm run verify:governance` passed on 2026-12-25 at working tree based on `dev` `5ca50f6`.
- The full `npm run verify` was not run for this docs-only unit because the working tree also holds intentionally red Phase 0A conformance tests pending the §19.2 owner answer.
- `check-ui-traceability.mjs` passed: scenarios=157, specsFound=52, idsReferenced=156 (CRD-36…CRD-45 registered as `planned` with the geometry spec).
