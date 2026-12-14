# AI Agent Runbook — ImmiGO UI Testing

Works for any coding agent. Follow it literally. Source of truth: `tests/ui-agent/ui-acceptance.json`. Plan: `docs/plans/ImmiGO_AI_Agent_UI_Testing_Plan_v1.md`.

## Hard rules (stop if a step would break one)
1. Work on the `dev` branch only. No `main`, no merge, no deploy, no force-push.
2. Local only. Supabase API 127.0.0.1:55321, DB 55322. Never run `supabase link`, `db pull`, `db push`, `migration repair`. If any request goes to a non-local host, abort and report BLOCKED.
3. Never put secrets in `VITE_*`, code, logs, tests, commits, screenshots or reports.
4. No new dependency, and no change to auth, schema, API contracts, CI or governance files, without explicit owner approval. Ask first.
5. Never delete, skip, rename or weaken a test to get green. No `|| true`, no `continue-on-error`, no `waitForTimeout` for sync. A locator may be repaired; an assertion may not be loosened.
6. Never copy production logic into a test. Importing engine modules is allowed.
7. Do not invent commands. Use only scripts in `package.json`. If something is missing, say so.
8. Pass/fail comes only from Playwright results. Your opinion is a finding, not a verdict.

## Modes
- `run <tier> [--phase N]`: execute and report only.
- `fix <tier>`: run, then fix under the loop below.
- `author <scenario IDs>`: write specs for planned scenarios.
- `explore <workflow>`: Playwright MCP session on the local build; report findings only.
- `review`: compare screenshots with `docs/plans/assets/ui-redesign/*.html`; advisory.

## Steps for `run`
1. `git rev-parse --abbrev-ref HEAD` must be `dev` (or the PR branch for a PR run).
2. Start local Supabase (`npx supabase start` if not running; local only) and confirm `VITE_SUPABASE_URL` resolves to 127.0.0.1/localhost.
3. Run the tier with the Playwright project for it, JSON reporter to `tests/ui-agent/results/playwright.json`. (Exact commands are added to `package.json` in Phase 1; until then use `npx playwright test <path> --reporter=json`.)
4. `node tests/ui-agent/scripts/summarize-run.mjs tests/ui-agent/results/playwright.json tests/ui-agent/reports/<date>-<sha> --tier <tier>`
5. `node tests/ui-agent/scripts/check-ui-traceability.mjs --phase <N>`
6. Write `report.md` next to the JSON: verdict, table by category, open findings with screenshot paths, what was NOT run.

## Fix loop (`fix`)
For each failing scenario: re-run once. Pass on retry → mark `env-flake`, do not fix. Otherwise classify `product-bug | test-defect | spec-ambiguity`.
- product-bug: make sure a failing test exists (add one first if not) → smallest change in `src` → re-run that scenario → re-run the tier → `npm run verify`.
- test-defect: fix locator/fixture only.
- spec-ambiguity: stop and ask.
Limits: 2 attempts per finding, 5 findings per run, one commit per finding on `dev`, receipt in `docs/receipts/`.
Stop and ask for: P0, auth/schema/contract/CI/governance files, changing a baseline screenshot, unclear expected behaviour.

## Writing a spec
- File under `specs/<smoke|workflows|features/<category>|quality>/`.
- Title starts with the scenario ID: `test('RGT-01 recommended next step ...')`.
- Use `fixtures/uiTest`: persona, locale, theme options; frozen clock; engine-driven mocks.
- Prefer `getByRole`/`getByLabel`; use `data-testid` for cards and panels (existing ids only; propose new ones in a finding).
- Assert user-visible outcome AND geometry where the scenario says so. Update `status` in `ui-acceptance.json` to `automated`, then `passing` after a green run.

## Output you must produce
`run-report.json`, `findings.json` (both schema-valid), `report.md`. Each finding has screenshot evidence. Finish with a 5-line summary: verdict, counts, top findings, what was not run, next step.
