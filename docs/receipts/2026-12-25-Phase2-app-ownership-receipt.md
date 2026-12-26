# Change receipt — Phase 2 App.tsx ownership mapping (§6.5)

**Date:** 2026-12-25
**Branch:** `dev` (local commit only; not pushed)

```text
Feature ID: n/a (UI plan §6.5, Phase 2; supports all component features)
Behavior change: none user-visible. Catalogue generator now also documents what App.tsx owns.
Files changed: scripts/generate-ui-inventory.mjs, docs/ui-spec/04-component-catalogue.md (regenerated), docs/ui-spec/README.md, docs/ui-spec/PROGRESS.md, docs/receipts/2026-12-25-Phase2-app-ownership-receipt.md
Tests added/updated: none (generator --check covers drift through verify:governance)
Red evidence (test failed before): n/a (docs/tooling only)
Green evidence (commands + result):
  - npm run ui:inventory -> wrote docs/ui-spec/04-component-catalogue.md (98 files)
  - npm run verify:governance -> passed (see below)
Coverage delta: n/a
Risk / rollback: low; docs and generator only. Rollback is this single commit.
Docs updated: 04-component-catalogue.md (generated App.tsx ownership section), README.md, PROGRESS.md
```

## UI addendum (plan §10.2)

- **Spec ID:** UI-CATALOGUE-01 (generated catalogue), extended with the plan §6.5 section.
- **Contracts:** `App.tsx` ownership is generated from the source: 21 rendered components grouped as overlay (9), card (1: `CardHost`), panel (3 + `PanelLayoutProvider`), activity (2), report (1), shell (4); 24 `useEffect` rows with line, enclosing component (`ConversationWorkspace` 22, `AppContent` 2) and dependencies.
- **Viewports / themes / locales:** no change.
- **Before/after screenshots:** not applicable.
- **Ratchet counts:** unchanged.
- **Deviations:** none. `App.tsx` was not refactored (plan §6.5).
- **Untested combinations:** n/a.
- **Baseline outcome:** unchanged.
- **A11y results:** no runtime change.
- **Backlog item:** add a characterization test before any extraction from `App.tsx`; only `src/__tests__/App.cardCharacterization.test.tsx` exists today and covers the card stage.

## Notes

- Next Phase 2 unit: traceability (§6.6) — optional `uiSpec`/`component` scenario fields, schema extension in `tests/ui-agent/schemas/`, generated spec → scenarios → snapshots index that flags specs with none.
