# Change receipt — Phase 2 component contracts (§6.2–6.3)

**Date:** 2026-12-25
**Branch:** `dev` (local commit only; not pushed)

```text
Feature ID: n/a (UI plan §6.2–6.3, Phase 2; supports all component features)
Behavior change: none user-visible. Adds seven Draft component contracts and their index.
Files changed: docs/ui-spec/specs/README.md, docs/ui-spec/specs/card-system.md, docs/ui-spec/specs/composer-activity.md, docs/ui-spec/specs/panel-primitives.md, docs/ui-spec/specs/overlays.md, docs/ui-spec/specs/forms-settings.md, docs/ui-spec/specs/analytics-reports.md, docs/ui-spec/specs/shell.md, docs/ui-spec/04-component-catalogue.md (regenerated), docs/ui-spec/README.md, docs/ui-spec/PROGRESS.md, docs/receipts/2026-12-25-Phase2-component-contracts-receipt.md
Tests added/updated: none (docs only; catalogue has-spec flags regenerate through the existing generator)
Red evidence (test failed before): n/a (docs only)
Green evidence (commands + result):
  - npm run ui:inventory -> wrote docs/ui-spec/04-component-catalogue.md (98 files; 15 shared, 78 feature-local, 5 private)
  - npm run verify:governance -> passed (tokens check, catalogue check, feature registry 271 mappings, skipped tests, agent docs, 15 governance tests)
Coverage delta: n/a
Risk / rollback: low; docs only. Rollback is this single commit.
Docs updated: specs/* (new), 04-component-catalogue.md (generated), README.md file map, PROGRESS.md
```

## UI addendum (plan §10.2)

- **Spec IDs:** UI-CARD-01, UI-COMPOSER-01, UI-PANEL-01, UI-OVERLAY-01, UI-FORM-01, UI-ANALYTICS-01, UI-SHELL-01 — all **Draft**, awaiting owner review (Draft → Approved).
- **Contracts:** written from the code and tests at `da7cae9` using the plan §6.2 template; each ends with open questions for a decision-log entry, not agent choices.
- **Viewports / themes / locales:** none changed; contracts record current behaviour.
- **Before/after screenshots:** not applicable (no UI change).
- **Ratchet counts:** unchanged (card-action ratchet 4 passed, token ratchet 7 passed, self-hosted fonts 4 passed).
- **Deviations:** none.
- **Untested combinations:** n/a.
- **Baseline outcome:** unchanged; no baseline touched.
- **A11y results:** no runtime change; contracts list the current a11y rules and open gaps (modal close targets, AppLoadingOverlay semantics, compact chips).

## Notes

- The catalogue was regenerated because `has-spec` counts files named in `docs/ui-spec/*.md`; new contract mentions flip those flags by design.
- Next Phase 2 units (docs/scripts only, not gated): `03-layout-and-responsive.md` geometry contract (§6.4), `App.tsx` ownership mapping (§6.5), optional `uiSpec`/`component` scenario fields and generated spec index (§6.6).
