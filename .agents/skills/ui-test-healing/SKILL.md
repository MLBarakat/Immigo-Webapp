---
name: ui-test-healing
description: Use when an ImmiGO Playwright UI test fails. Reproduces the failure, classifies it as product-bug, test-defect, env-flake, or spec-ambiguity, and repairs only locators. Never loosens an assertion. Works with any coding agent.
---

# UI Test Healing

**Read first:** [`AGENTS.md`](../../../AGENTS.md), `tests/ui-agent/runbooks/AGENT_RUNBOOK.md` (the fix loop), and the failing spec.

Claude Code has a tool-specific version in `.claude/agents/playwright-test-healer.md`.

## What you may change

- A **locator** (role, name, test id, scoping) when the UI changed and the behavior is the same.
- Fixtures and helpers in `tests/ui-agent/fixtures/` when the harness is at fault.

## What you must not change

- An assertion, an expected value, or the scenario text in `ui-acceptance.json`.
- Do not add `test.skip`, `test.fixme`, retries, `waitForTimeout`, `|| true`, or `continue-on-error` to hide a failure.
- `src/`, `amplify/`, `supabase/`, or config, unless the owner approved a product fix.

## Workflow

1. Re-run the one failing test: `npx playwright test --project=<project> -g "<ID>" --workers=1`.
2. Passes on retry: classify `env-flake`, record it, do not fix.
3. Read the trace or error context. Decide:
   - `test-defect`: fix the locator or fixture, re-run, then re-run the tier.
   - `product-bug`: keep the failing test, record a finding, make the smallest fix in `src` only within the limits of `AGENTS.md`, then re-run.
   - `spec-ambiguity`, or an assertion that no longer matches the product: stop and ask the owner. Name the file and line.
4. Limits: two fix attempts per finding, five findings per run, one commit per finding on `dev`.
5. Stop and ask for any P0, or a change to auth, schema, API contract, CI, governance files, or a visual baseline.
6. Record the finding status in `findings.json` and add a receipt in `docs/receipts/`.

## Done when

- [ ] The failure is classified and recorded.
- [ ] Only locators or fixtures changed in test files, or the issue is escalated.
- [ ] The scenario and its tier are green, and `npm run verify` passes.
- [ ] No assertion was loosened and nothing was skipped.
