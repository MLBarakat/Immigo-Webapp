---
name: ui-test-planning
description: Use when exploring the running ImmiGO app to find UI behavior worth testing, or when turning a scenario or finding into a written test plan. Explores a local build, then writes plans that map to scenario IDs in tests/ui-agent/ui-acceptance.json. Works with any agent that can drive a browser.
---

# UI Test Planning

**Read first:** [`AGENTS.md`](../../../AGENTS.md), `tests/ui-agent/runbooks/AGENT_RUNBOOK.md`, `tests/ui-agent/README.md`, `tests/ui-agent/ui-acceptance.json`.

Claude Code has a tool-specific version of this role in `.claude/agents/playwright-test-planner.md`. This skill is the tool-neutral version.

## Rules

- Explore only a **local** build: `npm run dev -- --mode e2e` against local Supabase (API `127.0.0.1:55321`). If any request goes to another host, stop and report BLOCKED.
- Work on `dev` only. Never put secrets in plans, screenshots, or reports.
- Exploration is advisory. A plan is not a verdict; only Playwright results are.
- Every plan item maps to a scenario ID in `ui-acceptance.json`. Reuse an existing ID; if none fits, propose a new one with phase, tier, persona, and expected result.
- Use the seeded personas and the engine-driven mocks from `tests/ui-agent/fixtures/uiTest.ts`. Do not invent data.
- Do not plan a UI test for logic that lives only on the server (grading, `used_hint`, idle caps). Point at the unit or flow test that covers it and propose a waiver.

## Workflow

1. Read the scenario catalogue and find what is `planned`, plus any open finding.
2. Open `tests/ui-agent/specs/seed.spec.ts` to see how a persona reaches the workspace.
3. Explore the flow: golden path first, then edges (empty, error, slow, expired session, other locale, dark theme, 390 px width).
4. For each observation write: scenario ID, persona, steps, expected result, and the anchor to use (role, label, or an existing `data-testid`).
5. Record anything odd as a finding using `tests/ui-agent/schemas/finding.schema.json` (classification: `product-bug`, `test-defect`, `env-flake`, `spec-ambiguity`). Convert each real finding into a deterministic spec through `ui-test-generation`.
6. Save plans under `specs/` as Markdown.

## Done when

- [ ] Every plan item names a scenario ID and a persona.
- [ ] Each finding has evidence and a classification.
- [ ] Server-only logic is routed to unit tests, not planned as UI tests.
- [ ] No request left the local stack and no secret was written.
