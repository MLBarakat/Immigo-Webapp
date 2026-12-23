---
name: ui-test-generation
description: Use when writing or extending a Playwright UI spec for an ImmiGO scenario under tests/ui-agent/specs. Covers the uiTest fixture, personas, locators, assertions, red-then-green evidence, and registry updates. Works with any coding agent.
---

# UI Test Generation

**Read first:** [`AGENTS.md`](../../../AGENTS.md), `tests/ui-agent/runbooks/AGENT_RUNBOOK.md`, `tests/ui-agent/README.md`, and the scenario in `tests/ui-agent/ui-acceptance.json`.

Claude Code has a tool-specific version in `.claude/agents/playwright-test-generator.md`.

## Rules

- Import `test` and `expect` from `tests/ui-agent/fixtures/uiTest.ts`. It seeds a persona in local Supabase, signs in through the real UI, freezes the clock, and installs engine-driven API mocks. Choose with `test.use({ persona, uiLocale, uiTheme })`.
- Title every test with its scenario ID, for example `test('RGT-01 recommended next step ...')`.
- Locators: `getByRole` and `getByLabel` first; existing `data-testid` values for cards and panels. If a stable anchor is missing, record a finding instead of using a CSS path.
- Assert the user-visible outcome, and geometry or accessibility when the scenario says so.
- No `waitForTimeout` for synchronisation, no `test.skip`/`fixme`, no `|| true`, no retries added to hide a failure, no `continue-on-error`.
- Never copy production logic into a test. Importing engine modules is allowed.
- A mock must not hide a real wiring path. If the server owns a behavior, test it at the server tier.
- Use `[role="dialog"][aria-modal="true"]` for modal dialogs: the Daily Brief card is also `role="dialog"`.
- Local Supabase only. Do not run two Playwright jobs at once, and do not run `npm run verify` while a UI run is in progress (it stops the dev server on port 3000).

## Workflow

1. Pick scenario IDs that are `planned` in `ui-acceptance.json`.
2. Write the spec so it **fails for the right reason**. Show the failure.
3. Make a product change only if the failure is a real product bug and no protected behavior, auth, schema, or API contract changes (otherwise stop and ask).
4. Run it: `npx playwright test --project=ui-desktop -g "<ID>" --workers=1` (use `--project=ui-mobile` for phone specs).
5. Set the scenario `status` to `automated`, then `passing` after a green run, with the `spec` path.
6. Run the tier, then `node tests/ui-agent/scripts/check-ui-traceability.mjs --phase <N>` and `npm run verify:governance`.
7. Add a receipt in `docs/receipts/` if behavior or tests changed.

## Done when

- [ ] The test failed before the change and passes after, for the stated reason.
- [ ] The scenario is `passing` in `ui-acceptance.json` with a spec path.
- [ ] The tier run and traceability check are green.
- [ ] No assertion was loosened and no test was skipped or deleted.
