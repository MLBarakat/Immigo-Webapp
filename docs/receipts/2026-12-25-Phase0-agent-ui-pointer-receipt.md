# Change receipt — Phase 0 agent-doc pointer to the UI spec entry point

Date: 2026-12-25
Branch: `dev`
Plan: UI plan §4.1 item 6 (Q2 approval: governance edits, one small unit)

## AGENTS.md change receipt

```text
Feature ID: n/a (governance docs; UI work entry point)
Behavior change: No runtime behavior. AGENTS.md and the six thin tool adapters add one line pointing to docs/ui-spec/README.md for UI work (authority map and UI change classes).
Files changed:
  AGENTS.md
  CLAUDE.md
  GEMINI.md
  .github/copilot-instructions.md
  .cursor/rules/000-immigo.mdc
  .agents/CLAUDE.md
  .agents/GEMINI.md
  docs/ui-spec/PROGRESS.md (status)
  docs/receipts/2026-12-25-Phase0-agent-ui-pointer-receipt.md
Tests added/updated: none (check-agent-docs.mjs verifies adapters point to AGENTS.md and stay thin)
Red evidence (test failed before): n/a (docs only)
Green evidence (commands + result): npm run verify:governance -> Feature registry OK; Skipped/focused test check OK; Agent-document and workflow check OK.
Coverage delta: none
Risk / rollback: Documentation only; revert the commit to undo.
Docs updated: files listed above.
```

## UI addendum

- **UI spec IDs / versions:** `docs/ui-spec/README.md` v1.0.0.
- **Component contracts followed:** none yet.
- **Viewports / themes / locales tested:** none; no rendered change.
- **Before / after screenshots:** none.
- **Baseline review outcome:** no baselines touched.
- **Automated / manual a11y results:** none; no UI change.
- **Ratchet deltas:** none.
- **Deviations / approved exceptions:** The UI addendum to AGENTS.md from plan §10.1 and the `ui-spec-conformance` skill are Phase 6 work, not part of this one-line pointer.
- **Untested combinations:** none applicable.
