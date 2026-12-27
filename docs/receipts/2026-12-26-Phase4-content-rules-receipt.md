# Change receipt — Phase 4 content and microcopy rules

**Date:** 2026-12-26
**Branch / commit:** `dev`, based on `06fff2f` (commit on `dev`; not pushed)

```text
Feature ID: F-10 (supports plan §8.4 Content and microcopy, GAP-13); no behavior change
Behavior change: none user-visible. Extends docs/GLOSSARY.md (do not replace) with
content/microcopy rules: sentence case, button verb rules, error message shape
(what happened · what is preserved · what to do), empty-state shape, reading-level
target, banned/retired terms, and locale length budgets per component. Gated copy
findings are reported as open questions; no copy is silently fixed. Adds a
governance contract test wiring the glossary rules into verify:governance.
Files changed:
  - docs/GLOSSARY.md (extended with Content and microcopy rules; existing term
    table preserved unchanged)
  - tests/governance/ui-content-rules.test.ts (new; 10 tests)
  - package.json (verify:governance includes the new governance test)
  - docs/ui-spec/PROGRESS.md (current position + P4-content-rules plan/evidence)
  - docs/receipts/2026-12-26-Phase4-content-rules-receipt.md (this file)
Tests added/updated:
  - tests/governance/ui-content-rules.test.ts (10 tests)
Red evidence (test failed before):
  - npx vitest run tests/governance/ui-content-rules.test.ts -> 7 failed: sentence
    case, button verb rules, error message shape ("what happened"/"what is
    preserved"/"what to do"), empty-state shape, reading-level target,
    banned/retired terms, and locale length-budget rules were all absent from
    docs/GLOSSARY.md. No assertion weakened.
Green evidence (commands + result):
  - npx vitest run tests/governance/ui-content-rules.test.ts -> 10 passed
  - npm run verify:governance -> exit 0: design tokens current, component
    catalogue current (98 files), traceability index current (18 specs / 161
    scenarios), feature registry OK (19 features / 271 mappings; pre-existing
    uiSpecs warnings), skipped-test check OK, agent-document check OK; 8
    governance files / 40 tests passed
  - npm run typecheck:test -> clean
  - npm run lint -> clean
  - npx vitest run (full suite) -> 210 test files / 1960 tests passed (1 file /
    3 tests pre-existing skipped)
Coverage delta: no thresholds changed and no production behavior changed. New
governance test adds no production code; runtime coverage unaffected.
Risk / rollback: none user-visible; glossary is descriptive and any copy change
stays gated by §19.2. Revert the docs/tests commit on dev.
Docs updated: docs/GLOSSARY.md, docs/ui-spec/PROGRESS.md.
```

## UI addendum (plan §10.2)

- **Spec IDs / versions:** `docs/GLOSSARY.md` content rules support plan §8.4 Content and microcopy (GAP-13). `docs/GLOSSARY.md` version 1.0.0, date 2026-12-09 (term table unchanged); content-rules sections appended 2026-12-26. No spec status changed; journey specs remain Draft.
- **Component contracts followed:** `docs/ui-spec/00-ui-constitution.md` (change classes C1/C2/C3); `docs/plans/ImmiGO_UI_Specification_and_Design_System_Implementation_Plan_v1.md` §8.4.
- **Viewports/themes/locales run:** none for this docs-only change. Content rules apply to all four locales (`en-US`, `es-ES`, `fr-FR`, `ar-SA`) and both themes conceptually; the cheap objective retired-term gate runs in `src/i18n/__tests__/retiredTerms.test.ts` across all four locales (12 tests, passed).
- **Before/after screenshots:** none (no visible change).
- **Baseline review outcome:** none; visual baselines and `playwright-report/` untouched.
- **Automated / manual a11y results:** governance test locks glossary sections (sentence case, button verbs, error shape, empty state, reading level, banned/retired terms, locale length budgets). Manual accessibility checklist not run for this unit.
- **Ratchet deltas:** none. New governance test (`ui-content-rules.test.ts`) added to `verify:governance`.
- **Open items:** measuring locale clipping against rendered es-ES / fr-FR / ar-SA UI is a gated visual change; length budgets are stated but not yet measured; any glossary term add/remove/rename needs a C2 proposal and all four locales updated together.
- **Gated items not implemented:** rewriting technical-jargon error copy to the three-part shape ("what happened · preserved · do"), converting noun-phrase button labels to verb-led labels, and any length-budget-driven shortening all require a §19.2 impact note before implementation.
