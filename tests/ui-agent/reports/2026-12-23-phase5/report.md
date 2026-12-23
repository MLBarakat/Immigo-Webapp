# UI Agent Phase 5 run report (agent layer, resilience, one-in-progress interview)

**Branch:** `dev`, local Supabase only, Playwright-managed `vite --mode e2e`.
**Full run:** `npx playwright test --project=ui-desktop --project=ui-mobile --workers=1 --retries=1 --reporter=json,line` — 135 tests, 43.8 min: **135 passed, 0 flaky, 0 failed** (`tests/ui-agent/results/phase5/full-run-6.log`).

## Verdict: PASS, with INT-04 awaiting an owner decision
- New passing scenarios: **INT-06** (one in-progress mock exam, DB-enforced plus UI "Start new"), **RES-04** (expired session on send), **RES-05** (journey health: no page errors, console errors or failed requests).
- **INT-04** (300 s idle cap) stays `planned`: the cap lives only in the transcript Lambda (`nextMockExamDuration`), already covered by the unit test "A-10 caps a single idle gap at 300 seconds". A UI test would test the mock or the client timer. Proposal: waive with that unit test as cover, or defer to the Phase 6 full-stack tier.
- **Agents:** `npx playwright init-agents --loop=claude` generated planner, generator and healer agents plus `.mcp.json` and `specs/`. I added ImmiGO project rules to all three; the healer may only repair locators and must report a finding instead of changing an assertion, skipping or fixme-ing a test. `seed.spec.ts` uses `uiTest` (persona P03).
- **Exploratory session:** the Playwright MCP tools were not available in this session, so the session was a scripted probe plus an advisory comparison of the Controls panel with the `right-panel-next-step-and-weekly-goal.html` mockup (structure matches). It produced UIF-0012 and RES-05.
- **`npm run verify`** (`results/phase5/verify-8.log`): all stages passed (194 unit test files, lint, typecheck including the fixed `App.cardCharacterization` mock, governance, DB checks) except `test:perf`, which measured 145 ms and 89 ms under load and then passed twice on rerun (UIF-0013). Budget unchanged.

## Findings
| ID | Sev | Status | Summary |
|---|---|---|---|
| UIF-0012 | P2 | open | 401 on send shows raw "Invalid JWT", no re-auth path (data is kept). Needs owner approval (auth). |
| UIF-0013 | P3 | open | `test:perf` 50 ms budget flakes under machine load. |

Phase 4 findings UIF-0005/0008/0009/0010/0011 are now `fixed` (see the Phase 4 report).

## Not run
WebKit/Firefox, English-stage Skip/Start, INT-04, PERF-01, CI gate, nightly (Phase 6).
