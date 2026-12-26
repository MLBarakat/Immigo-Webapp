# Change receipt — Phase 2 component catalogue (§6.1)

**Date:** 2026-12-25
**Branch:** `dev` (local commit only; not pushed)

```text
Feature ID: n/a (UI plan §6.1, Phase 2; supports all component features)
Behavior change: none user-visible. Adds a generated component inventory and a staleness check.
Files changed: scripts/generate-ui-inventory.mjs, docs/ui-spec/04-component-catalogue.md, docs/ui-spec/README.md, docs/ui-spec/PROGRESS.md, package.json, docs/receipts/2026-12-25-Phase2-component-catalogue-receipt.md
Tests added/updated: none (generator has --check; package.json verify:governance now runs it and the fonts governance test)
Red evidence (test failed before): n/a (docs/tooling only)
Green evidence (commands + result):
  - node scripts/generate-ui-inventory.mjs -> wrote docs/ui-spec/04-component-catalogue.md (98 files)
  - node scripts/generate-ui-inventory.mjs --check -> Component catalogue is up to date.
  - npm run verify:governance -> passed (see below)
Coverage delta: n/a
Risk / rollback: low; docs and scripts only. Rollback is this single commit.
Docs updated: 04-component-catalogue.md (generated), README.md file map, PROGRESS.md
```

## Notes

- The generator uses the existing `typescript` devDependency (no new package) to read exports and props types.
- Classification per plan §6.1: `shared` ≥ 3 production importers (14), `feature-local` 1–2 importers (79), `private` 0 production importers (5).
- `has-test` counts test files under `src/**/__tests__` and `tests/` that import the file.
- `verify:governance` now also runs `tests/governance/self-hosted-fonts.test.ts` (added with the fonts unit).
