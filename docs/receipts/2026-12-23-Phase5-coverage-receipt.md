Feature IDs: F-05 (mock interview one-in-progress rule), F-02 (session and send resilience), F-10 (UI journey health) — Phase 5 agent layer.

Behavior changes: none in product code. Test-only: `src/__tests__/App.cardCharacterization.test.tsx` manager mock gained `isRecommendationLoading: false` (field added in ed645ac). No schema, auth, API contract or protected-behaviour change.

Files changed:
- Specs: `features/interview/single-in-progress.spec.ts` (INT-06), RES-04 in `features/resilience/resilience.spec.ts`, `features/resilience/journey-health.spec.ts` (RES-05), `specs/seed.spec.ts`.
- Agents: `.claude/agents/playwright-test-{planner,generator,healer}.md` (healer limited to locator repairs), `.mcp.json`, `specs/README.md`.
- Registry/docs: `ui-acceptance.json` (INT-06, RES-04, RES-05 passing), `tests/ui-agent/README.md`, Phase 4 findings statuses, report `tests/ui-agent/reports/2026-12-23-phase5/`.

Red evidence: the RES-04 probe first showed the real 401 behaviour (raw "Invalid JWT", no re-auth), so the test pins safe behaviour (text kept, retry works) and UIF-0012 records the gap. `verify` caught the missing mock field at `typecheck:test`; fixed.

Green evidence (local Supabase only):
- Full `ui-desktop`+`ui-mobile` run with `--retries=1`: 135 passed, 0 flaky, 0 failed, 43.8 min → `tests/ui-agent/results/phase5/full-run-6.log`.
- `npm run verify`: all stages passed except `test:perf` (145 ms and 89 ms under load; passed on two reruns) → `tests/ui-agent/results/phase5/verify-8.log`.
- `npm run verify:governance` OK.

Open: UIF-0012 (re-auth on 401), UIF-0013 (perf flake), INT-04 (waive or defer).
Not run: WebKit/Firefox, English-stage Skip/Start, Phase 6.
