# Change receipt — Phase 0 `uiSpecs` registry linkage (warning-only)

Date: 2026-12-25
Branch: `dev`
Plan: UI plan §4.2 (Q2 approval: governance edits, warning-only first)

## AGENTS.md change receipt

```text
Feature ID: n/a (governance script; supports F-01..F-19 UI traceability)
Behavior change: scripts/check-feature-coverage.mjs now accepts an optional uiSpecs array per feature. Listed spec paths must exist and declare the feature ID in YAML front-matter features. A component feature without uiSpecs produces a warning only (non-blocking) until component contracts land. No runtime behavior.
Files changed:
  scripts/check-feature-coverage.mjs
  docs/ui-spec/README.md (registry note)
  docs/receipts/2026-12-25-Phase0-uiSpecs-linkage-receipt.md
Tests added/updated: none (governance script checked by verify:governance)
Red evidence (test failed before): n/a for a warning-only addition; strict validation only runs when uiSpecs is present.
Green evidence (commands + result): npm run verify:governance -> Feature registry OK: 19 features (16 protected, 3 active), 272 test mappings; 12 uiSpecs warnings; Skipped/focused test check OK; Agent-document and workflow check OK.
Coverage delta: none
Risk / rollback: Warning-only; revert the commit to undo.
Docs updated: docs/ui-spec/README.md registry note.
```

## UI addendum

- **UI spec IDs / versions:** `docs/ui-spec/README.md` v1.0.0.
- **Component contracts followed:** none yet.
- **Viewports / themes / locales tested:** none; no rendered change.
- **Before / after screenshots:** none.
- **Baseline review outcome:** no baselines touched.
- **Automated / manual a11y results:** none; no UI change.
- **Ratchet deltas:** none.
- **Deviations / approved exceptions:** No feature carries `uiSpecs` yet because component contracts are Phase 2 work; the check is warning-only as approved.
- **Untested combinations:** none applicable.

## Verification notes

- `npm run verify:governance` passed on 2026-12-25.
- Strict mode (fail on missing `uiSpecs`) is not enabled in this unit; the plan says warning-only for one phase.
