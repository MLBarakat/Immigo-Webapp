# Change receipt — Phase 6 close-out and consistency report correction

**Date:** 2026-12-28
**Branch:** `dev` (local only; not pushed)
**Plan items:** §10 Phase 6 agent enforcement (close-out), §16 consistency coverage report correction

```text
Feature ID: n/a (governance/docs; supports all UI features)
Behavior change: none user-visible. Marks Phase 6 exit criteria done in the status table, corrects stale Draft contract statuses in the current-position table, corrects the §16 coverage report to reflect the 2026-12-27 owner approvals, and records the correction in the decision log.
Files changed:
  - docs/ui-spec/PROGRESS.md
  - docs/ui-spec/decisions/ui-decision-log.md
  - docs/receipts/2026-12-28-Phase6-closeout-receipt.md
Tests added/updated: none (docs only)
Red evidence (test failed before): not applicable (docs-only correction; no behavior/test change)
Green evidence (commands + result):
  - node scripts/check-agent-docs.mjs -> Agent-document and workflow check OK.
  - npm run verify:governance -> exit 0: design tokens/catalogue/traceability up to date (20 specs, 161 scenarios); feature registry OK 19 features / 271 mappings with the 12 pre-existing uiSpecs warnings; skipped-test check OK; agent-document check OK; UI lint ratchet OK (189 files; jsx-a11y rules 7; buttonNoType 50/50; windowConfirm 1/1; windowAlert 0/0; physicalDirectionClass 23/23); 10 governance test files / 60 tests passed.
Coverage delta: none
Risk / rollback: none; rollback is this docs commit. No schema/auth/API/RLS/registry/spec status/baseline change.
Docs updated: docs/ui-spec/PROGRESS.md, docs/ui-spec/decisions/ui-decision-log.md, this receipt.
```

## Phase 6 exit criteria (§10.3) status

| Criterion | Status | Evidence |
|---|---|---|
| Playbook merged | Met | `51cf59d`; `.agents/skills/ui-spec-conformance/SKILL.md`; indexed in `.agents/skills/README.md` and `docs/ui-spec/README.md` |
| `check-agent-docs.mjs` verifies the addendum and skill | Met | `51cf59d`; `scripts/check-agent-docs.mjs` wired into `verify:governance` and `verify.yml` |
| One real UI change completed end-to-end with the new receipt as pilot | Met | `ab629e2` (`CardFrame` semantic tokens); `b588afd` (receipt addendum + §16 report); receipt `docs/receipts/2026-12-27-Phase6-pilot-card-surface-tokens-receipt.md` |

**Known limits:** the pilot visual tier (`ui-visual`, pinned Docker) was not run; proof is host-Chromium before/after screenshots. Full card Playwright suite did not complete in the pilot. Lint-ratchet debt (33 jsx-a11y, 50 `<button>` without `type`, 1 `window.confirm`, 23 physical direction classes) remains deferred to gated fixes. No target surface group has all five §16 layers yet.
