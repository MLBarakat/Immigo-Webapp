# Change receipt — Phase 4 responsive viewport matrix and rules

**Date:** 2026-12-26
**Branch / commit:** `dev`, based on `16d008b`

```text
Feature ID: F-06, F-08, F-10, F-17, F-19 (geometry contract UI-GEO-01; no behavior change)
Behavior change: none user-visible. Adds the Q11 named viewport registry, an optional viewportCategories schema field, and documents the responsive rules in the geometry contract.
Files changed:
  - tests/governance/ui-responsive-matrix.test.ts (new)
  - tests/ui-agent/ui-acceptance.json (viewports + viewportCategories added; all 157 scenarios unchanged)
  - tests/ui-agent/schemas/ui-acceptance.schema.json (optional viewportCategories property)
  - package.json (new governance test added to verify:governance)
  - docs/ui-spec/03-layout-and-responsive.md
  - docs/ui-spec/PROGRESS.md
  - docs/receipts/2026-12-26-Phase4-responsive-matrix-receipt.md (this file)
Tests added/updated: tests/governance/ui-responsive-matrix.test.ts (4 tests).
Red evidence (test failed before): npx vitest run tests/governance/ui-responsive-matrix.test.ts -> 4 failed (tabletPortrait missing; viewportCategories missing; schema field missing; doc missing named viewports/rules).
Green evidence (commands + result):
  - npx vitest run tests/governance/ui-responsive-matrix.test.ts -> 4 passed
  - npm run verify:governance -> exit 0; token/catalogue/traceability index checks current (16 specs, 157 scenarios); feature registry 19 features / 271 mappings; skipped tests OK; agent docs OK; 5 governance files / 23 tests passed
Coverage delta: none (governance test only; no production code changed).
Risk / rollback: none user-visible; revert this docs/tests commit.
Docs updated: docs/ui-spec/03-layout-and-responsive.md, docs/ui-spec/PROGRESS.md.
```

## UI addendum (plan §10.2)

- **Spec IDs / versions:** `UI-GEO-01` (Draft; header `reviewed: 2026-12-26`, `commit: ccd030f`). Journey specs remain Draft at `fecf317`.
- **Component contracts followed:** geometry contract `docs/ui-spec/03-layout-and-responsive.md` only; no component code touched.
- **Viewports/themes/locales run:** no Playwright run for this unit. The new viewport entries are registry targets, not verified runs.
- **Before/after screenshots:** none (no visible change).
- **Baseline review outcome:** none.
- **Automated / manual a11y results:** governance tests only; manual keyboard/a11y checklist not run.
- **Ratchet deltas:** none (token baseline untouched). New governance test added to `verify:governance` under approved Q2.
- **Open items:** tablet portrait/landscape, short landscape and 1920 shell geometry checks not written; only `HelpPopover` subscribes to `visualViewport` resize; one-handed reach is a manual rule; 320 px reflow row needs its geometry check.
- **Gated items not implemented:** any visible fix (copy, direction refactor, reduced motion, layout change exposed by the extra viewports).
