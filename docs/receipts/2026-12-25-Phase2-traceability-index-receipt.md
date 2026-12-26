# Change receipt — Phase 2 traceability schema and generated index (§6.6)

**Date:** 2026-12-25
**Branch:** `dev` (local commit only; not pushed)

```text
Feature ID: n/a (UI plan §6.6, Phase 2; supports all UI scenarios)
Behavior change: none user-visible. Adds the acceptance schema with optional uiSpec/component fields and a generated traceability index with a drift check.
Files changed: tests/ui-agent/schemas/ui-acceptance.schema.json (new), scripts/generate-ui-traceability-index.mjs (new), docs/ui-spec/06-traceability-index.md (new, generated), docs/ui-spec/04-component-catalogue.md (regenerated), docs/ui-spec/README.md, docs/ui-spec/PROGRESS.md, package.json, docs/receipts/2026-12-25-Phase2-traceability-index-receipt.md
Tests added/updated: none (generator --check and validation run in verify:governance)
Red evidence (test failed before): n/a (docs/tooling only)
Green evidence (commands + result):
  - node scripts/generate-ui-traceability-index.mjs -> wrote docs/ui-spec/06-traceability-index.md (10 specs, 157 scenarios)
  - node scripts/generate-ui-traceability-index.mjs --check -> Traceability index is up to date
  - npm run verify:governance -> passed (see below)
Coverage delta: n/a
Risk / rollback: low; docs, schema and scripts only. Rollback is this single commit.
Docs updated: 06-traceability-index.md (generated), 04-component-catalogue.md (generated), README.md, PROGRESS.md
```

## UI addendum (plan §10.2)

- **Spec ID:** UI-TRACE-01 (`06-traceability-index.md`), generated.
- **Contracts:** index maps 10 specs to front-matter scenarios and snapshots, flags specs with no scenarios (`UI-TOKENS-01`, `UI-CATALOGUE-01`), and keeps behaviour (156) and visual (1: VIS-01) scenarios apart per GAP-15.
- **Schema:** `tests/ui-agent/schemas/ui-acceptance.schema.json` documents the existing registry fields and adds optional `uiSpec` (must be a spec id under `docs/ui-spec`) and `component` (must appear in the catalogue).
- **Viewports / themes / locales:** no change. No scenario data edited.
- **Before/after screenshots:** not applicable.
- **Ratchet counts:** unchanged.
- **Deviations:** none. `verify:governance` extended (allowed by approved Q2 governance edits).
- **Untested combinations:** n/a.
- **Baseline outcome:** unchanged.
- **A11y results:** no runtime change.

## Notes

- No scenario has `uiSpec` or `component` yet; both fields are optional, so the index lists 157 unlinked scenarios until the owner or a later unit links them.
- Phase 2 docs/scripts work is now complete; contracts 1–4 still need the owner's Draft → Approved review (§6.7 exit criteria). Phase 1 component token migration needs before/after visual proof (gated); Phase 1B primitives are the next non-gated build step.
